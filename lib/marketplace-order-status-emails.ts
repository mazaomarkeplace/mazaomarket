import "server-only";

import { sendLocalizedEmail } from "@/lib/email-localization";
import { getMarketplaceShipmentProgress } from "@/lib/marketplace-shipment-progress";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { formatWeightUnit } from "@/lib/weight-units";

type MarketplaceOrder = {
  control_number: string;
  buyer_name: string;
  buyer_email: string;
};

type OrderItemEmail = {
  id: string;
  order_id: string;
  seller_id: string | null;
  seller_email: string;
  produce_name: string;
  weight: number | string;
  unit: string;
  seller_amount: number | string;
  currency: string;
  status: string;
  shipping_carrier: string | null;
  tracking_number: string | null;
  buyer_received_at: string | null;
  dispute_resolution: string | null;
  order: MarketplaceOrder | MarketplaceOrder[] | null;
};

type ShipmentProgressEmailItem = {
  id: string;
  order_id: string;
  seller_id: string | null;
  buyer_received_at: string | null;
  status: string;
  shipping_carrier: string | null;
  tracking_number: string | null;
  produce_name: string;
  weight: number | string;
  unit: string;
};

type ItemEmailColumn = "buyer_shipped_email_sent_at" | "buyer_delivered_email_sent_at" | "payout_due_email_sent_at";
type ItemClaimColumn = "buyer_shipped_email_claimed_at" | "buyer_delivered_email_claimed_at" | "payout_due_email_claimed_at";

function relatedOrder(item: OrderItemEmail) {
  return Array.isArray(item.order) ? item.order[0] : item.order;
}

async function loadPendingItems(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  statuses: string[],
  sentColumn: ItemEmailColumn,
  claimColumn: ItemClaimColumn,
  reclaimBefore: string,
  orderId?: string,
) {
  let query = admin.from("marketplace_order_items")
    .select("id, order_id, seller_id, seller_email, produce_name, weight, unit, seller_amount, currency, status, shipping_carrier, tracking_number, buyer_received_at, dispute_resolution, order:marketplace_orders!inner(control_number, buyer_name, buyer_email)")
    .in("status", statuses)
    .is(sentColumn, null)
    .or(`${claimColumn}.is.null,${claimColumn}.lt.${reclaimBefore}`)
    .order("created_at")
    .limit(orderId ? 1000 : 100);
  if (orderId) query = query.eq("order_id", orderId);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as OrderItemEmail[];
}

async function loadShipmentProgressItems(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  orderId: string,
) {
  const { data, error } = await admin.from("marketplace_order_items")
    .select("id, order_id, seller_id, buyer_received_at, status, shipping_carrier, tracking_number, produce_name, weight, unit")
    .eq("order_id", orderId)
    .order("created_at")
    .limit(1000);
  if (error) throw error;
  return (data ?? []) as ShipmentProgressEmailItem[];
}

