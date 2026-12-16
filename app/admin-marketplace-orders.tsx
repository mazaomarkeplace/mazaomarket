"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Paperclip } from "lucide-react";

import { getMarketplaceShipmentProgress } from "@/lib/marketplace-shipment-progress";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";
import { formatWeightUnit } from "@/lib/weight-units";
import type { StaffPermission } from "@/lib/staff-permissions";
import MarketplaceTradingDataReset from "./marketplace-trading-data-reset";
import PayoutMethodDetails from "./payout-method-details";
import StaffTaskClaim from "./staff-task-claim";
import type { StaffTaskType } from "@/lib/staff-task-claims";

type Currency = "TZS" | "USD";
type Item = {
  id: string;
  inventory_state?: string;
  seller_id: string | null;
  seller_name?: string | null;
  seller_phone?: string | null;
  produce_name: string;
  weight: string | number;
  unit: string;
  seller_email?: string;
  total_price: string | number;
  seller_amount: string | number;
  platform_fee_amount: string | number;
  currency: Currency;
  status: string;
  shipping_carrier: string | null;
  tracking_number: string | null;
  delivered_at: string | null;
  dispute_reason: string | null;
  payout_reference: string | null;
  payout_group_key?: string | null;
  payout_receipt_url: string | null;
  refund_reference: string | null;
  payout_bank_name: string | null;
  payout_bank_account_number: string | null;
  payout_bank_account_holder_name: string | null;
  payout_bank_snapshot_at: string | null;
  payout_method_type?: "bank" | "mobile_money" | "lipa_number" | null;
  payout_provider?: string | null;
  payout_account_name?: string | null;
  payout_account_number?: string | null;
  payout_reference_number?: string | null;
  payout_method_snapshot_at?: string | null;
};
type Order = {
  id: string;
  control_number: string;
  buyer_name: string;
  buyer_email?: string;
  buyer_phone?: string;
  delivery_country: string;
  delivery_region: string;
  delivery_district: string;
  delivery_address: string;
  payment_status: string;
  payment_reference: string | null;
  payment_proof_url: string | null;
  payment_note: string | null;
  payment_rejection_reason: string | null;
  payment_submitted_at: string | null;
  payment_stock_conflict: boolean;
  payment_stock_conflict_resolution: string | null;
  payment_stock_conflict_note: string | null;
  total_amount: string | number;
  currency: Currency;
  payment_deadline: string | null;
  created_at: string;
  items: Item[];
};
type SchedulerHealth = {
  last_started_at: string | null;
  last_completed_at: string | null;
  last_failed_at: string | null;
  last_status: "running" | "completed" | "failed" | null;
};

type OrderFilter =
  | "processing"
  | "processing_completed"
  | "processing_history"
  | "processing_all"
  | "needs_action"
  | "active"
  | "awaiting_sellers"
  | "payment_submitted"
  | "awaiting_payment"
  | "awaiting_dispatch"
  | "delivery_due"
  | "receipt_confirmation"
  | "disputes"
  | "payout_due"
  | "refund_due"
  | "completed"
  | "history"
  | "all";

const money = (value: string | number, currency: Currency) =>
  `${currency === "TZS" ? "TSh" : "$"} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: currency === "USD" ? 2 : 0,
    maximumFractionDigits: currency === "USD" ? 2 : 0,
  }).format(Number(value))}`;

function orderIsCompleted(order: Order) {
  const terminalItemStatuses = ["unavailable", "payout_paid", "refunded", "expired", "cancelled"];
  return order.payment_status === "paid" &&
    order.items.length > 0 &&
    order.items.every((item) => terminalItemStatuses.includes(item.status));
}

function itemAwaitingSellerDispatch(item: Pick<Item, "status" | "shipping_carrier" | "tracking_number">) {
  return item.status === "paid" && (!item.shipping_carrier?.trim() || !item.tracking_number?.trim());
}

function itemAwaitingDeliveryConfirmation(item: Pick<Item, "status" | "shipping_carrier" | "tracking_number">) {
  return ["paid", "shipped"].includes(item.status) && Boolean(item.shipping_carrier?.trim()) && Boolean(item.tracking_number?.trim());
}

function itemAwaitingReceiptConfirmation(item: Pick<Item, "status">) {
  return item.status === "delivered";
}

function orderHasDeliveryConfirmation(order: Order) {
  return order.items.some(itemAwaitingDeliveryConfirmation);
}

function orderShipmentActionStatuses(order: Order) {
  return [
    { key: "awaiting-dispatch", label: "Awaiting dispatch", count: order.items.filter(itemAwaitingSellerDispatch).length },
    { key: "delivery-confirmation", label: "Delivery confirmation", count: order.items.filter(itemAwaitingDeliveryConfirmation).length },
    { key: "receipt-confirmation", label: "Receipt confirmation", count: order.items.filter(itemAwaitingReceiptConfirmation).length },
    { key: "payout-due", label: "Payout due", count: order.items.filter((item) => item.status === "payout_due").length },
  ].filter((status) => status.count > 0);
}