async function claimAndSendGroups(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  items: OrderItemEmail[],
  statuses: string[],
  sentColumn: ItemEmailColumn,
  claimColumn: ItemClaimColumn,
  reclaimBefore: string,
  groupKey: (item: OrderItemEmail) => string,
  send: (group: OrderItemEmail[]) => Promise<void>,
  label: string,
) {
  let sentCount = 0;
  let emailFailures = 0;
  const groups = new Map<string, OrderItemEmail[]>();
  for (const item of items) {
    const key = groupKey(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  for (const [key, group] of groups) {
    const claimedAt = new Date().toISOString();
    const itemIds = group.map((item) => item.id);
    const { data: claimedItems, error: claimError } = await admin.from("marketplace_order_items")
      .update({ [claimColumn]: claimedAt })
      .in("id", itemIds)
      .in("status", statuses)
      .is(sentColumn, null)
      .or(`${claimColumn}.is.null,${claimColumn}.lt.${reclaimBefore}`)
      .select("id");
    if (claimError) {
      emailFailures += 1;
      console.error(`Could not claim ${label} email for ${key}`, claimError);
      continue;
    }

    const claimedIds = new Set((claimedItems ?? []).map((item) => item.id));
    if (claimedIds.size !== itemIds.length) {
      if (claimedIds.size > 0) {
        const { error: releaseError } = await admin.from("marketplace_order_items")
          .update({ [claimColumn]: null })
          .in("id", [...claimedIds])
          .eq(claimColumn, claimedAt)
          .is(sentColumn, null);
        if (releaseError) console.error(`Could not release partial ${label} email claims.`, releaseError);
      }
      continue;
    }

    try {
      await send(group);
      const { data: sentItems, error: sentError } = await admin.from("marketplace_order_items")
        .update({ [sentColumn]: new Date().toISOString(), [claimColumn]: null })
        .in("id", itemIds)
        .eq(claimColumn, claimedAt)
        .is(sentColumn, null)
        .select("id");
      if (sentError) throw sentError;
      if ((sentItems ?? []).length !== itemIds.length) {
        throw new Error(`The ${label} email was sent, but its order-item sent markers were incomplete.`);
      }
      sentCount += 1;
    } catch (error) {
      emailFailures += 1;
      console.error(`${label} email failed for ${key}`, error);
      const { error: releaseError } = await admin.from("marketplace_order_items")
        .update({ [claimColumn]: null })
        .in("id", itemIds)
        .eq(claimColumn, claimedAt)
        .is(sentColumn, null);
      if (releaseError) console.error(`Could not release failed ${label} email claims for retry.`, releaseError);
    }
  }

  return { sentCount, emailFailures };
}

function shipmentGroupKey(item: Pick<OrderItemEmail, "id" | "order_id" | "seller_id" | "shipping_carrier" | "tracking_number">) {
  if (!item.shipping_carrier?.trim() || !item.tracking_number?.trim()) return item.id;
  return JSON.stringify([item.order_id, item.seller_id, item.shipping_carrier, item.tracking_number]);
}

function shipmentItemDescription(item: Pick<ShipmentProgressEmailItem, "produce_name" | "weight" | "unit" | "shipping_carrier" | "tracking_number">) {
  const tracking = item.shipping_carrier?.trim() && item.tracking_number?.trim()
    ? ` · ${item.shipping_carrier} · ${item.tracking_number}`
    : "";
  return `- ${item.produce_name} · ${item.weight} ${formatWeightUnit(item.unit)}${tracking}`;
}

function otherShipmentProgressSummary(items: ShipmentProgressEmailItem[], currentGroup: OrderItemEmail[]) {
  const currentShipmentKeys = new Set(currentGroup.map(shipmentGroupKey));
  const otherItems = items.filter((item) => !currentShipmentKeys.has(shipmentGroupKey(item)));
  const hasTracking = (item: ShipmentProgressEmailItem) =>
    Boolean(item.shipping_carrier?.trim() && item.tracking_number?.trim());
  const awaitingDeliveryConfirmation = otherItems.filter(
    (item) => ["paid", "shipped"].includes(item.status) && hasTracking(item),
  );
  return {
    count: awaitingDeliveryConfirmation.length,
    items: awaitingDeliveryConfirmation.map(shipmentItemDescription).join("\n"),
  };
}

export async function sendPendingMarketplaceOrderStatusEmails(options: { orderId?: string; itemId?: string } = {}) {
  const admin = createSupabaseAdminClient();
  let orderId = options.orderId;
  if (!orderId && options.itemId) {
    const { data: item, error } = await admin.from("marketplace_order_items")
      .select("order_id")
      .eq("id", options.itemId)
      .maybeSingle();
    if (error) throw error;
    if (!item) throw new Error("The updated marketplace order item could not be found for email delivery.");
    orderId = item.order_id;
  }

  const reclaimBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const totals = { sentCount: 0, emailFailures: 0 };
  const shipmentKey = (item: OrderItemEmail) => shipmentGroupKey(item);

  const shippedItems = await loadPendingItems(
    admin,
    ["shipped"],
    "buyer_shipped_email_sent_at",
    "buyer_shipped_email_claimed_at",
    reclaimBefore,
    orderId,
  );
  const shippedResult = await claimAndSendGroups(
    admin,
    shippedItems,
    ["shipped"],
    "buyer_shipped_email_sent_at",
    "buyer_shipped_email_claimed_at",
    reclaimBefore,
    shipmentKey,
    async (group) => {
      const item = group[0];
      const order = relatedOrder(item);
      if (!order?.buyer_email) throw new Error("The buyer email address is unavailable.");
      const hasConfirmedReceipt = group.some((groupItem) => Boolean(groupItem.buyer_received_at));
      const tracking = [item.shipping_carrier?.trim(), item.tracking_number?.trim()].filter(Boolean).join(" · ") || "—";
      const shipmentProgress = getMarketplaceShipmentProgress(await loadShipmentProgressItems(admin, item.order_id));
      const pendingItems = shipmentProgress.pendingItems
        .map((pendingItem) => `- ${pendingItem.produce_name} · ${pendingItem.weight} ${formatWeightUnit(pendingItem.unit)}`)
        .join("\n");
      await sendLocalizedEmail(admin, {
        to: order.buyer_email,
        templateKey: hasConfirmedReceipt ? "buyer_shipment_confirmed" : "buyer_shipment_tracking",
        values: {
          buyerName: order.buyer_name,
          orderNumber: order.control_number,
          tracking,
          itemCount: String(group.length),
          items: group.map((groupItem) =>
            `- ${groupItem.produce_name} · ${groupItem.weight} ${formatWeightUnit(groupItem.unit)}`,
          ).join("\n"),
          pendingCount: String(shipmentProgress.pendingItems.length),
          pendingItems,
        },
      });
    },
    "buyer shipment",
  );
  totals.sentCount += shippedResult.sentCount;
  totals.emailFailures += shippedResult.emailFailures;

  const deliveredItems = await loadPendingItems(
    admin,
    ["delivered", "payout_due"],
    "buyer_delivered_email_sent_at",
    "buyer_delivered_email_claimed_at",
    reclaimBefore,
    orderId,
  );
  const deliveredResult = await claimAndSendGroups(
    admin,
    deliveredItems,
    ["delivered", "payout_due"],
    "buyer_delivered_email_sent_at",
    "buyer_delivered_email_claimed_at",
    reclaimBefore,
    shipmentKey,
    async (group) => {
      const item = group[0];
      const order = relatedOrder(item);
      if (!order?.buyer_email) throw new Error("The buyer email address is unavailable.");
      const receiptConfirmed = group.some((groupItem) => Boolean(groupItem.buyer_received_at));
      const sellerFavored = group.some((groupItem) => groupItem.dispute_resolution === "seller");
      const payoutDue = group.some((groupItem) => groupItem.status === "payout_due");
      const otherShipmentProgress = otherShipmentProgressSummary(
        await loadShipmentProgressItems(admin, item.order_id),
        group,
      );
      const shipmentContents = group.map(shipmentItemDescription).join("\n");
      const templateKey = receiptConfirmed
        ? "buyer_delivery_receipt_confirmed"
        : sellerFavored
          ? "buyer_delivery_seller_favored"
          : payoutDue
            ? "buyer_delivery_payout_due"
            : "buyer_delivery_action_required";
      await sendLocalizedEmail(admin, {
        to: order.buyer_email,
        templateKey,
        values: {
          buyerName: order.buyer_name,
          orderNumber: order.control_number,
          shipmentContents,
          otherShipmentCount: String(otherShipmentProgress.count),
          otherShipmentItems: otherShipmentProgress.items,
        },
      });
    },
    "buyer delivery",
  );
  totals.sentCount += deliveredResult.sentCount;
  totals.emailFailures += deliveredResult.emailFailures;

  const payoutItems = await loadPendingItems(
    admin,
    ["payout_due"],
    "payout_due_email_sent_at",
    "payout_due_email_claimed_at",
    reclaimBefore,
    orderId,
  );
  const payoutResult = await claimAndSendGroups(
    admin,
    payoutItems,
    ["payout_due"],
    "payout_due_email_sent_at",
    "payout_due_email_claimed_at",
    reclaimBefore,
    (item) => JSON.stringify([item.order_id, item.seller_id ?? item.seller_email.toLowerCase(), item.seller_email.toLowerCase()]),
    async (group) => {
      const item = group[0];
      const order = relatedOrder(item);
      const sellerEmail = item.seller_email.trim();
      if (!order || !sellerEmail) throw new Error("The seller email address or parent order is unavailable.");
      const lines = group.map((groupItem) =>
        `- ${groupItem.produce_name} (${groupItem.weight} ${groupItem.unit}): ${groupItem.currency} ${Number(groupItem.seller_amount).toLocaleString("en-US")}`,
      );
      const payoutTotals = new Map<string, number>();
      for (const groupItem of group) {
        payoutTotals.set(groupItem.currency, (payoutTotals.get(groupItem.currency) ?? 0) + Number(groupItem.seller_amount));
      }
      const totalsText = [...payoutTotals.entries()]
        .map(([currency, amount]) => `${currency} ${amount.toLocaleString("en-US")}`)
        .join(" · ");
      await sendLocalizedEmail(admin, {
        to: sellerEmail,
        templateKey: "seller_payout_due",
        values: {
          orderNumber: order.control_number,
          items: lines.join("\n"),
          totals: totalsText,
        },
      });
    },
    "seller payout due",
  );
  totals.sentCount += payoutResult.sentCount;
  totals.emailFailures += payoutResult.emailFailures;

  return totals;
}

export async function sendMarketplaceOrderStatusEmailsAfterAction(itemId: string, action: string) {
  try {
    return await sendPendingMarketplaceOrderStatusEmails({ itemId });
  } catch (error) {
    console.error(`${action} succeeded, but order email processing failed for item ${itemId}.`, error);
    return { sentCount: 0, emailFailures: 1 };
  }
}

export function marketplaceOrderStatusEmailWarning(emailFailures: number) {
  return emailFailures > 0
    ? "The order was updated, but one or more notification emails are still pending. The scheduler will retry."
    : undefined;
}