function orderQueueLabel(order: Order, filter: OrderFilter, now: number) {
  if (filter === "processing_completed") return "Completed";
  if (filter === "disputes") return "Open dispute";
  if (filter === "refund_due") return "Buyer refund";
  const hasDeliveryConfirmation = orderHasDeliveryConfirmation(order);
  if (filter === "delivery_due" && hasDeliveryConfirmation) return "Delivery confirmation";
  if (order.payment_status === "payment_submitted" && order.payment_stock_conflict) return "Stock conflict · review required";
  if (order.payment_status === "payment_submitted" && paymentReviewIsOverdue(order, now)) return "Payment verification overdue";
  if (order.payment_status === "payment_submitted") return "Payment verification";
  if (order.payment_status === "awaiting_sellers") return "Awaiting seller availability";
  if (order.items.some((item) => item.status === "disputed")) return "Open dispute";
  if (order.items.some((item) => item.status === "payout_due")) return "Payout due";
  if (order.items.some((item) => item.status === "refund_due")) return "Refund due";
  if (hasDeliveryConfirmation && filter !== "awaiting_dispatch") return "Delivery confirmation";
  if (order.payment_status === "paid" && order.items.some(itemAwaitingSellerDispatch)) return "Paid · awaiting seller to dispatch order";
  if (hasDeliveryConfirmation) return "Delivery confirmation";
  if (order.items.some((item) => item.status === "delivered")) return "Orders awaiting receipt confirmation";
  if (orderIsCompleted(order)) return "Completed";
  return order.payment_status.replaceAll("_", " ");
}

function paymentReviewIsOverdue(order: Order, now: number) {
  const submittedAt = order.payment_submitted_at ? Date.parse(order.payment_submitted_at) : Number.NaN;
  return order.payment_status === "payment_submitted" &&
    Number.isFinite(submittedAt) &&
    now - submittedAt >= 24 * 60 * 60 * 1000;
}

function isSchedulerHealth(value: unknown): value is SchedulerHealth {
  if (typeof value !== "object" || value === null) return false;
  const health = value as Record<string, unknown>;
  return (health.last_started_at === null || typeof health.last_started_at === "string") &&
    (health.last_completed_at === null || typeof health.last_completed_at === "string") &&
    (health.last_failed_at === null || typeof health.last_failed_at === "string") &&
    (health.last_status === null || ["running", "completed", "failed"].includes(String(health.last_status)));
}

function orderNeedsAdminAttention(order: Order) {
  return order.payment_status === "payment_submitted" || order.items.some((item) =>
    ["disputed", "payout_due", "refund_due"].includes(item.status) ||
    (["paid", "shipped"].includes(item.status) && Boolean(item.shipping_carrier?.trim()) && Boolean(item.tracking_number?.trim())),
  );
}

export default function AdminMarketplaceOrders({ onNotice, marketplaceOrdersNeedingAction, staffPermissions, initialFilter, staffScope }: {
  onNotice: (message: string) => void;
  marketplaceOrdersNeedingAction: number;
  staffPermissions?: readonly StaffPermission[];
  initialFilter?: OrderFilter;
  staffScope?: "processing" | "disputes" | "refunds";
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const isStaff = staffPermissions !== undefined;
  const canProcessOrders = !isStaff || (staffScope === "processing" && Boolean(staffPermissions?.includes("marketplace_orders")));
  const canConfirmDelivery = !isStaff;
  const canResolveDisputes = !isStaff || (staffScope === "disputes" && Boolean(staffPermissions?.includes("order_disputes")));
  const canRecordRefunds = !isStaff || (staffScope === "refunds" && Boolean(staffPermissions?.includes("buyer_refunds")));
  const [filter, setFilter] = useState<OrderFilter>(() => initialFilter ?? (canProcessOrders
    ? isStaff ? "processing" : "needs_action"
    : canResolveDisputes ? "disputes" : "refund_due"));
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [payoutReferences, setPayoutReferences] = useState<Record<string, string>>({});
  const [payoutReceipts, setPayoutReceipts] = useState<Record<string, File | undefined>>({});
  const [refundReferences, setRefundReferences] = useState<Record<string, string>>({});
  const [paymentRejectionReasons, setPaymentRejectionReasons] = useState<Record<string, string>>({});
  const [stockConflictNotes, setStockConflictNotes] = useState<Record<string, string>>({});
  const [schedulerHealth, setSchedulerHealth] = useState<SchedulerHealth | null>(null);
  const [schedulerIsHealthy, setSchedulerIsHealthy] = useState(false);
  const [reviewNow, setReviewNow] = useState(0);
  const lastSchedulerSuccessLabel = schedulerHealth?.last_completed_at &&
    Number.isFinite(Date.parse(schedulerHealth.last_completed_at))
    ? new Date(schedulerHealth.last_completed_at).toLocaleString()
    : "unknown";
  const claimTask = (type: StaffTaskType, taskId: string, render: (canAct: boolean) => ReactNode) =>
    isStaff
      ? <StaffTaskClaim type={type} taskId={taskId} onNotice={onNotice}>{({ canAct }) => render(canAct)}</StaffTaskClaim>
      : render(true);

  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    if (!isSupabaseConfigured) throw new Error("The admin service is not connected.");
    const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) throw new Error("Admin session expired.");
    const params = new URLSearchParams({ filter, search, page: String(page) });
    const response = await fetch(`/api/admin/marketplace-orders?${params}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    const result = await response.json();
    if (!isCurrent()) return;
    if (!response.ok) throw new Error(result.error ?? "Could not load marketplace orders.");
    if (result.schedulerHealth !== null && result.schedulerHealth !== undefined && !isSchedulerHealth(result.schedulerHealth)) {
      throw new Error("Marketplace scheduler health data is invalid.");
    }
    setReviewNow(Date.now());
    setSchedulerHealth(isSchedulerHealth(result.schedulerHealth) ? result.schedulerHealth : null);
    const lastSchedulerSuccess = isSchedulerHealth(result.schedulerHealth) && result.schedulerHealth.last_completed_at
      ? Date.parse(result.schedulerHealth.last_completed_at)
      : Number.NaN;
    const lastSchedulerFailure = isSchedulerHealth(result.schedulerHealth) && result.schedulerHealth.last_failed_at
      ? Date.parse(result.schedulerHealth.last_failed_at)
      : Number.NaN;
    setSchedulerIsHealthy(Number.isFinite(lastSchedulerSuccess)
      && Date.now() - lastSchedulerSuccess < 5 * 60 * 1000
      && (!Number.isFinite(lastSchedulerFailure) || lastSchedulerFailure <= lastSchedulerSuccess));
    if (page > Math.max(1, Math.ceil(Number(result.totalCount ?? 0) / 25))) {
      setLoading(true);
      setPage(Math.max(1, Math.ceil(Number(result.totalCount ?? 0) / 25)));
      return;
    }
    setOrders(result.orders as Order[]);
    setTotalCount(result.totalCount as number);
  }, [filter, page, search]);

  useEffect(() => {
    let active = true;
    const initialLoad = window.setTimeout(() => {
      void load(() => active).catch((error: unknown) => {
        if (active) onNotice(error instanceof Error ? error.message : "Could not load marketplace orders.");
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(() => active).catch((error: unknown) => {
        if (active) onNotice(error instanceof Error ? error.message : "Could not refresh marketplace orders.");
      });
    }, 30_000);
    return () => {
      active = false;
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [load, onNotice]);

  const act = async (key: string, values: Record<string, string>) => {
    setBusy(key);
    try {
      const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
      if (error) throw error;
      if (!session) throw new Error("Admin session expired.");
      const response = await fetch("/api/admin/marketplace-orders", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (response.status === 409) {
        await load();
        onNotice(result.error ?? "This task was already completed or claimed by another staff member. The order queue has been refreshed.");
        return false;
      }
      if (!response.ok) throw new Error(result.error ?? "Could not update the order.");
      await load();
      onNotice(result.warning ?? "Marketplace order updated.");
      return true;
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not update the order.");
      return false;
    } finally {
      setBusy("");
    }
  };

  const recordPayout = async (itemId: string, payoutKey = itemId) => {
    const reference = payoutReferences[payoutKey]?.trim() ?? "";
    const receipt = payoutReceipts[payoutKey];
    if (reference.length < 3 || !receipt) {
      onNotice("Enter the payout reference and attach its receipt.");
      return;
    }

    setBusy(`payout-${itemId}`);
    try {
      const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
      if (error) throw error;
      if (!session) throw new Error("Admin session expired.");
      const form = new FormData();
      form.set("itemId", itemId);
      form.set("reference", reference);
      form.set("receipt", receipt);
      const response = await fetch("/api/admin/marketplace-orders", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: form,
      });
      const result = await response.json();
      if (response.status === 409) {
        await load();
        onNotice(result.error ?? "This payout task was already completed or claimed by another staff member. The order queue has been refreshed.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Could not record the seller payout.");
      await load();
      setPayoutReferences((current) => ({ ...current, [payoutKey]: "" }));
      setPayoutReceipts((current) => ({ ...current, [payoutKey]: undefined }));
      onNotice(`Seller payout and receipt recorded for ${Number(result.itemCount ?? 1)} ${Number(result.itemCount ?? 1) === 1 ? "item" : "items"}.`);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not record the seller payout.");
    } finally {
      setBusy("");
    }
  };

  return <section className="admin-overview admin-commerce-orders">
    <div className="admin-page-heading">
      <div><div className="dialog-kicker">BUYER PAYMENTS & SELLER PAYOUTS</div><h1>{initialFilter === "disputes" ? "Order Disputes" : initialFilter === "refund_due" ? "Buyer Refunds" : isStaff ? "Marketplace Orders Processing" : "Marketplace orders"}</h1>
        {initialFilter === "disputes" ? <p>Review and resolve open order disputes.</p> : initialFilter === "refund_due" ? <p>Review and process buyer refunds due.</p> : isStaff ? <p><strong>{marketplaceOrdersNeedingAction}</strong> order{marketplaceOrdersNeedingAction === 1 ? "" : "s"} in the processing queue.</p> : <p><strong>{marketplaceOrdersNeedingAction}</strong> order{marketplaceOrdersNeedingAction === 1 ? "" : "s"} need admin action. Orders requiring the most urgent action are shown first.</p>}</div>
      <button className="button button-outline" type="button" disabled={busy === "refresh"} onClick={() => {
        setBusy("refresh");
        void load().then(() => onNotice("Marketplace orders refreshed.")).catch((error: unknown) => onNotice(error instanceof Error ? error.message : "Could not refresh orders.")).finally(() => setBusy(""));
      }}>{busy === "refresh" ? "Refreshing…" : "Refresh"}</button>
    </div>
    {canProcessOrders && <p className={schedulerIsHealthy ? "commerce-note" : "commerce-warning"}>
      {schedulerIsHealthy
        ? `Automated order processor last completed ${lastSchedulerSuccessLabel}.`
        : schedulerHealth?.last_completed_at
          ? `Automated order processor needs attention. Last successful run: ${lastSchedulerSuccessLabel}${schedulerHealth.last_status === "failed" ? " · the latest run failed" : ""}. Check the external scheduler.`
          : "No successful automated order run has been recorded. Configure and monitor the external scheduler; unpaid order expiry may not run."}
    </p>}
    {!isStaff && initialFilter === "needs_action" && <MarketplaceTradingDataReset placement="orders" onReset={() => load()} />}
    <div className="admin-order-tools">
      <form className="admin-order-search" onSubmit={(event) => {
        event.preventDefault();
        setPage(1);
        setLoading(true);
        setSearch(searchInput.trim());
      }}>
        <label className="field-label">Search orders<input className="text-input" value={searchInput} maxLength={80} placeholder={isStaff ? "Order number or buyer name" : "Order number, buyer name, or email"} onChange={(event) => setSearchInput(event.target.value)} /></label>
        <button className="button button-dark" type="submit">Search</button>
        {search && <button className="button button-outline" type="button" onClick={() => {
          setSearch("");
          setSearchInput("");
          setPage(1);
          setLoading(true);
        }}>Clear search</button>}
      </form>
      {(!isStaff || canProcessOrders) && <label className="field-label admin-order-filter">Show
        <select className="text-input" value={filter} onChange={(event) => {
          setFilter(event.target.value as OrderFilter);
          setPage(1);
          setLoading(true);
        }}>
          {!isStaff && <option value="needs_action">Needs admin action</option>}
          {canProcessOrders && <>
            <option value="processing">Active orders</option>
            <option value="awaiting_sellers">Awaiting seller availability</option>
            <option value="payment_submitted">Payments awaiting verification</option>
            <option value="awaiting_payment">Awaiting buyer payment</option>
            <option value="awaiting_dispatch">Paid · awaiting seller to dispatch</option>
            <option value="receipt_confirmation">Orders awaiting receipt confirmation</option>
            <option value="payout_due">Seller payouts due</option>
            {!isStaff && <>
              <option value="active">Active orders</option>
              <option value="completed">Completed</option>
              <option value="history">Order history</option>
              <option value="all">All orders</option>
            </>}
            {isStaff && <>
              <option value="processing_completed">Completed</option>
              <option value="processing_history">Order history</option>
              <option value="processing_all">All orders</option>
            </>}
          </>}
          {!isStaff && canConfirmDelivery && <option value="delivery_due">Delivery confirmation</option>}
          {!isStaff && canResolveDisputes && <option value="disputes">Open disputes</option>}
          {!isStaff && canRecordRefunds && <option value="refund_due">Buyer refunds due</option>}
        </select>
      </label>}
    </div>
    {orders.length ? <div className="commerce-list">
      {orders.map((order) => <details className="commerce-order admin-commerce-order" key={order.id}>
        <summary className="admin-commerce-summary">
          <strong>{order.control_number}</strong>
          <span>{canProcessOrders ? `${order.buyer_name}${!isStaff && order.buyer_email ? ` · ${order.buyer_email}` : ""}` : `${order.items.length} task item${order.items.length === 1 ? "" : "s"}`}</span>
          {canProcessOrders && <span>{money(order.total_amount, order.currency)}</span>}
          <span>{new Date(order.created_at).toLocaleDateString()}</span>
          {(() => {
            const actionStatuses = orderShipmentActionStatuses(order);
            if (actionStatuses.length > 1) {
              const primaryStatus = orderQueueLabel(order, filter, reviewNow);
              const primaryStatusIsIncluded = actionStatuses.some((status) =>
                status.label === primaryStatus ||
                status.key === "awaiting-dispatch" && primaryStatus === "Paid · awaiting seller to dispatch order",
              );
              const statuses = primaryStatusIsIncluded
                ? actionStatuses
                : [{ key: "primary", label: primaryStatus, count: null }, ...actionStatuses];
              return <span className="admin-order-statuses" aria-label="Order item statuses">
                {statuses.map((status) => <span className="admin-order-status-badge" key={status.key}>
                  {status.count === null ? status.label : `${status.label} · ${status.count}/${order.items.length}`}
                </span>)}
              </span>;
            }
            return <span className={`admin-order-status${orderNeedsAdminAttention(order) ? " needs-action" : orderIsCompleted(order) ? " completed" : ""}`}>{orderQueueLabel(order, filter, reviewNow)}</span>;
          })()}
        </summary>
        <div className="admin-commerce-order-details">
        {canProcessOrders ? <div className="admin-buyer-info">
          {orderHasDeliveryConfirmation(order) ? <>
            <p><strong>Buyer:</strong> <strong>{order.buyer_name}</strong>{!isStaff && order.buyer_email ? ` · ${order.buyer_email}` : ""}{!isStaff && order.buyer_phone ? ` · ${order.buyer_phone}` : ""}</p>
            <p className="admin-buyer-paid-details"><strong>{order.payment_status === "paid" ? "Buyer paid:" : order.payment_status === "payment_submitted" ? "Payment submitted:" : "Order total:"}</strong> <strong className={order.payment_status === "payment_submitted" ? "admin-payment-submitted-amount" : undefined}>{money(order.total_amount, order.currency)}</strong> · Created {new Date(order.created_at).toLocaleString()}</p>
            {order.payment_reference && <p>Buyer payment reference: <strong>{order.payment_reference}</strong>{order.payment_note ? ` · ${order.payment_note}` : ""}</p>}
            {order.payment_proof_url && <p className="admin-payment-proof-link"><a className="certificate-file-link" href={order.payment_proof_url} target="_blank" rel="noreferrer">Open submitted payment proof</a></p>}
            <p>Delivery: {order.delivery_address}, {order.delivery_district}, {order.delivery_region}, {order.delivery_country}</p>
            {order.payment_rejection_reason && <p className="commerce-warning">Previous payment rejection reason: {order.payment_rejection_reason}</p>}
          </> : <>
            <p className="admin-buyer-paid-details"><strong>{order.payment_status === "paid" ? "Buyer paid:" : order.payment_status === "payment_submitted" ? "Payment submitted:" : "Order total:"}</strong> <strong className={order.payment_status === "payment_submitted" ? "admin-payment-submitted-amount" : undefined}>{money(order.total_amount, order.currency)}</strong> · Created {new Date(order.created_at).toLocaleString()}</p>
            <p><strong>Buyer:</strong> <strong>{order.buyer_name}</strong>{!isStaff && order.buyer_email ? ` · ${order.buyer_email}` : ""}{!isStaff && order.buyer_phone ? ` · ${order.buyer_phone}` : ""}</p>
            {order.payment_proof_url && <p className="admin-payment-proof-link"><a className="certificate-file-link" href={order.payment_proof_url} target="_blank" rel="noreferrer">Open submitted payment proof</a></p>}
            <p>Delivery: {order.delivery_address}, {order.delivery_district}, {order.delivery_region}, {order.delivery_country}</p>
            {order.payment_reference && <p>Buyer payment reference: <strong>{order.payment_reference}</strong>{order.payment_note ? ` · ${order.payment_note}` : ""}</p>}
            {order.payment_rejection_reason && <p className="commerce-warning">Previous payment rejection reason: {order.payment_rejection_reason}</p>}
          </>}
        </div> : <p>Created {new Date(order.created_at).toLocaleString()}</p>}
        {canProcessOrders && order.payment_status === "payment_submitted" && order.payment_submitted_at &&
          <p className={paymentReviewIsOverdue(order, reviewNow) ? "commerce-warning" : "commerce-note"}>
            Payment proof submitted {new Date(order.payment_submitted_at).toLocaleString()} · 24-hour review target
            {paymentReviewIsOverdue(order, reviewNow) ? " · OVERDUE" : ` · due ${new Date(Date.parse(order.payment_submitted_at) + 24 * 60 * 60 * 1000).toLocaleString()}`}
          </p>}
        {canProcessOrders && order.payment_stock_conflict && <p className="commerce-warning">
          {order.payment_stock_conflict_resolution === "refund_due"
            ? `Payment was confirmed; stock was not reserved and a refund is due. ${order.payment_stock_conflict_note ?? ""}`
            : order.payment_stock_conflict_resolution === "payment_not_received"
              ? `Admin confirmed payment was not received. ${order.payment_stock_conflict_note ?? ""}`
              : "Stock was not reserved. Check the payment proof and transaction before choosing a resolution; do not verify this order as a normal purchase."}
        </p>}
        {canProcessOrders && order.payment_status === "payment_submitted" && claimTask("marketplace_order", order.id, (canAct) => order.payment_stock_conflict
          ? <div className="admin-payment-review-actions">
            <label className="field-label">Stock-conflict resolution note
              <textarea className="review-message" minLength={5} maxLength={500} required value={stockConflictNotes[order.id] ?? ""} onChange={(event) => setStockConflictNotes((current) => ({ ...current, [order.id]: event.target.value }))} />
            </label>
            <button className="button button-dark" type="button" disabled={!canAct || (stockConflictNotes[order.id]?.trim().length ?? 0) < 5 || busy === `stock-conflict-refund-${order.id}`} onClick={() => {
              const note = stockConflictNotes[order.id]?.trim();
              if (note && window.confirm(`Confirm payment was received for ${order.control_number} and queue a buyer refund?`)) {
                void act(`stock-conflict-refund-${order.id}`, { action: "resolve_stock_conflict", orderId: order.id, resolution: "refund_due", note });
              }
            }}>{busy === `stock-conflict-refund-${order.id}` ? "Queueing refund…" : "Payment received — queue refund"}</button>
            <button className="button button-outline" type="button" disabled={!canAct || (stockConflictNotes[order.id]?.trim().length ?? 0) < 5 || busy === `stock-conflict-not-received-${order.id}`} onClick={() => {
              const note = stockConflictNotes[order.id]?.trim();
              if (note && window.confirm(`Confirm no payment was received for ${order.control_number} and close the order?`)) {
                void act(`stock-conflict-not-received-${order.id}`, { action: "resolve_stock_conflict", orderId: order.id, resolution: "payment_not_received", note });
              }
            }}>{busy === `stock-conflict-not-received-${order.id}` ? "Closing order…" : "No payment received — close order"}</button>
          </div>
          : <div className="admin-payment-review-actions">
            <button className="button button-dark" type="button" disabled={!canAct || busy === `verify-${order.id}`} onClick={() => void act(`verify-${order.id}`, { action: "verify_payment", orderId: order.id })}>{busy === `verify-${order.id}` ? "Verifying payment & notifying sellers…" : "Verify payment & notify sellers"}</button>
            {order.items.some((item) => item.inventory_state === "reserved") && <>
              <label className="field-label">Reason for rejecting payment
                <textarea className="review-message" minLength={5} maxLength={500} required value={paymentRejectionReasons[order.id] ?? ""} onChange={(event) => setPaymentRejectionReasons((current) => ({ ...current, [order.id]: event.target.value }))} />
              </label>
              <button className="button button-outline" type="button" disabled={!canAct || (paymentRejectionReasons[order.id]?.trim().length ?? 0) < 5 || busy === `reject-${order.id}`} onClick={() => {
                const reason = paymentRejectionReasons[order.id]?.trim();
                if (reason && window.confirm(`Reject payment for order ${order.control_number}? Its temporarily reserved stock will be restored.`)) {
                  void act(`reject-${order.id}`, { action: "reject_payment", orderId: order.id, reason });
                }
              }}>{busy === `reject-${order.id}` ? "Rejecting payment…" : "Reject payment & restore stock"}</button>
            </>}
          </div>)}
        {(() => {
          const shipmentGroups = new Map<string, Item[]>();
          for (const item of order.items) {
            if (!["paid", "shipped"].includes(item.status) || !item.shipping_carrier?.trim() || !item.tracking_number?.trim()) continue;
            const shipmentKey = JSON.stringify([item.seller_id, item.shipping_carrier, item.tracking_number]);
            const group = shipmentGroups.get(shipmentKey) ?? [];
            group.push(item);
            shipmentGroups.set(shipmentKey, group);
          }
          const shipmentProgress = getMarketplaceShipmentProgress(order.items);
          const showShipmentProgress = shipmentProgress.shippedItems.length > 0 &&
            shipmentProgress.pendingItems.length > 0;
          return shipmentGroups.size > 0 && <div className="admin-shipment-groups">
            {showShipmentProgress && <strong className="admin-shipment-progress-heading">{`Shipped items · ${shipmentProgress.shippedItems.length} of ${shipmentProgress.totalItems} ordered`}</strong>}
            {[...shipmentGroups.entries()].map(([shipmentKey, items]) => {
              const firstItem = items[0];
              return <div className="admin-shipment-group" key={shipmentKey}>
                <strong>Shipment · {items.length} {items.length === 1 ? "item" : "items"}</strong>
                <span>Carrier: {firstItem.shipping_carrier} · Tracking: {firstItem.tracking_number}</span>
                <small>Confirming delivery will update every item below that shares this shipment tracking.</small>
                <ul>{items.map((shipmentItem) => <li key={shipmentItem.id}>{shipmentItem.produce_name} · {shipmentItem.weight} {formatWeightUnit(shipmentItem.unit)}</li>)}</ul>
                {canConfirmDelivery && claimTask("marketplace_delivery", firstItem.id, (canAct) => <button className="button button-outline" type="button" disabled={!canAct || busy === `delivered-${firstItem.id}`} aria-busy={busy === `delivered-${firstItem.id}`} onClick={() => {
                  if (window.confirm(`Confirm that the carrier's tracking shows this shipment of ${items.length} ${items.length === 1 ? "item" : "items"} as delivered?`)) {
                    void act(`delivered-${firstItem.id}`, { action: "mark_delivered", itemId: firstItem.id });
                  }
                }}>{busy === `delivered-${firstItem.id}` ? "Confirming delivery…" : `Confirm delivery for all ${items.length} ${items.length === 1 ? "item" : "items"}`}</button>)}
              </div>;
            })}
            {showShipmentProgress && <div className="admin-shipment-group">
              <strong>{`Pending shipments · ${shipmentProgress.pendingItems.length} of ${shipmentProgress.totalItems} ordered`}</strong>
              <ul>{shipmentProgress.pendingItems.map((item) => <li key={item.id}>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}</li>)}</ul>
            </div>}
          </div>;
        })()}
        {canProcessOrders && (() => {
          const payoutGroups = new Map<string, Item[]>();
          for (const item of order.items) {
            if (item.status !== "payout_due" || !item.seller_id) continue;
            const payoutKey = item.shipping_carrier?.trim() && item.tracking_number?.trim()
              ? JSON.stringify([
                order.id, item.seller_id, item.shipping_carrier, item.tracking_number,
                item.payout_method_type, item.payout_provider, item.payout_account_name,
                item.payout_account_number, item.payout_reference_number,
              ])
              : JSON.stringify([order.id, item.seller_id, item.id]);
            const group = payoutGroups.get(payoutKey) ?? [];
            group.push(item);
            payoutGroups.set(payoutKey, group);
          }
          const actionStatuses = orderShipmentActionStatuses(order);
          const payoutDueCount = actionStatuses.find((status) => status.key === "payout-due")?.count ?? 0;
          return payoutGroups.size > 0 && <div className="admin-payout-groups">
            {actionStatuses.length > 1 && <strong className="admin-shipment-progress-heading">{`Payout due · ${payoutDueCount} of ${order.items.length} ordered`}</strong>}
            {[...payoutGroups.entries()].map(([payoutKey, items]) => {
              const firstItem = items[0];
              const sellerAmount = items.reduce((total, item) => total + Number(item.seller_amount), 0);
              return <div className="admin-payout-group" key={payoutKey}>
                <strong>Seller payout · {items.length} {items.length === 1 ? "item" : "items"}</strong>
                <span>Seller: <strong>{firstItem.seller_name || "Name unavailable"}</strong></span>
                <span>Order {order.control_number}{firstItem.shipping_carrier && firstItem.tracking_number
                  ? ` · ${firstItem.shipping_carrier} tracking ${firstItem.tracking_number}`
                  : " · No shared shipment tracking"}</span>
                <ul>{items.map((item) => <li key={item.id}>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}: {money(item.seller_amount, item.currency)}</li>)}</ul>
                <strong>Total seller payout: <span className="admin-payout-total-value">{money(sellerAmount, firstItem.currency)}</span></strong>
                <PayoutMethodDetails className="admin-payout-bank-details admin-payout-bank-details-due" item={firstItem} heading="Payment account for this payout" missingMessage="No payout method snapshot is available. Verify the seller’s payout details before transferring." />
                {claimTask("marketplace_payout", firstItem.id, (canAct) => <form className="admin-reference-form" onSubmit={(event) => {
                  event.preventDefault();
                  void recordPayout(firstItem.id, payoutKey);
                }}>
                  <label className="field-label">Seller payout transaction reference
                    <input className="text-input" required minLength={3} maxLength={120} value={payoutReferences[payoutKey] ?? ""} onChange={(event) => setPayoutReferences((current) => ({ ...current, [payoutKey]: event.target.value }))} disabled={!canAct} />
                  </label>
                  <div className="field-label">
                    <span id={`payout-receipt-label-${firstItem.id}`}>Payout receipt (PDF, JPEG, or PNG; up to 4 MB)</span>
                    <div className="admin-payout-receipt-picker">
                      <input id={`payout-receipt-${firstItem.id}`} className="admin-payout-receipt-input" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" aria-labelledby={`payout-receipt-label-${firstItem.id}`} required onChange={(event) => setPayoutReceipts((current) => ({ ...current, [payoutKey]: event.target.files?.[0] }))} disabled={!canAct} />
                      <label className="admin-payout-receipt-attach" htmlFor={`payout-receipt-${firstItem.id}`} aria-label="Attach payout receipt" title="Attach payout receipt"><Paperclip size={17} aria-hidden="true" /></label>
                      <small>{payoutReceipts[payoutKey]?.name || "Attach a receipt"}</small>
                    </div>
                  </div>
                  <button className="button button-dark" type="submit" disabled={!canAct || busy === `payout-${firstItem.id}` || (payoutReferences[payoutKey]?.trim().length ?? 0) < 3 || !payoutReceipts[payoutKey]}>{busy === `payout-${firstItem.id}` ? "Recording…" : `Record payout for all ${items.length} ${items.length === 1 ? "item" : "items"}`}</button>
                </form>)}
              </div>;
            })}
          </div>;
        })()}
        {canProcessOrders && (() => {
          const completedPayoutGroups = new Map<string, Item[]>();
          for (const item of order.items) {
            if (item.status !== "payout_paid" || !item.payout_group_key) continue;
            const group = completedPayoutGroups.get(item.payout_group_key) ?? [];
            group.push(item);
            completedPayoutGroups.set(item.payout_group_key, group);
          }
          return completedPayoutGroups.size > 0 && <div className="admin-payout-groups">
            {[...completedPayoutGroups.entries()].map(([payoutGroupKey, items]) => {
              const firstItem = items[0];
              const sellerAmount = items.reduce((total, item) => total + Number(item.seller_amount), 0);
              return <div className="admin-payout-group" key={payoutGroupKey}>
                <strong>Completed seller payout · {items.length} {items.length === 1 ? "item" : "items"}</strong>
                <span>Order {order.control_number}{!isStaff && firstItem.seller_email ? ` · ${firstItem.seller_email}` : ""}</span>
                {firstItem.shipping_carrier && firstItem.tracking_number && <span>Shipment: {firstItem.shipping_carrier} · Tracking {firstItem.tracking_number}</span>}
                <ul>{items.map((item) => <li key={item.id}>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}: {money(item.seller_amount, item.currency)}</li>)}</ul>
                <strong>Total seller payout: {money(sellerAmount, firstItem.currency)}</strong>
                <PayoutMethodDetails className="admin-payout-bank-details" item={firstItem} heading="Payout method used for this payout" missingMessage="No payout method details were recorded for this payout." />
                {firstItem.payout_reference && <span>Transaction reference: {firstItem.payout_reference}</span>}
                {firstItem.payout_receipt_url && <a className="admin-payout-receipt-link" href={firstItem.payout_receipt_url} target="_blank" rel="noreferrer" aria-label="Open seller payout receipt" title="Open seller payout receipt"><Paperclip size={16} aria-hidden="true" /></a>}
              </div>;
            })}
          </div>;
        })()}
        {order.items.map((item) => <div className="admin-commerce-item" key={item.id}>
          <div><strong>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}</strong>
            <small>Status: {order.payment_status === "paid" && itemAwaitingSellerDispatch(item) ? "Paid · awaiting seller to dispatch order" : item.status.replaceAll("_", " ")}{(canProcessOrders || !isStaff) ? ` · Buyer total ${money(item.total_price, item.currency)}` : ""}</small>
            {(canProcessOrders || !isStaff) && <small>Seller amount {money(item.seller_amount, item.currency)} · Market fee {money(item.platform_fee_amount, item.currency)}</small>}
            {canProcessOrders && <small>Seller: {item.seller_name || "Name unavailable"}</small>}
            {canProcessOrders && !isStaff && <small>Seller phone: {item.seller_phone || "Not available"}</small>}
            {!isStaff && item.seller_email && <small>Seller contact: {item.seller_email}</small>}
            {item.shipping_carrier && <small>Tracking: {item.shipping_carrier} · {item.tracking_number}</small>}
            {(canResolveDisputes || !isStaff) && item.dispute_reason && <p className="commerce-warning">Buyer dispute: {item.dispute_reason}</p>}
            {canProcessOrders && item.payout_reference && !item.payout_group_key && <small>Seller payout reference: {item.payout_reference}</small>}
            {canProcessOrders && item.status === "payout_paid" && !item.payout_group_key && <PayoutMethodDetails className="admin-payout-bank-details" item={item} heading="Payout method used" missingMessage="No payout method details were recorded for this payout." />}
            {canProcessOrders && item.payout_receipt_url && !item.payout_group_key && <a className="admin-payout-receipt-link" href={item.payout_receipt_url} target="_blank" rel="noreferrer" aria-label="Open seller payout receipt" title="Open seller payout receipt"><Paperclip size={16} aria-hidden="true" /></a>}
            {canRecordRefunds && item.refund_reference && <small>Buyer refund reference: {item.refund_reference}</small>}
          </div>
          {["paid", "shipped"].includes(item.status) && (!item.shipping_carrier?.trim() || !item.tracking_number?.trim()) && <small className="commerce-warning">The seller must enter both carrier and tracking number before delivery can be confirmed.</small>}
          {item.status === "disputed" && canResolveDisputes && claimTask("marketplace_dispute", item.id, (canAct) => <div className="commerce-item-actions">
            <button className="button button-dark" type="button" disabled={!canAct || busy === `seller-resolution-${item.id}`} onClick={() => void act(`seller-resolution-${item.id}`, { action: "resolve_dispute", itemId: item.id, outcome: "seller" })}>Resolve for seller (payout due)</button>
            <button className="button button-outline" type="button" disabled={!canAct || busy === `buyer-resolution-${item.id}`} onClick={() => void act(`buyer-resolution-${item.id}`, { action: "resolve_dispute", itemId: item.id, outcome: "buyer" })}>Resolve for buyer (refund due)</button>
          </div>)}
          {item.status === "refund_due" && canRecordRefunds && claimTask("buyer_refund", item.id, (canAct) => <form className="admin-reference-form" onSubmit={(event) => {
            event.preventDefault();
            const reference = refundReferences[item.id]?.trim() ?? "";
            if (reference.length < 3) {
              onNotice("Enter the completed buyer refund transaction reference.");
              return;
            }
            void act(`refund-${item.id}`, { action: "mark_refunded", itemId: item.id, reference }).then((success) => {
              if (success) setRefundReferences((current) => ({ ...current, [item.id]: "" }));
            });
          }}>
            <label className="field-label">Buyer refund transaction reference
              <input className="text-input" required minLength={3} maxLength={120} value={refundReferences[item.id] ?? ""} onChange={(event) => setRefundReferences((current) => ({ ...current, [item.id]: event.target.value }))} disabled={!canAct} />
            </label>
            <button className="button button-outline" type="submit" disabled={!canAct || busy === `refund-${item.id}` || (refundReferences[item.id]?.trim().length ?? 0) < 3}>{busy === `refund-${item.id}` ? "Recording…" : "Record buyer refund"}</button>
          </form>)}
        </div>)}
        </div>
      </details>)}
    </div> : <p className="admin-empty">{loading ? "Loading marketplace orders…" : "No orders match this filter and search."}</p>}
    <div className="admin-order-pagination">
      <span>{totalCount ? `Showing ${(page - 1) * 25 + 1}–${Math.min(page * 25, totalCount)} of ${totalCount} orders` : "No matching orders"}</span>
      <div>
        <button className="button button-outline" type="button" disabled={loading || page <= 1} onClick={() => {
          setPage((current) => Math.max(1, current - 1));
          setLoading(true);
        }}>Previous</button>
        <span>Page {page} of {Math.max(1, Math.ceil(totalCount / 25))}</span>
        <button className="button button-outline" type="button" disabled={loading || page >= Math.ceil(totalCount / 25)} onClick={() => {
          setPage((current) => current + 1);
          setLoading(true);
        }}>Next</button>
      </div>
    </div>
    <p className="commerce-note">Payment collection, holding buyer funds, seller bank/mobile-money transfers, and refunds are recorded manually. The app does not custody or automatically transfer money.</p>
  </section>;
}
