"use client";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Paperclip, Search, X } from "lucide-react";
import Image from "next/image";
import { createPortal } from "react-dom";
import PrivateOfferForm from "./private-offer-form";
import PayoutMethodDetails from "./payout-method-details";
import { fetchWithWebsiteSession } from "@/lib/client-website-session";
import { getMarketplaceShipmentProgress } from "@/lib/marketplace-shipment-progress";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";
import { convertWeight, formatWeightUnit, isWeightUnit, type WeightUnit } from "@/lib/weight-units";

function CommerceDialogScrollIndicator() {
  const indicatorRef = useRef<HTMLDivElement>(null);
  const scrollRootRef = useRef<HTMLElement | null>(null);

  const updateScrollIndicator = useCallback(() => {
    const scrollRoot = scrollRootRef.current;
    const track = indicatorRef.current;
    const thumb = track?.querySelector<HTMLElement>(".commerce-dialog-scrollbar-thumb");
    if (!scrollRoot || !track || !thumb) return;

    const scrollRange = scrollRoot.scrollHeight - scrollRoot.clientHeight;
    const trackHeight = track.clientHeight;
    const canScroll = scrollRange > 1 && trackHeight > 0;
    track.dataset.visible = String(canScroll);
    track.setAttribute("aria-valuemax", String(Math.ceil(scrollRange)));
    track.setAttribute("aria-valuenow", String(Math.round(scrollRoot.scrollTop)));
    if (!canScroll) return;

    const thumbHeight = Math.min(trackHeight, Math.max(44, trackHeight * scrollRoot.clientHeight / scrollRoot.scrollHeight));
    const thumbTravel = trackHeight - thumbHeight;
    thumb.style.height = `${thumbHeight}px`;
    thumb.style.transform = `translateY(${scrollRoot.scrollTop / scrollRange * thumbTravel}px)`;
  }, []);

  useEffect(() => {
    const indicator = indicatorRef.current;
    const scrollRoot = indicator?.closest<HTMLElement>(".dialog-panel");
    const content = scrollRoot?.querySelector(".commerce-panel");
    if (!indicator || !scrollRoot || !content) return;

    scrollRootRef.current = scrollRoot;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateScrollIndicator);
    observer?.observe(scrollRoot);
    observer?.observe(content);
    scrollRoot.addEventListener("scroll", updateScrollIndicator);
    scrollRoot.addEventListener("load", updateScrollIndicator, true);
    window.addEventListener("resize", updateScrollIndicator);
    updateScrollIndicator();
    return () => {
      observer?.disconnect();
      scrollRoot.removeEventListener("scroll", updateScrollIndicator);
      scrollRoot.removeEventListener("load", updateScrollIndicator, true);
      window.removeEventListener("resize", updateScrollIndicator);
      scrollRootRef.current = null;
    };
  }, [updateScrollIndicator]);

  const scrollToPointer = (clientY: number) => {
    const scrollRoot = scrollRootRef.current;
    const track = indicatorRef.current;
    const thumb = track?.querySelector<HTMLElement>(".commerce-dialog-scrollbar-thumb");
    if (!scrollRoot || !track || !thumb) return;

    const scrollRange = scrollRoot.scrollHeight - scrollRoot.clientHeight;
    const trackRect = track.getBoundingClientRect();
    const thumbTravel = trackRect.height - thumb.offsetHeight;
    if (scrollRange <= 0 || thumbTravel <= 0) return;

    const position = Math.min(1, Math.max(0, (clientY - trackRect.top - thumb.offsetHeight / 2) / thumbTravel));
    scrollRoot.scrollTop = position * scrollRange;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const scrollRoot = scrollRootRef.current;
    if (!scrollRoot) return;

    const step = Math.max(40, scrollRoot.clientHeight * 0.1);
    switch (event.key) {
      case "ArrowDown":
        scrollRoot.scrollTop += step;
        break;
      case "ArrowUp":
        scrollRoot.scrollTop -= step;
        break;
      case "PageDown":
        scrollRoot.scrollTop += scrollRoot.clientHeight * 0.9;
        break;
      case "PageUp":
        scrollRoot.scrollTop -= scrollRoot.clientHeight * 0.9;
        break;
      case "Home":
        scrollRoot.scrollTop = 0;
        break;
      case "End":
        scrollRoot.scrollTop = scrollRoot.scrollHeight;
        break;
      default:
        return;
    }
    event.preventDefault();
    updateScrollIndicator();
  };

  return <div
    className="commerce-dialog-scrollbar"
    ref={indicatorRef}
    role="scrollbar"
    aria-label="Orders and Cart panel scroll"
    aria-controls="commerce-dialog-scroll-region"
    aria-orientation="vertical"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={0}
    data-visible="false"
    tabIndex={0}
    onKeyDown={handleKeyDown}
    onPointerDown={(event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      scrollToPointer(event.clientY);
    }}
    onPointerMove={(event) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) scrollToPointer(event.clientY);
    }}
    onPointerUp={(event) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    }}
    onPointerCancel={(event) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    }}
  >
    <div className="commerce-dialog-scrollbar-thumb" aria-hidden="true" />
  </div>;
}

type Currency = "TZS" | "USD";
type CartListing = {
  id: number;
  produce_name: string;
  color: string | null;
  comment: string | null;
  available_weight: number;
  minimum_purchase_weight: number;
  unit: WeightUnit;
  minimum_purchase_unit: WeightUnit;
  price: number | string;
  currency: Currency;
  signed_image_url: string | null;
  signed_image_gallery_urls: string[];
  country: string;
  region: string;
  district: string;
  street: string;
  status: string;
  is_active: boolean;
  marketplace_state: string;
};
type CartItem = { id: string; listing_id: number; quantity: number; updated_at: string; stale: boolean; listing: CartListing | null };
type OrderItem = {
  id: string;
  listing_id: number | null;
  private_offer_id?: string | null;
  produce_name: string;
  weight: number;
  unit: string;
  total_price: string | number;
  seller_amount: string | number;
  platform_fee_amount: string | number;
  currency: Currency;
  status: string;
  cart_listing_snapshot?: CartListing | null;
  seller_response_timed_out?: boolean;
  seller_response_deadline: string;
  seller_responded_at: string | null;
  shipping_carrier: string | null;
  tracking_number: string | null;
  shipment_group_key?: string | null;
  delivered_at: string | null;
  buyer_received_at: string | null;
  disputed_at: string | null;
  dispute_reason: string | null;
  payout_reference: string | null;
  payout_group_key?: string | null;
  payout_receipt_url?: string | null;
  payout_bank_name?: string | null;
  payout_bank_account_number?: string | null;
  payout_bank_account_holder_name?: string | null;
  payout_bank_snapshot_at?: string | null;
  payout_method_type?: "bank" | "mobile_money" | "lipa_number" | null;
  payout_provider?: string | null;
  payout_account_name?: string | null;
  payout_account_number?: string | null;
  payout_reference_number?: string | null;
  payout_method_snapshot_at?: string | null;
  order?: {
    id: string;
    control_number: string;
    payment_status: string;
    payment_deadline: string | null;
    currency: Currency;
    buyer_name?: string;
    buyer_phone?: string;
    delivery_country?: string;
    delivery_region?: string;
    delivery_district?: string;
    delivery_address?: string;
  };
};

type BuyerOrder = {
  id: string;
  control_number: string;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string;
  delivery_country: string;
  delivery_region: string;
  delivery_district: string;
  delivery_address: string;
  payment_status: string;
  payment_deadline: string | null;
  payment_reference: string | null;
  payment_note: string | null;
  payment_rejection_reason: string | null;
  payment_stock_conflict: boolean;
  payment_stock_conflict_resolution: string | null;
  payment_stock_conflict_note: string | null;
  total_amount: string | number;
  currency: Currency;
  seller_response_deadline: string;
  items: OrderItem[];
};
type PrivateOffer = {
  id: string;
  attempt_number: number;
  produce_name: string;
  weight: number;
  unit: string;
  color: string;
  shape: string;
  quality: string;
  country: string;
  region: string;
  district: string;
  seller_amount?: string | number;
  platform_fee_rate?: string | number;
  platform_fee_amount?: string | number;
  total_price: string | number;
  currency: Currency;
  status: string;
  availability_confirmed_at?: string | null;
  checkout_deadline?: string | null;
  signed_image_url: string | null;
  decline_reason: string | null;
  decline_explanation: string | null;
};
type PrivateOfferThread = {
  id: string;
  request_id: number;
  side: "buyer" | "seller";
  state: string;
  close_reason: string | null;
  attempt_count: number;
  seller_username: string;
  request: { produce_name: string; weight: string | number; unit: string; color: string; shape: string; quality: string; offer: string | number; currency: Currency; location: string } | null;
  offers: PrivateOffer[];
};
type CommerceData = {
  orderStatusChannel: string | null;
  profile: {
    display_name: string;
    email: string;
    phone: string | null;
    delivery_country: string | null;
    delivery_region: string | null;
    delivery_district: string | null;
    delivery_address: string | null;
  };
  cartItems: CartItem[];
  buyerOrders: BuyerOrder[];
  sellerItems: OrderItem[];
  buyerOrdersHasMore: boolean;
  sellerItemsHasMore: boolean;
  sellerOpenOrdersCount: number;
  buyerOpenOrdersCount: number;
  buyerAwaitingPaymentItemCount: number;
  buyerHistoryCount: number;
  sellerHistoryItemCount: number;
  privateOffersCount: number;
  sellingCount: number;
  buyingCount: number;
  paymentMethods: { method: string; accountNumber: string; holderName?: string }[];
  paymentInstructions: string;
  privateOffers: { threads: PrivateOfferThread[]; feeRate: number | null; usdEnabled: boolean };
};

type CommerceCounters = Pick<CommerceData, "sellerOpenOrdersCount" | "buyerOpenOrdersCount" | "buyerAwaitingPaymentItemCount" | "privateOffersCount" | "sellingCount" | "buyingCount"> & {
  cartListingIds: number[];
};
type CommercePanelTab = "offers" | "cart" | "buying" | "selling";

function amount(value: number | string, currency: Currency) {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: currency === "USD" ? 2 : 0,
    maximumFractionDigits: currency === "USD" ? 2 : 0,
  }).format(Number(value));
  return `${currency === "TZS" ? "TSh" : "$"} ${formatted}`;
}

function produceDetails(variety: string | null | undefined, grade: string | null | undefined) {
  const details = [
    variety && `Variety: ${variety}`,
    grade && grade !== "Not specified" && `Grade: ${grade}`,
  ].filter(Boolean);
  return details.join(" · ") || "No variety or grade specified";
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

const buyerShippedStatusLabel = "Your order has been shipped. Confirm receipt after delivery";
const buyerDeliveredStatusLabel = "Carrier delivery confirmed. Confirm receipt. For a delivery problem, report it.";
const buyerReceiptConfirmedStatusLabel = "You confirmed receipt.";
function buyerOrderStatusLabel(order: BuyerOrder) {
  if (order.payment_stock_conflict_resolution === "refund_due") return "Refund due after stock conflict";
  if (order.payment_stock_conflict_resolution === "payment_not_received") return "Stock conflict resolved";
  if (order.payment_stock_conflict && order.payment_status === "payment_submitted") return "Stock conflict · admin review";
  if (order.items.some((item) => item.status === "disputed")) return "disputed";
  if (order.items.some((item) => item.status === "refund_due")) return "refund due";
  if (order.items.some((item) => item.status === "payout_due")) return "Seller payout pending";
  if (order.items.some((item) => item.status === "delivered")) return buyerDeliveredStatusLabel;
  if (order.items.some((item) => item.status === "shipped" && item.buyer_received_at)) return buyerReceiptConfirmedStatusLabel;
  if (order.items.some((item) => item.status === "shipped")) return buyerShippedStatusLabel;
  if (order.items.length > 0 && order.items.every((item) => item.status === "payout_paid")) return "Completed. The seller has been paid.";
  if (order.payment_rejection_reason) return "Payment rejected by administrator";
  const status = order.payment_status;
  if (status === "awaiting_sellers" || status === "awaiting_seller") return "Awaiting seller to confirm availability";
  if (status === "awaiting_payment") return "Awaiting you to pay";
  if (status === "payment_submitted") return "You submitted payment for verification";
  if (status === "paid") return "Your payment is verified. Awaiting seller to dispatch your order.";
  return statusLabel(status);
}

function privateOfferStatusLabel(status: string, side: "buyer" | "seller", closeReason?: string | null, threadState?: string) {
  if (status === "pending") return side === "buyer" ? "New offer · review needed" : "Waiting for buyer response";
  if (status === "accepted") return side === "buyer" ? "Seller finalizing product details" : "Your confirmation is needed";
  if (status === "declined") return side === "buyer" ? "You declined this offer" : "Buyer declined your offer";
  if (status === "awaiting_buyer_checkout") return side === "buyer" ? "Accepted · checkout required" : "Buyer accepted · checkout pending";
  if (status === "ordered") return "Order placed · see My orders";
  if (status === "closed" && threadState === "open") return "Checkout cancelled · request reopened";
  if (status === "closed" && closeReason === "buyer_checkout_expired") return "Checkout expired · request reopened";
  if (status === "closed" && closeReason === "buyer_cancelled_checkout") return "Checkout cancelled · request reopened";
  if (status === "closed") return "Offer closed";
  return statusLabel(status);
}

function offerDifference(requestOffer: string | number, sellerOffer: string | number, currency: Currency, side: "buyer" | "seller") {
  const requested = Number(requestOffer);
  const seller = Number(sellerOffer);
  if (!Number.isFinite(requested) || !Number.isFinite(seller)) return null;
  const difference = seller - requested;
  if (difference === 0) return side === "seller"
    ? "Your offer matches the buyer’s original request."
    : "Seller offer matches your requested offer.";
  const absoluteDifference = amount(Math.abs(difference), currency);
  if (side === "seller") {
    return difference > 0
      ? `Your offer is ${absoluteDifference} higher than the buyer’s original request.`
      : `Your offer is ${absoluteDifference} lower than the buyer’s original request.`;
  }
  return difference > 0
    ? `Seller offer is ${absoluteDifference} higher than your request.`
    : `Seller offer is ${absoluteDifference} lower than your request.`;
}

function privateOfferAmountForSide(offer: Pick<PrivateOffer, "seller_amount" | "total_price">, side: "buyer" | "seller") {
  return side === "seller" ? offer.seller_amount ?? offer.total_price : offer.total_price;
}

const completedOrderItemStatuses = new Set(["unavailable", "payout_paid", "refunded", "expired", "cancelled"]);

function isBuyerOrderHistory(order: BuyerOrder) {
  if (["expired", "cancelled"].includes(order.payment_status)) return true;
  return order.payment_status === "paid" && order.items.length > 0 &&
    order.items.every((item) => completedOrderItemStatuses.has(item.status));
}

function buyerOrderHistoryLabel(order: BuyerOrder) {
  if (order.payment_stock_conflict_resolution === "refund_due") return "Refund due after stock conflict";
  if (order.payment_stock_conflict_resolution === "payment_not_received") return "Stock conflict resolved";
  if (order.payment_rejection_reason) return "Payment rejected";
  if (order.payment_status === "cancelled" &&
    order.items.some((item) => item.seller_response_timed_out)) {
    return "Availability not confirmed in time";
  }
  if (order.items.some((item) => item.status === "payout_paid")) return "Completed. The seller has been paid.";
  return ["expired", "cancelled"].includes(order.payment_status) ? statusLabel(order.payment_status) : "completed";
}

function orderItemStatusLabel(item: OrderItem) {
  if (item.seller_response_timed_out) return "Seller didn’t confirm availability in time";
  if (item.status === "unavailable") return "Seller confirmed unavailable";
  if (item.status === "payout_due") return "Seller payout pending";
  if (item.status === "payout_paid") return "Completed. The seller has been paid.";
  if (item.status === "refund_due") return "Refund due";
  if (item.status === "delivered") return buyerDeliveredStatusLabel;
  if (item.status === "shipped" && item.buyer_received_at) return buyerReceiptConfirmedStatusLabel;
  if (item.status === "shipped") return buyerShippedStatusLabel;
  return statusLabel(item.status);
}

function sellerOrderItemStatusLabel(item: OrderItem) {
  if (item.status === "awaiting_seller") return "Awaiting you to confirm availability";
  if (item.status === "awaiting_payment") return "Awaiting buyer payment";
  if (item.status === "payment_submitted") return "Buyer submitted payment for admin verification";
  if (item.status === "paid") return "Ship this Order";
  if (item.status === "shipped") return "You submitted tracking details. Awaiting delivery confirmation.";
  if (item.status === "delivered") return "Order delivered. Awaiting buyer to confirm receipt.";
  if (item.status === "payout_due") return "Your payout is due";
  if (item.status === "payout_paid") return "Your payout has been sent, view receipt.";
  if (item.status === "refund_due") return "Refund due";
  return orderItemStatusLabel(item);
}

export default function CommercePanel({ onNotice, onCounters, marketplaceTransactionsDisabled, subscriptionStatus, onRetrySubscription, onOpenSubscription }: {
  onNotice: (message: string) => void;
  onCounters: (counts: CommerceCounters) => void;
  marketplaceTransactionsDisabled: boolean;
  subscriptionStatus: "active" | "inactive" | "checking" | "error";
  onRetrySubscription: () => void;
  onOpenSubscription: () => void;
}) {
  const [data, setData] = useState<CommerceData | null>(null);
  const [freshnessNow, setFreshnessNow] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [receiptConfirmationItemId, setReceiptConfirmationItemId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CommercePanelTab>("cart");
  const [autoOpenBuyerOrderId, setAutoOpenBuyerOrderId] = useState<string | null>(null);
  const [buyerOrderToScrollId, setBuyerOrderToScrollId] = useState<string | null>(null);
  const [buyerOlderOrders, setBuyerOlderOrders] = useState<BuyerOrder[]>([]);
  const [sellerOlderItems, setSellerOlderItems] = useState<OrderItem[]>([]);
  const [buyerHistoryHasMore, setBuyerHistoryHasMore] = useState(false);
  const [sellerHistoryHasMore, setSellerHistoryHasMore] = useState(false);
  const [historyLoading, setHistoryLoading] = useState<"buyer" | "seller" | "">("");
  const [buyerOrderSearch, setBuyerOrderSearch] = useState("");
  const [sellerOrderSearch, setSellerOrderSearch] = useState("");
  const [buyerStatusFilter, setBuyerStatusFilter] = useState("all");
  const [sellerStatusFilter, setSellerStatusFilter] = useState("all");
  const [cartSearch, setCartSearch] = useState("");
  const [cartStatusFilter, setCartStatusFilter] = useState("all");
  const [cartQuantityDrafts, setCartQuantityDrafts] = useState<Record<string, string>>({});
  const [cartPhotoGallery, setCartPhotoGallery] = useState<{ images: string[]; produce: string; index: number } | null>(null);
  const [privateOfferSearch, setPrivateOfferSearch] = useState("");
  const [privateOfferStatusFilter, setPrivateOfferStatusFilter] = useState("all");
  const [selectedPrivateThreadId, setSelectedPrivateThreadId] = useState<string | null>(null);
  const [buyerActivePage, setBuyerActivePage] = useState(1);
  const [buyerHistoryPage, setBuyerHistoryPage] = useState(1);
  const [sellerActivePage, setSellerActivePage] = useState(1);
  const [sellerHistoryPage, setSellerHistoryPage] = useState(1);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");

  const [paymentReferences, setPaymentReferences] = useState<Record<string, string>>({});
  const [paymentNotes, setPaymentNotes] = useState<Record<string, string>>({});
  const [paymentProofFiles, setPaymentProofFiles] = useState<Record<string, string>>({});
  const [shipping, setShipping] = useState<Record<string, { carrier: string; tracking: string }>>({});
  const [disputeReasons, setDisputeReasons] = useState<Record<string, string>>({});
  const [disputeItems, setDisputeItems] = useState<Record<string, string>>({});
  const [openDisputeForms, setOpenDisputeForms] = useState<Record<string, boolean>>({});
  const [acceptOffer, setAcceptOffer] = useState<PrivateOffer | null>(null);
  const [acceptRequestOffer, setAcceptRequestOffer] = useState<string | number | null>(null);
  const [acceptRequestCurrency, setAcceptRequestCurrency] = useState<Currency>("TZS");
  const [acceptRequestDetails, setAcceptRequestDetails] = useState<PrivateOfferThread["request"]>(null);
  const [declineOffer, setDeclineOffer] = useState<PrivateOffer | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [declineExplanation, setDeclineExplanation] = useState("");
  const refreshSequence = useRef(0);
  const autoOpenBuyerOrderRef = useRef<HTMLDetailsElement | null>(null);
  const autoOpenBuyerPaymentFormRef = useRef<HTMLFormElement | null>(null);
  const knownSellerPrivateOfferOrderIds = useRef<Set<string> | null>(null);
  const quantityUpdatesInFlight = useRef(new Set<string>());
  const cartRefreshTimer = useRef<number | null>(null);

  useEffect(() => {
    const updateFreshnessClock = () => setFreshnessNow(Date.now());
    updateFreshnessClock();
    const interval = window.setInterval(updateFreshnessClock, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!cartPhotoGallery) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setCartPhotoGallery(null);
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setCartPhotoGallery((current) => current && ({ ...current, index: (current.index + current.images.length - 1) % current.images.length }));
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setCartPhotoGallery((current) => current && ({ ...current, index: (current.index + 1) % current.images.length }));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cartPhotoGallery]);

  useEffect(() => () => {
    if (cartRefreshTimer.current !== null) window.clearTimeout(cartRefreshTimer.current);
  }, []);

  const refresh = useCallback(async () => {
    const requestSequence = ++refreshSequence.current;
    const [response, offersResponse] = await Promise.all([
      fetchWithWebsiteSession("/api/commerce", { cache: "no-store" }),
      fetchWithWebsiteSession("/api/marketplace-offers", { cache: "no-store" }),
    ]);
    const [result, offersResult] = await Promise.all([response.json(), offersResponse.json()]);
    if (requestSequence !== refreshSequence.current) return;
    if (!response.ok) throw new Error(result.error ?? "Could not load your cart and orders.");
    if (!offersResponse.ok) throw new Error(offersResult.error ?? "Could not load private offers.");
    const commerce = { ...result, privateOffers: offersResult } as CommerceData;
    const sellerPrivateOfferOrderIds = new Set(
      commerce.sellerItems.flatMap((item) => item.private_offer_id ? [item.private_offer_id] : []),
    );
    if (knownSellerPrivateOfferOrderIds.current) {
      const newPrivateOfferOrder = [...sellerPrivateOfferOrderIds].some(
        (offerId) => !knownSellerPrivateOfferOrderIds.current?.has(offerId),
      );
      if (newPrivateOfferOrder) {
        setActiveTab((current) => current === "offers" ? "selling" : current);
      }
    }
    knownSellerPrivateOfferOrderIds.current = sellerPrivateOfferOrderIds;
    setData(commerce);
    setBuyerOlderOrders([]);
    setSellerOlderItems([]);
    setBuyerHistoryHasMore(commerce.buyerOrdersHasMore);
    setSellerHistoryHasMore(commerce.sellerItemsHasMore);
    onCounters({ ...commerce, cartListingIds: commerce.cartItems.map((item) => item.listing_id) });
    setBuyerName((current) => current || commerce.profile.display_name || "");
    setBuyerPhone((current) => current || commerce.profile.phone || "");
    setCountry((current) => current || commerce.profile.delivery_country || "");
    setRegion((current) => current || commerce.profile.delivery_region || "");
    setDistrict((current) => current || commerce.profile.delivery_district || "");
    setAddress((current) => current || commerce.profile.delivery_address || "");
    setLoading(false);
  }, [onCounters]);

  useEffect(() => {
    let active = true;
    void refresh().catch((error: unknown) => {
      if (active) onNotice(error instanceof Error ? error.message : "Could not load your cart and orders.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh().catch((error: unknown) => {
        if (active) onNotice(error instanceof Error ? error.message : "Could not refresh your orders.");
      });
    };
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [onNotice, refresh]);

  useEffect(() => {
    if (!isSupabaseConfigured || !data?.orderStatusChannel) return;
    let active = true;
    let refreshTimer: number | undefined;
    const scheduleRefresh = () => {
      if (document.visibilityState !== "visible" || refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        void refresh().catch((error: unknown) => {
          if (active) onNotice(error instanceof Error ? error.message : "Could not refresh your orders.");
        });
      }, 200);
    };
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`marketplace-order-status:${data.orderStatusChannel}`)
      .on("broadcast", { event: "order_status_changed" }, scheduleRefresh)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          scheduleRefresh();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn(`Order status Realtime subscription status: ${status}.`);
        }
      });
    return () => {
      active = false;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [data?.orderStatusChannel, onNotice, refresh]);

  useEffect(() => {
    if (!buyerOrderToScrollId || !data) return;
    const targetOrder = data.buyerOrders.find((order) => order.id === buyerOrderToScrollId);
    if (!targetOrder) return;
    const isAwaitingPayment = targetOrder.payment_status === "awaiting_payment";
    if ((activeTab === "cart") !== isAwaitingPayment) return;
    const target = autoOpenBuyerPaymentFormRef.current ?? autoOpenBuyerOrderRef.current;
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    setBuyerOrderToScrollId(null);
  }, [activeTab, buyerOrderToScrollId, data]);

  const perform = async (key: string, action: string, values: Record<string, unknown>) => {
    setBusy(key);
    let checkoutCreatedOrder = false;
    let sellerAvailabilitySaved = false;
    try {
      const response = await fetchWithWebsiteSession("/api/commerce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...values }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The request could not be completed.");
      if (action === "seller_availability") sellerAvailabilitySaved = true;
      if (action === "checkout") {
        const orderId = result.order?.id;
        if (typeof orderId !== "string" || !orderId) {
          throw new Error("The order was created, but its order details could not be opened. Refresh your Buying orders.");
        }
        checkoutCreatedOrder = true;
        setBuyerOrderSearch("");
        setBuyerStatusFilter("all");
        setBuyerActivePage(1);
        setAutoOpenBuyerOrderId(orderId);
        setBuyerOrderToScrollId(orderId);
        setActiveTab(result.order.payment_status === "awaiting_payment" ? "cart" : "buying");
      }
      if (result.warning) onNotice(result.warning);
      if (action === "set_cart_quantity" && values.refresh === true) {
        onNotice("Cart item refreshed. Check the current stock and price before checkout.");
      }
      if (action === "seller_availability") {
        onNotice(result.finalized
          ? result.paymentStatus === "awaiting_payment"
            ? "Seller responses are complete. The buyer can now pay for available items."
            : "No items were available, so the order was cancelled."
          : values.available === true
            ? "Availability confirmed. The buyer can pay after the other sellers respond."
            : "Marked unavailable. The buyer will be updated when sellers finish responding.");
      }
      if (action === "set_cart_quantity") {
        const cartItemId = typeof values.cartItemId === "string" ? values.cartItemId : "";
        const quantity = Number(result.quantity);
        if (!cartItemId || !Number.isFinite(quantity) || quantity <= 0) {
          throw new Error("The updated cart quantity could not be confirmed.");
        }
        setData((current) => current ? {
          ...current,
          cartItems: current.cartItems.map((item) => item.id === cartItemId
            ? { ...item, quantity, updated_at: new Date().toISOString(), stale: false }
            : item),
        } : current);
        setCartQuantityDrafts((current) => {
          if (!(cartItemId in current)) return current;
          const next = { ...current };
          delete next[cartItemId];
          return next;
        });
        if (values.refresh === true) {
          try {
            await refresh();
          } catch (error) {
            onNotice(error instanceof Error
              ? `Cart item refreshed, but its latest details could not be loaded: ${error.message}`
              : "Cart item refreshed, but its latest details could not be loaded.");
          }
        } else {
          if (cartRefreshTimer.current !== null) window.clearTimeout(cartRefreshTimer.current);
          cartRefreshTimer.current = window.setTimeout(() => {
            cartRefreshTimer.current = null;
            void refresh().catch((error: unknown) => {
              onNotice(error instanceof Error
                ? `Quantity updated, but cart details could not be refreshed: ${error.message}`
                : "Quantity updated, but cart details could not be refreshed.");
            });
          }, 300);
        }
        return result;
      }
      const removedCartItemId = values.cartItemId;
      if (action === "remove_from_cart" && typeof removedCartItemId === "string") {
        setCartQuantityDrafts((current) => {
          if (!(removedCartItemId in current)) return current;
          const next = { ...current };
          delete next[removedCartItemId];
          return next;
        });
      }
      if (action === "relist_unavailable") onNotice("You confirmed the product is in stock and relisted it on the market.");
      if (action === "hide_order_history") {
        onNotice(`Removed this entry from your ${values.side === "buyer" ? "buying" : "selling"} order history. Transaction records remain available to Mazaomarket.`);
      }
      if (action === "clear_order_history") {
        onNotice(`Cleared ${result.hiddenCount} entries from your ${values.side === "buyer" ? "buying" : "selling"} order history. Transaction records remain available to Mazaomarket.`);
      }
      if (action === "delete_expired_order") onNotice("The expired order was removed from your history. Transaction records remain available to Mazaomarket.");
      await refresh();
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The request could not be completed.";
      onNotice(checkoutCreatedOrder
        ? `Your order was created, but its latest details could not be loaded: ${message}`
        : sellerAvailabilitySaved
          ? `Your availability response was saved, but the latest order details could not be loaded: ${message}`
          : message);
      return null;
    } finally {
      setBusy("");
    }
  };

  const loadOlderHistory = async (type: "buyer" | "seller") => {
    if (!data || historyLoading) return;
    setHistoryLoading(type);
    try {
      const currentLength = type === "buyer"
        ? data.buyerOrders.length + buyerOlderOrders.length
        : data.sellerItems.length + sellerOlderItems.length;
      const response = await fetchWithWebsiteSession(`/api/commerce?history=${type}&offset=${currentLength}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? `Could not load ${type} order history.`);
      if (type === "buyer") {
        setBuyerOlderOrders((current) => [...current, ...result.buyerOrders as BuyerOrder[]]);
        setBuyerHistoryHasMore(Boolean(result.hasMore));
      } else {
        setSellerOlderItems((current) => [...current, ...result.sellerItems as OrderItem[]]);
        setSellerHistoryHasMore(Boolean(result.hasMore));
      }
    } catch (error) {
      onNotice(error instanceof Error ? error.message : `Could not load ${type} order history.`);
    } finally {
      setHistoryLoading("");
    }
  };

  const performPrivateOffer = async (key: string, values: Record<string, unknown>) => {
    setBusy(key);
    let actionSucceeded = false;
    try {
      const response = await fetchWithWebsiteSession("/api/marketplace-offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The private offer action could not be completed.");
      actionSucceeded = true;
      if (values.action === "checkout_offer") {
        const orderId = result.order?.id;
        if (typeof orderId !== "string" || !orderId) {
          throw new Error("Your private order was created, but its details could not be opened. Refresh your Cart or Buying orders.");
        }
        setSelectedPrivateThreadId(null);
        setBuyerOrderSearch("");
        setBuyerStatusFilter("all");
        setBuyerActivePage(1);
        setAutoOpenBuyerOrderId(orderId);
        setBuyerOrderToScrollId(orderId);
        setActiveTab("cart");
      }
      await refresh();
      if (values.action === "checkout_offer") {
        const orderNumber = result.order.control_number ?? "Private order";
        const paymentReady = result.order.payment_status === "awaiting_payment";
        if (paymentReady && result.order.payment_deadline) {
          const paymentDeadline = new Date(result.order.payment_deadline).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" });
          onNotice(`Private order ${orderNumber} is open in Cart. Submit payment by ${paymentDeadline} Tanzania time.`);
        } else if (paymentReady) {
          onNotice(`Private order ${orderNumber} is open in Cart. Complete payment using the form shown.`);
        } else {
          onNotice(`Private order ${orderNumber} is open in Cart, but payment is not available yet. Refresh your Cart or contact support.`);
        }
      } else if (values.action === "decide_offer") {
        if (values.agree) {
          const checkoutDeadline = result.checkout_deadline
            ? new Date(result.checkout_deadline).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })
            : "the deadline shown in your private offer";
          onNotice(`Offer accepted. Complete checkout by ${checkoutDeadline} Tanzania time. The product is reserved for you during this 30-minute window.`);
        } else {
          onNotice("Offer declined. The seller may send a revised offer if attempts remain.");
        }
      } else if (values.action === "cancel_offer_acceptance") {
        onNotice("Checkout cancelled. Your buyer request is available for new offers again.");
      } else if (values.action === "confirm_offer") {
        onNotice("Product details confirmed and sent to the buyer for checkout.");
      } else if (values.action === "close_offer_thread") {
        onNotice("Private offer closed. No more offers or revised attempts can be sent.");
      } else if (values.action === "delete_closed_offer_thread") {
        onNotice("The closed private offer was deleted from your view.");
      } else if (values.action === "clear_closed_offer_threads") {
        onNotice("All closed private offers were cleared from your view.");
      } else {
        onNotice(result.emailSent
          ? "Private offer sent, and the buyer was notified by email."
          : "Private offer sent. The buyer’s email notification is queued for delivery or automatic retry.");
      }
      return true;
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "The private offer action could not be completed.");
      return actionSucceeded;
    } finally {
      setBusy("");
    }
  };

  const checkout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (Object.keys(cartQuantityDrafts).length > 0 || busy !== "") {
      onNotice("Finish updating cart quantities before submitting the order.");
      return;
    }
    const result = await perform("checkout", "checkout", {
      buyerName, buyerPhone, country, region, district, address,
    });
    if (result?.order?.id && result.order.control_number) {
      const deadline = result.order.payment_deadline
        ? new Date(result.order.payment_deadline).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })
        : "the deadline shown in My orders";
      const location = result.order.payment_status === "awaiting_payment" ? "Cart" : "Buying";
      onNotice(`Order ${result.order.control_number} is open in ${location}. Submit payment by ${deadline} Tanzania time. Stock is reserved when you submit payment proof for verification.`);
    }
  };

  const submitPaymentProof = async (event: FormEvent<HTMLFormElement>, orderId: string) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(`payment-${orderId}`);
    try {
      const response = await fetchWithWebsiteSession("/api/commerce/payment-proof", {
        method: "POST",
        body: new FormData(formElement),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not submit payment proof.");
      formElement.reset();
      setPaymentReferences((current) => ({ ...current, [orderId]: "" }));
      setPaymentNotes((current) => ({ ...current, [orderId]: "" }));
      setPaymentProofFiles((current) => ({ ...current, [orderId]: "" }));
      setBuyerStatusFilter("all");
      setBuyerActivePage(1);
      setAutoOpenBuyerOrderId(orderId);
      setBuyerOrderToScrollId(orderId);
      setActiveTab("buying");
      await refresh();
      onNotice(result.stockConflict
        ? "Your payment proof was received, but the stock changed before it could be reserved. An administrator will review it. Do not send another payment."
        : "Payment reference and proof submitted for admin verification.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not submit payment proof.");
    } finally {
      setBusy("");
    }
  };

  if (loading) return <p className="dialog-copy">Loading your cart and orders…</p>;
  if (!data) return <p className="dialog-copy">Your order details are unavailable. Close this panel and try again.</p>;
  const getCartQuantityBounds = (item: CartItem) => {
    const availableWeight = Math.max(0, Number(item.listing?.available_weight ?? 0));
    const minimumQuantity = item.listing && availableWeight > 0
      ? Math.min(
        convertWeight(
          Number(item.listing.minimum_purchase_weight),
          isWeightUnit(item.listing.minimum_purchase_unit) ? item.listing.minimum_purchase_unit : item.listing.unit,
          item.listing.unit,
        ),
        availableWeight,
      )
      : Number(item.listing?.minimum_purchase_weight ?? 1);
    return { availableWeight, minimumQuantity };
  };
  const parseCartQuantity = (item: CartItem, value: string) => {
    const { availableWeight, minimumQuantity } = getCartQuantityBounds(item);
    const quantity = Number(value);
    return value.trim() && Number.isFinite(quantity) && quantity >= minimumQuantity && quantity <= availableWeight
      ? quantity
      : null;
  };
  const getCartQuantity = (item: CartItem) => {
    const draft = cartQuantityDrafts[item.id];
    return draft === undefined ? item.quantity : parseCartQuantity(item, draft) ?? item.quantity;
  };
  const total = data.cartItems.reduce((sum, item) => sum + getCartQuantity(item) * Number(item.listing?.price ?? 0), 0);
  const cartCurrency = data.cartItems[0]?.listing?.currency ?? "TZS";
  const allBuyerOrders = [...data.buyerOrders, ...buyerOlderOrders];
  const allSellerItems = [...data.sellerItems, ...sellerOlderItems];
  const activeBuyerOrders = allBuyerOrders.filter((order) => !isBuyerOrderHistory(order));
  const cartAwaitingPaymentOrders = activeBuyerOrders.filter((order) => order.payment_status === "awaiting_payment");
  const buyingActiveBuyerOrders = activeBuyerOrders.filter((order) => order.payment_status !== "awaiting_payment");
  const buyerBuyingOrderCount = data.buyerOpenOrdersCount;
  const cartProductCount = data.cartItems.length + data.buyerAwaitingPaymentItemCount;
  const buyerOrderHistory = allBuyerOrders.filter(isBuyerOrderHistory);
  const activeSellerOrderIds = new Set(allSellerItems
    .filter((item) => !completedOrderItemStatuses.has(item.status))
    .map((item) => item.order?.id ?? item.id));
  const activeSellerItems = allSellerItems.filter((item) =>
    activeSellerOrderIds.has(item.order?.id ?? item.id)
  );
  const sellerItemHistory = allSellerItems.filter((item) =>
    !activeSellerOrderIds.has(item.order?.id ?? item.id)
  );
  const buyerSearchTerm = buyerOrderSearch.trim().toLocaleLowerCase();
  const sellerSearchTerm = sellerOrderSearch.trim().toLocaleLowerCase();
  const matchesBuyerSearch = (order: BuyerOrder) => !buyerSearchTerm ||
    `${order.control_number} ${order.payment_status} ${order.items.map((item) => `${item.produce_name} ${item.status}`).join(" ")}`.toLocaleLowerCase().includes(buyerSearchTerm);
  const matchesBuyerStatus = (order: BuyerOrder) => buyerStatusFilter === "all" ||
    order.payment_status === buyerStatusFilter || order.items.some((item) => item.status === buyerStatusFilter);
  const matchesSellerSearch = (item: OrderItem) => !sellerSearchTerm ||
    `${item.order?.control_number ?? ""} ${item.produce_name} ${item.status}`.toLocaleLowerCase().includes(sellerSearchTerm);
  const matchesSellerStatus = (item: OrderItem) => sellerStatusFilter === "all"
    || (sellerStatusFilter === "awaiting_payment"
      ? ["awaiting_payment", "payment_submitted"].includes(item.status)
      : item.status === sellerStatusFilter);
  const groupSellerItemsByOrder = (items: OrderItem[]) => {
    const groups = new Map<string, OrderItem[]>();
    for (const item of items) {
      const key = item.order?.id ?? item.id;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return [...groups.values()];
  };
  const filteredActiveBuyerOrders = buyingActiveBuyerOrders.filter((order) => matchesBuyerSearch(order) && matchesBuyerStatus(order));
  const filteredBuyerHistory = buyerOrderHistory.filter((order) => matchesBuyerSearch(order) && matchesBuyerStatus(order));
  const filteredActiveSellerOrderGroups = groupSellerItemsByOrder(activeSellerItems)
    .map((group) => group.filter((item) => matchesSellerSearch(item) && matchesSellerStatus(item)))
    .filter((group) => group.length > 0);
  const filteredSellerHistoryOrderGroups = groupSellerItemsByOrder(sellerItemHistory)
    .map((group) => group.filter((item) => matchesSellerSearch(item) && matchesSellerStatus(item)))
    .filter((group) => group.length > 0);
  const pendingShipmentGroupsByOrder = new Map<string, OrderItem[]>();
  for (const item of allSellerItems) {
    if (item.status !== "paid" || item.shipping_carrier?.trim() || item.tracking_number?.trim() || !item.order?.id) continue;
    const group = pendingShipmentGroupsByOrder.get(item.order.id) ?? [];
    group.push(item);
    pendingShipmentGroupsByOrder.set(item.order.id, group);
  }
  const orderPageSize = 10;
  const isCartListingMarketListed = (item: CartItem) => {
    const listing = item.listing;
    const updatedAt = Date.parse(item.updated_at);
    if (item.stale || !Number.isFinite(updatedAt) || freshnessNow - updatedAt >= 24 * 60 * 60 * 1000) return false;
    if (!listing || !listing.is_active || listing.status !== "approved" || listing.marketplace_state !== "available") return false;
    const minimumQuantity = Math.min(
      convertWeight(
        listing.minimum_purchase_weight,
        isWeightUnit(listing.minimum_purchase_unit) ? listing.minimum_purchase_unit : listing.unit,
        listing.unit,
      ),
      listing.available_weight,
    );
    return listing.available_weight > 0 && item.quantity <= listing.available_weight &&
      (item.quantity >= minimumQuantity || item.quantity === listing.available_weight);
  };
  const filteredCartItems = data.cartItems.filter((item) => {
    const matchesSearch = !cartSearch.trim() || `${item.listing?.produce_name ?? ""} ${item.listing?.color ?? ""} ${item.listing?.comment ?? ""}`.toLocaleLowerCase().includes(cartSearch.trim().toLocaleLowerCase());
    const matchesStatus = cartStatusFilter === "all" || (cartStatusFilter === "listed" ? isCartListingMarketListed(item) : !isCartListingMarketListed(item));
    return matchesSearch && matchesStatus;
  });
  const unavailableCartItemsCount = data.cartItems.filter((item) => !isCartListingMarketListed(item)).length;
  const staleCartItemsCount = data.cartItems.filter((item) => {
    const updatedAt = Date.parse(item.updated_at);
    return item.stale || !Number.isFinite(updatedAt) || freshnessNow - updatedAt >= 24 * 60 * 60 * 1000;
  }).length;
  const changeCartQuantity = async (item: CartItem, nextQuantity: number, refreshItem = false) => {
    if (!item.listing || busy !== "" || quantityUpdatesInFlight.current.has(item.id)) return;
    const { availableWeight, minimumQuantity } = getCartQuantityBounds(item);
    if (!Number.isFinite(nextQuantity) || nextQuantity < minimumQuantity || nextQuantity > availableWeight) return;
    quantityUpdatesInFlight.current.add(item.id);
    setCartQuantityDrafts((current) => {
      if (!(item.id in current)) return current;
      const next = { ...current };
      delete next[item.id];
      return next;
    });
    setData((current) => current ? {
      ...current,
      cartItems: current.cartItems.map((cartItem) => cartItem.id === item.id
        ? { ...cartItem, quantity: nextQuantity }
        : cartItem),
    } : current);
    try {
      const result = await perform(`quantity-${item.id}`, "set_cart_quantity", {
        cartItemId: item.id,
        quantity: nextQuantity,
        refresh: refreshItem,
      });
      if (!result) {
        setData((current) => current ? {
          ...current,
          cartItems: current.cartItems.map((cartItem) => cartItem.id === item.id && cartItem.quantity === nextQuantity
            ? { ...cartItem, quantity: item.quantity }
            : cartItem),
        } : current);
      }
    } finally {
      quantityUpdatesInFlight.current.delete(item.id);
    }
  };
  const filteredPrivateThreads = data.privateOffers.threads.filter((thread) => {
    const latestOffer = thread.offers[thread.offers.length - 1];
    const matchesSearch = !privateOfferSearch.trim() ||
      `${thread.seller_username} ${thread.request_id} ${thread.state} ${thread.request?.produce_name ?? ""} ${latestOffer?.produce_name ?? ""}`.toLocaleLowerCase().includes(privateOfferSearch.trim().toLocaleLowerCase());
    const matchesStatus = privateOfferStatusFilter === "all" ||
      (privateOfferStatusFilter === "closed" ? thread.state === "closed" : thread.state !== "closed");
    return matchesSearch && matchesStatus;
  });
  const visibleBuyerPrivateThreads = filteredPrivateThreads.filter((thread) => thread.side === "buyer");
  const visibleSellerPrivateThreads = filteredPrivateThreads.filter((thread) => thread.side === "seller");
  const selectedPrivateThread = data.privateOffers.threads.find((thread) => thread.id === selectedPrivateThreadId) ?? null;
  const selectedCheckoutOffer = selectedPrivateThread?.offers[selectedPrivateThread.offers.length - 1] ?? null;
  const checkoutOfferKey = selectedCheckoutOffer ? `checkout-offer-${selectedCheckoutOffer.id}` : "";
  const cancelAcceptanceKey = selectedCheckoutOffer ? `cancel-acceptance-${selectedCheckoutOffer.id}` : "";
  const checkoutBusy = checkoutOfferKey !== "" && busy === checkoutOfferKey;
  const cancelAcceptanceBusy = cancelAcceptanceKey !== "" && busy === cancelAcceptanceKey;
  const acceptOfferKey = acceptOffer ? `offer-${acceptOffer.id}` : "";
  const acceptOfferBusy = acceptOfferKey !== "" && busy === acceptOfferKey;
  const buyerActivePageCount = Math.max(1, Math.ceil(filteredActiveBuyerOrders.length / orderPageSize));
  const buyerHistoryPageCount = Math.max(1, Math.ceil(filteredBuyerHistory.length / orderPageSize));
  const sellerActivePageCount = Math.max(1, Math.ceil(filteredActiveSellerOrderGroups.length / orderPageSize));
  const sellerHistoryPageCount = Math.max(1, Math.ceil(filteredSellerHistoryOrderGroups.length / orderPageSize));
  const currentBuyerActivePage = Math.min(buyerActivePage, buyerActivePageCount);
  const currentBuyerHistoryPage = Math.min(buyerHistoryPage, buyerHistoryPageCount);
  const currentSellerActivePage = Math.min(sellerActivePage, sellerActivePageCount);
  const currentSellerHistoryPage = Math.min(sellerHistoryPage, sellerHistoryPageCount);
  const visibleActiveBuyerOrders = filteredActiveBuyerOrders.slice((currentBuyerActivePage - 1) * orderPageSize, currentBuyerActivePage * orderPageSize);
  const visibleBuyerHistory = filteredBuyerHistory.slice((currentBuyerHistoryPage - 1) * orderPageSize, currentBuyerHistoryPage * orderPageSize);
  const visibleActiveSellerOrderGroups = filteredActiveSellerOrderGroups.slice((currentSellerActivePage - 1) * orderPageSize, currentSellerActivePage * orderPageSize);
  const visibleSellerHistoryOrderGroups = filteredSellerHistoryOrderGroups.slice((currentSellerHistoryPage - 1) * orderPageSize, currentSellerHistoryPage * orderPageSize);
  const completedSellerPayoutGroups = new Map<string, OrderItem[]>();
  for (const item of allSellerItems) {
    if (item.status !== "payout_paid" || !item.payout_group_key) continue;
    const group = completedSellerPayoutGroups.get(item.payout_group_key) ?? [];
    group.push(item);
    completedSellerPayoutGroups.set(item.payout_group_key, group);
  }
  const visibleCompletedSellerPayoutGroups = [...completedSellerPayoutGroups.entries()].filter(([, group]) =>
    (sellerStatusFilter === "all" || sellerStatusFilter === "payout_paid") &&
    group.some(matchesSellerSearch)
  );
  const renderOrderPagination = (totalItems: number, page: number, pageCount: number, label: string, onPageChange: (page: number) => void) => totalItems > orderPageSize
    ? <div className="commerce-pagination"><span>Showing {(page - 1) * orderPageSize + 1}–{Math.min(page * orderPageSize, totalItems)} of {totalItems} {label}</span><div><button className="button button-outline" type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>Previous</button><span>Page {page} of {pageCount}</span><button className="button button-outline" type="button" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>Next</button></div></div>
    : totalItems > 0 ? <p className="commerce-results-count">Showing {totalItems} {label}</p> : null;
  const renderPendingCartItem = (item: OrderItem) => {
    const listing = item.cart_listing_snapshot;
    const quantity = Number(item.weight);
    const photos = listing
      ? [listing.signed_image_url, ...listing.signed_image_gallery_urls].filter((url): url is string => Boolean(url))
      : [];
    return <article className="commerce-cart-pending-item" key={item.id}>
      <div className="commerce-cart-pending-item-information">
        <h4>{item.produce_name}</h4>
        <dl className="commerce-cart-product-rows">
          {listing?.color && <div><dt>Variety:</dt><dd>{listing.color}</dd></div>}
          {listing?.comment && <div className="commerce-cart-product-row-grade"><dt>Grade:</dt><dd>{listing.comment}</dd></div>}
          <div className="commerce-cart-product-row-price"><dt>Price/unit:</dt><dd>{amount(Number(item.total_price) / quantity, item.currency)} / {formatWeightUnit(item.unit)}</dd></div>
          <div><dt>Weight:</dt><dd>{quantity} {formatWeightUnit(item.unit)}</dd></div>
          <div><dt>Price:</dt><dd>{amount(item.total_price, item.currency)}</dd></div>
        </dl>
        {!listing && <p className="commerce-note">Listing details are no longer available.</p>}
        {photos.length > 0 && <button className="commerce-cart-view-photos" type="button" onClick={() => setCartPhotoGallery({ images: photos, produce: item.produce_name, index: 0 })}>View photos</button>}
      </div>
    </article>;
  };
  const renderBuyerOrder = (order: BuyerOrder, history = false, paymentFormAfterItems = false) => {
    const summaryStatusLabel = history ? buyerOrderHistoryLabel(order) : buyerOrderStatusLabel(order);
    const showOrderTotalLabel = !history && !paymentFormAfterItems && summaryStatusLabel === buyerShippedStatusLabel;
    const orderItems = order.items ?? [];
    const shipmentGroups = new Map<string, OrderItem[]>();
    for (const item of orderItems) {
      if (!item.shipping_carrier?.trim() || !item.tracking_number?.trim()) continue;
      const shipmentGroupKey = item.shipment_group_key ?? item.id;
      const group = shipmentGroups.get(shipmentGroupKey) ?? [];
      group.push(item);
      shipmentGroups.set(shipmentGroupKey, group);
    }
    const shipmentItemIds = new Set<string>();
    if (!history) {
      for (const group of shipmentGroups.values()) {
        for (const item of group) shipmentItemIds.add(item.id);
      }
    }
    const shipmentProgress = getMarketplaceShipmentProgress(orderItems);
    const pendingShipmentItems = history ? [] : shipmentProgress.pendingItems;
    const showShipmentProgress = !history && !paymentFormAfterItems &&
      shipmentProgress.shippedItems.length > 0 && pendingShipmentItems.length > 0;
    const pendingShipmentItemIds = new Set(pendingShipmentItems.map((item) => item.id));
    const remainingItems = orderItems.filter((item) =>
      !shipmentItemIds.has(item.id) &&
      (!showShipmentProgress || !pendingShipmentItemIds.has(item.id)),
    );
    const renderUnshippedItem = (item: OrderItem) => <div className="commerce-order-item" key={item.id}>
      <div>
        <strong>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}</strong>
        <small>{orderItemStatusLabel(item)} · Total {amount(item.total_price, item.currency)}</small>
        {item.status === "payout_due" && (item.buyer_received_at
          ? <small className="commerce-payout-note">You confirmed receipt. Mazaomarket is arranging the seller’s payment. No further action is needed.</small>
          : <small className="commerce-warning">Seller payout is pending. If you have a delivery issue, report it before the payout is completed.</small>)}
      </div>
    </div>;

    const paymentForm = order.payment_status === "awaiting_payment" && <form className="commerce-payment-form"
      ref={order.id === buyerOrderToScrollId ? autoOpenBuyerPaymentFormRef : undefined}
      onSubmit={(event) => void submitPaymentProof(event, order.id)}>
      {data.paymentMethods.length
        ? <div className="commerce-payment-methods">
          <strong>Choose a payment method</strong>
          <div className="commerce-payment-method-list">
            {data.paymentMethods.map((method, index) => <details className="commerce-payment-method" key={`${method.method}-${index}`}>
              <summary>{method.method}</summary>
              {method.holderName && <span>Account holder name: <strong>{method.holderName}</strong></span>}
              <span className="commerce-payment-account-number">Account number / payment number: <strong>{method.accountNumber}</strong></span>
            </details>)}
          </div>
          {!paymentFormAfterItems && data.paymentInstructions && <div className="commerce-payment-general-instructions">
            <strong>General instructions</strong><p>{data.paymentInstructions}</p>
          </div>}
        </div>
        : <p>Payment methods are not configured. Contact Mazaomarket support before sending money.</p>}
      <label className="field-label">Payment transaction reference<input className="text-input" name="reference" required minLength={3} maxLength={120} value={paymentReferences[order.id] ?? ""} onChange={(event) => setPaymentReferences((current) => ({ ...current, [order.id]: event.target.value }))} /></label>
      <label className="field-label">Optional note<input className="text-input" name="note" maxLength={500} value={paymentNotes[order.id] ?? ""} onChange={(event) => setPaymentNotes((current) => ({ ...current, [order.id]: event.target.value }))} /></label>
      <div className="field-label commerce-payment-receipt">
        <span id={`payment-receipt-label-${order.id}`}>Payment receipt (PDF, JPEG, PNG · max 10 MB)</span>
        <div className="commerce-payment-receipt-picker">
          <input id={`payment-proof-${order.id}`} className="commerce-payment-proof-input" aria-labelledby={`payment-receipt-label-${order.id}`} name="proof" type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" required onChange={(event) => {
            const fileName = event.currentTarget.files?.[0]?.name ?? "";
            setPaymentProofFiles((current) => ({ ...current, [order.id]: fileName }));
          }} />
          <label className="commerce-payment-attach" htmlFor={`payment-proof-${order.id}`} aria-label="Attach payment receipt" title="Attach payment receipt"><Paperclip size={17} aria-hidden="true" /></label>
          <small>{paymentProofFiles[order.id] || "Attach a receipt"}</small>
        </div>
      </div>
      <input type="hidden" name="orderId" value={order.id} />
      <button className="button button-dark" type="submit" disabled={busy === `payment-${order.id}` || !data.paymentMethods.length}>{busy === `payment-${order.id}` ? "Submitting…" : !data.paymentMethods.length ? "Payment details unavailable" : "Submit payment proof for verification"}</button>
    </form>;

    return <details className={`commerce-order${paymentFormAfterItems ? " commerce-cart-pending-order" : ""}${!history && !paymentFormAfterItems ? " commerce-buyer-active-order" : ""}`} key={order.id}
      open={order.id === autoOpenBuyerOrderId ? true : undefined}
      onToggle={(event) => {
        if (order.id === autoOpenBuyerOrderId && !event.currentTarget.open) setAutoOpenBuyerOrderId(null);
      }}
      ref={order.id === buyerOrderToScrollId ? autoOpenBuyerOrderRef : undefined}>
    <summary className="commerce-order-summary">
      <span><strong><span className="commerce-order-number">Order {order.control_number}</span></strong></span>
      <span className="commerce-order-summary-status">{summaryStatusLabel}</span>
      <strong className={`commerce-order-summary-total${showOrderTotalLabel ? " commerce-order-summary-total-labeled" : ""}`}>
        {paymentFormAfterItems
          ? <>Pay: {amount(order.total_amount, order.currency)}</>
          : showOrderTotalLabel
            ? <><span className="commerce-order-summary-total-label">Order total</span><span>{amount(order.total_amount, order.currency)}</span></>
            : amount(order.total_amount, order.currency)}
      </strong>
      {paymentFormAfterItems
        ? <span className="commerce-cart-item-disclosure" aria-hidden="true" />
        : history
          ? <span className="commerce-disclosure-chevron" aria-hidden="true">⌄</span>
          : <span className="commerce-disclosure-plus" aria-hidden="true">+</span>}
    </summary>
    <div className="commerce-order-details">
    {order.payment_deadline && order.payment_status === "awaiting_payment" &&
      <p><strong>Pay by {new Date(order.payment_deadline).toLocaleString()}</strong></p>}
    {order.payment_rejection_reason && <p className="commerce-warning">Payment was rejected: {order.payment_rejection_reason}. The reserved stock has been restored; add the product to your cart again if you want to retry.</p>}
    {order.payment_stock_conflict && <p className="commerce-warning">
      {order.payment_stock_conflict_resolution === "refund_due"
        ? `The payment was confirmed, but the product was no longer available. A refund is due. ${order.payment_stock_conflict_note ?? ""}`
        : order.payment_stock_conflict_resolution === "payment_not_received"
          ? `The administrator confirmed no payment was received and closed this order. ${order.payment_stock_conflict_note ?? ""}`
          : "The product was no longer available when your proof was submitted. An administrator is checking the payment and will contact you. Do not pay again."}
    </p>}
    {history && <button className="button button-outline commerce-history-entry-delete" type="button" disabled={busy !== ""} onClick={() => {
      if (window.confirm(`Remove order ${order.control_number} from your buying history? It will remain in Mazaomarket records.`)) {
        void perform(`hide-buyer-history-${order.id}`, "hide_order_history", { side: "buyer", entryId: order.id });
      }
    }}>{busy === `hide-buyer-history-${order.id}` ? "Removing…" : "Delete from history"}</button>}
    {!paymentFormAfterItems && paymentForm}
    {paymentFormAfterItems ? <>
      <div className="commerce-cart-pending-items" aria-label="Items in this order">
        {(order.items ?? []).map(renderPendingCartItem)}
      </div>
      <section className="commerce-cart-delivery-summary" aria-label={`Delivery details for order ${order.control_number}`}>
        <h4>Delivery details</h4>
        <dl>
          <div><dt>Name:</dt><dd>{order.buyer_name}</dd></div>
          <div><dt>Phone number:</dt><dd>{order.buyer_phone}</dd></div>
          <div><dt>Country:</dt><dd>{order.delivery_country}</dd></div>
          <div><dt>Region:</dt><dd>{order.delivery_region}</dd></div>
          <div><dt>District:</dt><dd>{order.delivery_district}</dd></div>
          <div><dt>Street / delivery address:</dt><dd>{order.delivery_address}</dd></div>
        </dl>
      </section>
      {paymentForm}
    </> : <>
      {remainingItems.length > 0 && <div className="commerce-order-items">
        {remainingItems.map(renderUnshippedItem)}
      </div>}
      {showShipmentProgress && <div className="commerce-order-items">
        <small className="commerce-shipment-progress-heading"><strong>{`Pending shipments · ${pendingShipmentItems.length} of ${shipmentProgress.totalItems} ordered`}</strong></small>
        {pendingShipmentItems.map(renderUnshippedItem)}
      </div>}
    </>}
    {showShipmentProgress && <small className="commerce-shipment-progress-heading"><strong>{`Shipped items · ${shipmentProgress.shippedItems.length} of ${shipmentProgress.totalItems} ordered`}</strong></small>}
    {[...shipmentGroups.entries()].map(([shipmentGroupKey, items]) => {
      const receiptItem = items.find((item) =>
        ["shipped", "delivered"].includes(item.status) && !item.buyer_received_at,
      );
      const disputeCandidates = items.filter((item) =>
        ["shipped", "delivered", "payout_due"].includes(item.status) && !item.buyer_received_at,
      );
      const selectedDisputeItem = disputeCandidates.find((item) => item.id === disputeItems[shipmentGroupKey]);
      const disputeFormOpen = Boolean(openDisputeForms[shipmentGroupKey]);
      return <div className={`commerce-delivery-details${history ? "" : " commerce-buyer-shipment-details"}`} key={shipmentGroupKey}>
        {history
          ? <>
            <strong>Shipment · {items.length} {items.length === 1 ? "item" : "items"}</strong>
            <span>Carrier: <strong>{items[0].shipping_carrier}</strong> · Tracking number: <strong>{items[0].tracking_number}</strong></span>
            <ul>{items.map((item) => <li key={item.id}>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)} — {item.status === "shipped" && item.buyer_received_at ? <span>You confirmed receipt.</span> : orderItemStatusLabel(item)}</li>)}</ul>
          </>
          : <>
            <strong>Shipment details</strong>
            <div className="commerce-buyer-shipment-products">
              <strong>Shipped products: {items.length}</strong>
              <ul>{items.map((item) => <li key={item.id}><strong>{item.produce_name}</strong> · <strong>{item.weight} {formatWeightUnit(item.unit)}</strong></li>)}</ul>
            </div>
            <div className="commerce-buyer-shipment-carrier">
              <strong>Carrier details</strong>
              {!items.some((item) => item.buyer_received_at) && <small className="commerce-buyer-shipment-guidance">Use these details to track your shipment with the carrier.</small>}
              <span><strong>Carrier:</strong> <strong>{items[0].shipping_carrier}</strong></span>
              <span><strong>Tracking number:</strong> <strong>{items[0].tracking_number}</strong></span>
            </div>
          </>}
        {!history && items.some((item) => item.status === "payout_due") && <small className="commerce-payout-note">
          {disputeCandidates.length > 0
            ? "Seller payout is pending. No action is needed from you unless you need to report a delivery issue before payout is completed."
            : "Seller payout is pending. No action is needed from you."}
        </small>}
        {(receiptItem || disputeCandidates.length > 0) && <div className="commerce-item-actions">
          <small className="commerce-buyer-shipment-guidance">After delivery, check the shipment. If everything is correct, select “I received this shipment.” If anything is missing or incorrect, select “Report delivery issue” instead.</small>
          <div className="commerce-delivery-action-buttons">
            {receiptItem && <button className="button button-dark" type="button" disabled={busy === `receipt-${receiptItem.id}`} onClick={() => setReceiptConfirmationItemId(receiptItem.id)}>{busy === `receipt-${receiptItem.id}` ? <span>Confirming receipt…</span> : <span>I received this shipment</span>}</button>}
            {disputeCandidates.length > 0 && <button className="button button-outline" type="button" aria-expanded={disputeFormOpen} onClick={() => setOpenDisputeForms((current) => ({ ...current, [shipmentGroupKey]: !current[shipmentGroupKey] }))}>{disputeFormOpen ? "Close dispute form" : "Report delivery issue"}</button>}
          </div>
        </div>}
        {disputeFormOpen && disputeCandidates.length > 0 && <div className="commerce-item-actions commerce-dispute-form">
          <label className="field-label">Item to report
            <select className="text-input" value={selectedDisputeItem?.id ?? ""} onChange={(event) => setDisputeItems((current) => ({ ...current, [shipmentGroupKey]: event.target.value }))}>
              <option value="" disabled>Select an item</option>
              {disputeCandidates.map((item) => <option value={item.id} key={item.id}>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}</option>)}
            </select>
          </label>
          <label className="field-label">Report a delivery issue<textarea className="review-message commerce-delivery-issue-textarea" minLength={10} maxLength={500} value={disputeReasons[shipmentGroupKey] ?? ""} onChange={(event) => setDisputeReasons((current) => ({ ...current, [shipmentGroupKey]: event.target.value }))} /></label>
          <button className="button button-dark" type="button" disabled={!selectedDisputeItem || (disputeReasons[shipmentGroupKey] ?? "").trim().length < 10 || busy === `dispute-${selectedDisputeItem.id}`} onClick={() => {
            if (selectedDisputeItem) void perform(`dispute-${selectedDisputeItem.id}`, "dispute_delivery", { itemId: selectedDisputeItem.id, reason: disputeReasons[shipmentGroupKey] });
          }}>Submit dispute form</button>
          <small>Submit a separate dispute for each affected item.</small>
        </div>}
      </div>;
    })}
    </div>
  </details>;
  };
  const renderSellerItem = (
    item: OrderItem,
    history = false,
    grouped = false,
    groupedStatus?: string,
    showGroupedAmount = false,
  ) => {
    const deliveryShownInShipmentGroup = !history && (
      (
        item.status === "paid" &&
        !item.shipping_carrier?.trim() &&
        !item.tracking_number?.trim() &&
        Boolean(item.order?.id)
      ) ||
      (
        grouped &&
        item.status === "shipped" &&
        Boolean(item.shipping_carrier?.trim()) &&
        Boolean(item.tracking_number?.trim()) &&
        Boolean(item.order?.id)
      ) ||
      (
        grouped &&
        groupedStatus === "Your payout is due" &&
        item.status === "payout_due" &&
        Boolean(item.order?.id)
      )
    );
    const flattenedGroupItem = grouped && !history;
    const showItemStatus = !grouped || history || groupedStatus === "Multiple item statuses";
    const showItemAmount = !grouped || history || showGroupedAmount;
    const itemStatus = history && !["expired", "cancelled", "unavailable", "refunded", "payout_paid"].includes(item.status)
      ? "completed"
      : sellerOrderItemStatusLabel(item);

    const itemDetails = <div className={`commerce-order-details${history ? " commerce-order-details-history" : ""}${flattenedGroupItem ? " commerce-seller-order-item-flat-details" : ""}`}>
      {history && <button className="button button-outline commerce-history-entry-delete" type="button" disabled={busy !== ""} onClick={() => {
        if (window.confirm(`Remove this item from your selling history? It will remain in Mazaomarket records.`)) {
          void perform(`hide-seller-history-${item.id}`, "hide_order_history", { side: "seller", entryId: item.id });
        }
      }}>{busy === `hide-seller-history-${item.id}` ? "Removing…" : "Delete from history"}</button>}
      {item.status === "awaiting_seller" && <div className="commerce-item-actions commerce-seller-availability-actions">
        <div className="commerce-seller-availability-buttons">
          <button className="button button-dark" type="button" disabled={busy === `available-${item.id}` || busy === `unavailable-${item.id}`} onClick={() => void perform(`available-${item.id}`, "seller_availability", { itemId: item.id, available: true })}>{busy === `available-${item.id}` ? "Confirming availability…" : "Available"}</button>
          <button className="button button-outline" type="button" disabled={busy === `available-${item.id}` || busy === `unavailable-${item.id}`} onClick={() => void perform(`unavailable-${item.id}`, "seller_availability", { itemId: item.id, available: false })}>{busy === `unavailable-${item.id}` ? "Updating availability…" : "Unavailable"}</button>
        </div>
        <small>Respond by {new Date(item.seller_response_deadline).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} Tanzania time.</small>
      </div>}
      <div className={`commerce-order-item${history ? " commerce-order-item-history" : ""}`}>
        <div>
          <strong>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}</strong>
          {showItemStatus && <small>{!grouped && <><span className="commerce-order-number">Order {item.order?.control_number}</span> · </>}<span className={item.status === "paid" && !history ? "commerce-shipment-needed-label" : undefined}>{itemStatus}</span></small>}
          {showItemAmount && <small>{item.status === "payout_due" ? "Payout" : "You receive"} {amount(item.seller_amount, item.currency)}</small>}
          {item.payout_reference && !item.payout_group_key && <small>Seller payout reference: {item.payout_reference}</small>}
          {item.status === "payout_paid" && !item.payout_group_key && <PayoutMethodDetails className="commerce-delivery-details" item={item} heading="Payout method used" missingMessage="No payout method details were recorded for this payout." />}
          {item.payout_receipt_url && !item.payout_group_key && <small><a className="certificate-file-link" href={item.payout_receipt_url} target="_blank" rel="noreferrer">View payout receipt</a></small>}
        </div>
        {["unavailable", "refunded"].includes(item.status) && item.listing_id && <div className="commerce-item-actions">
          <p className="commerce-warning">This product is hidden from the public market. Confirm that it is in stock before relisting it.</p>
          <button className="button button-outline" type="button" disabled={busy === `relist-${item.id}`} onClick={() => void perform(`relist-${item.id}`, "relist_unavailable", { itemId: item.id })}>{busy === `relist-${item.id}` ? "Relisting…" : "Confirm stock and relist"}</button>
        </div>}
        {["paid", "shipped", "delivered", "disputed", "payout_due", "payout_paid", "refund_due", "refunded"].includes(item.status) && item.order?.buyer_name && !deliveryShownInShipmentGroup && <div className="commerce-delivery-details">
          <strong>Deliver to</strong>
          <span>{item.order.buyer_name} · {item.order.buyer_phone}</span>
          <span>{item.order.delivery_address}, {item.order.delivery_district}, {item.order.delivery_region}, {item.order.delivery_country}</span>
          {item.shipping_carrier && <span>Carrier: <strong>{item.shipping_carrier}</strong> · Tracking: <strong>{item.tracking_number}</strong></span>}
        </div>}
        {item.status === "disputed" && <p className="commerce-warning">Buyer dispute: {item.dispute_reason ?? "Awaiting admin review."}</p>}
      </div>
    </div>;

    if (flattenedGroupItem) {
      return <div className="commerce-seller-order-item commerce-seller-order-item-flat" key={item.id}>{itemDetails}</div>;
    }

    return <details className="commerce-seller-order-item" key={item.id}>
      <summary className="commerce-order-summary">
        <span><strong>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}</strong>{!grouped && <small><span className="commerce-order-number">Order {item.order?.control_number}</span></small>}</span>
        <span className="commerce-order-summary-status">{itemStatus}</span>
        <strong className="commerce-order-summary-total">{amount(item.seller_amount, item.currency)}</strong>
        <span className="commerce-disclosure-chevron" aria-hidden="true">⌄</span>
      </summary>
      {itemDetails}
    </details>;
  };
  const renderSellerOrderGroup = (items: OrderItem[], history = false) => {
    const firstItem = items[0];
    if (!firstItem) return null;
    const pendingShipmentGroup = !history && firstItem.order?.id
      ? pendingShipmentGroupsByOrder.get(firstItem.order.id)
      : undefined;
    const showShipmentForm = Boolean(
      pendingShipmentGroup?.length &&
      (sellerStatusFilter === "all" || sellerStatusFilter === "paid") &&
      pendingShipmentGroup.some(matchesSellerSearch),
    );
    const shipmentItem = showShipmentForm ? pendingShipmentGroup?.[0] : undefined;
    const shipment = shipmentItem ? shipping[shipmentItem.id] : undefined;
    const statusLabels = new Set(items.map((item) =>
      history && !["expired", "cancelled", "unavailable", "refunded", "payout_paid"].includes(item.status)
        ? "completed"
        : sellerOrderItemStatusLabel(item),
    ));
    const itemGroupStatus = statusLabels.size === 1 ? [...statusLabels][0] : "Multiple item statuses";
    const groupStatus = showShipmentForm ? "Ship this Order" : itemGroupStatus;
    const payoutDueOrder = !history && groupStatus === "Your payout is due";
    const sellerTotal = items.reduce((total, item) => total + Number(item.seller_amount), 0);
    const shippedItem = !history
      ? items.find((item) =>
        item.status === "shipped" &&
        item.shipping_carrier?.trim() &&
        item.tracking_number?.trim() &&
        item.order?.id,
      )
      : undefined;
    const payoutDueShipmentDetails = new Map<string, OrderItem>();
    if (payoutDueOrder) {
      for (const item of items) {
        if (!item.shipping_carrier?.trim() && !item.tracking_number?.trim()) continue;
        payoutDueShipmentDetails.set(JSON.stringify([item.shipping_carrier, item.tracking_number]), item);
      }
    }
    const renderedItems = items.map((item) => renderSellerItem(
      item,
      history || completedOrderItemStatuses.has(item.status),
      true,
      itemGroupStatus,
      items.length > 1,
    ));
    const groupKey = firstItem.order?.id ?? firstItem.id;
    return <details className={`commerce-order commerce-seller-order-group${history ? "" : " commerce-seller-order-group-active"}${showShipmentForm ? " commerce-seller-order-group-needs-shipment" : ""}${shippedItem ? " commerce-seller-order-group-shipped" : ""}${payoutDueOrder ? " commerce-seller-order-group-payout-due" : ""}`} key={`${history ? "history-" : ""}${groupKey}`}>
      <summary className="commerce-order-summary">
        <span><strong className="commerce-seller-order-number">Order {firstItem.order?.control_number}</strong><small className="commerce-seller-order-count">{items.length} {items.length === 1 ? "product" : "products"}</small></span>
        <span className={`commerce-order-summary-status${showShipmentForm ? " commerce-shipment-needed-label" : ""}`}>{groupStatus}</span>
        <strong className={`commerce-order-summary-total${payoutDueOrder ? " commerce-order-summary-total-labeled" : ""}`}>
          {payoutDueOrder
            ? <><span className="commerce-order-summary-total-label">Total Payout</span><span>{amount(sellerTotal, firstItem.currency)}</span></>
            : amount(sellerTotal, firstItem.currency)}
        </strong>
        {history
          ? <span className="commerce-disclosure-chevron" aria-hidden="true">⌄</span>
          : <span className="commerce-disclosure-plus" aria-hidden="true">+</span>}
      </summary>
      <div className="commerce-order-details commerce-seller-order-group-details">
        {renderedItems}
        {shippedItem?.order?.buyer_name && <div className="commerce-delivery-details">
          <strong>Deliver to</strong>
          <span>{shippedItem.order.buyer_name} · {shippedItem.order.buyer_phone}</span>
          <span>{shippedItem.order.delivery_address}, {shippedItem.order.delivery_district}, {shippedItem.order.delivery_region}, {shippedItem.order.delivery_country}</span>
          <span>Carrier: <strong>{shippedItem.shipping_carrier}</strong> · Tracking: <strong>{shippedItem.tracking_number}</strong></span>
        </div>}
        {payoutDueOrder && firstItem.order?.buyer_name && <div className="commerce-delivery-details">
          <strong>Delivered to</strong>
          <span>{firstItem.order.buyer_name} · {firstItem.order.buyer_phone}</span>
          <span>{firstItem.order.delivery_address}, {firstItem.order.delivery_district}, {firstItem.order.delivery_region}, {firstItem.order.delivery_country}</span>
          {[...payoutDueShipmentDetails.entries()].map(([shipmentKey, item]) =>
            <span key={shipmentKey}>Carrier: <strong>{item.shipping_carrier}</strong> · Tracking: <strong>{item.tracking_number}</strong></span>,
          )}
        </div>}
        {payoutDueOrder && <div className="commerce-seller-payout-completion-note">
          <strong>Order completed. Your payment will be sent to your primary payout account. Once payment is sent, the receipt will appear here.</strong>
        </div>}
        {showShipmentForm && shipmentItem && pendingShipmentGroup && <div className="commerce-seller-shipment-payout">
          Expected payout after delivery is confirmed: {amount(sellerTotal, shipmentItem.currency)}
        </div>}
        {showShipmentForm && shipmentItem && pendingShipmentGroup && <div className="commerce-item-actions commerce-seller-shipment-form">
          <strong>Shipment details</strong>
          <small className="commerce-seller-shipment-instruction">{`Send the ${pendingShipmentGroup.length} ${pendingShipmentGroup.length === 1 ? "product" : "products"} listed above to the delivery address below. After handing them to the carrier, enter the carrier name and tracking number, then submit.`}</small>
          {shipmentItem.order?.buyer_name && <div className="commerce-delivery-details">
            <strong>Delivery address</strong>
            <span>{shipmentItem.order.buyer_name} · {shipmentItem.order.buyer_phone}</span>
            <span>{shipmentItem.order.delivery_address}, {shipmentItem.order.delivery_district}, {shipmentItem.order.delivery_region}, {shipmentItem.order.delivery_country}</span>
          </div>}
          <label className="field-label">Carrier<input className="text-input" value={shipment?.carrier ?? ""} onChange={(event) => setShipping((current) => ({ ...current, [shipmentItem.id]: { carrier: event.target.value, tracking: current[shipmentItem.id]?.tracking ?? "" } }))} /></label>
          <label className="field-label">Tracking number<input className="text-input" value={shipment?.tracking ?? ""} onChange={(event) => setShipping((current) => ({ ...current, [shipmentItem.id]: { carrier: current[shipmentItem.id]?.carrier ?? "", tracking: event.target.value } }))} /></label>
          <button className="button button-dark" type="button" disabled={busy === `dispatch-${shipmentItem.id}` || !shipment?.carrier?.trim() || !shipment?.tracking?.trim()} onClick={() => void perform(`dispatch-${shipmentItem.id}`, "seller_dispatch", { itemId: shipmentItem.id, carrier: shipment?.carrier, trackingNumber: shipment?.tracking })}>{busy === `dispatch-${shipmentItem.id}` ? "Submitting…" : "Submit shipment details"}</button>
        </div>}
      </div>
    </details>;
  };

    const cartPhotoGalleryOverlay = cartPhotoGallery && typeof document !== "undefined"
      ? createPortal(
        <div className="gallery-viewer-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setCartPhotoGallery(null);
        }}>
          <section className="gallery-viewer" role="dialog" aria-modal="true" aria-label={`${cartPhotoGallery.produce} photo gallery`}>
            <button className="gallery-viewer-close" type="button" aria-label="Close photo gallery" onClick={() => setCartPhotoGallery(null)}><X size={22} /></button>
            <div className="gallery-viewer-title">{cartPhotoGallery.produce}</div>
            <div className="gallery-viewer-stage">
              {cartPhotoGallery.images[cartPhotoGallery.index] && <Image src={cartPhotoGallery.images[cartPhotoGallery.index]} fill sizes="(max-width: 700px) 94vw, 1100px" unoptimized alt={`${cartPhotoGallery.produce}, photo ${cartPhotoGallery.index + 1} of ${cartPhotoGallery.images.length}`} />}
            </div>
            <div className="gallery-viewer-controls">
              <button type="button" aria-label="Previous photo" disabled={cartPhotoGallery.images.length < 2} onClick={() => setCartPhotoGallery((current) => current && ({ ...current, index: (current.index + current.images.length - 1) % current.images.length }))}><ArrowLeft size={20} /></button>
              <span>{cartPhotoGallery.index + 1} of {cartPhotoGallery.images.length}</span>
              <button type="button" aria-label="Next photo" disabled={cartPhotoGallery.images.length < 2} onClick={() => setCartPhotoGallery((current) => current && ({ ...current, index: (current.index + 1) % current.images.length }))}><ArrowRight size={20} /></button>
            </div>
          </section>
        </div>,
        document.body,
      )
      : null;

    return <>
      <div className="commerce-panel">
    <div className="dialog-kicker">BUYER & SELLER ORDERS</div>
    <h2 id="dialog-title">Orders and Cart</h2>
    <nav className="commerce-tabs" aria-label="Orders and cart sections">
      {([
        ["cart", "Cart", cartProductCount],
        ["buying", "Buying", buyerBuyingOrderCount],
        ["offers", "Offers", data.privateOffersCount],
        ["selling", "Selling", data.sellerOpenOrdersCount],
      ] as const).map(([tab, label, count]) => <button
        className={`commerce-tab${activeTab === tab ? " is-active" : ""}`}
        type="button"
        key={tab}
        aria-pressed={activeTab === tab}
        onClick={() => setActiveTab(tab)}
      >{label}<span>{count}</span></button>)}
    </nav>
    {activeTab === "offers" && <section className="commerce-section commerce-order-section">
      <h3>Private produce offers <span className="commerce-section-count">{data.privateOffersCount}</span></h3>
      {data.privateOffers.threads.length > 0 && <div className="commerce-order-tools commerce-order-tools-compact">
        <label className="commerce-order-search commerce-order-search-compact">
          <Search size={16} aria-hidden="true" />
          <input className="text-input" aria-label="Search private offers" type="search" value={privateOfferSearch} placeholder="Product, seller, or request number" onChange={(event) => { setPrivateOfferSearch(event.target.value); }} />
        </label>
        <label className="commerce-order-filter commerce-order-filter-compact"><select className="text-input" aria-label="Filter private offers by status" value={privateOfferStatusFilter} onChange={(event) => setPrivateOfferStatusFilter(event.target.value)}><option value="all">All offers</option><option value="open">Open</option><option value="closed">Closed</option></select></label>
        {data.privateOffers.threads.some((thread) => thread.state === "closed") && <button className="button button-outline" type="button" disabled={busy !== ""} onClick={() => { if (window.confirm("Clear all closed private offers from your view?")) void performPrivateOffer("clear-closed-offers", { action: "clear_closed_offer_threads" }); }}>Clear closed offers</button>}
      </div>}
      {data.privateOffers.threads.length ? <div className="commerce-private-board">
        <details className="commerce-private-role-group" open>
          <summary className="commerce-private-group-heading"><span><strong>Your offers as a buyer</strong><small>{visibleBuyerPrivateThreads.length} {visibleBuyerPrivateThreads.length === 1 ? "offer" : "offers"}</small></span><span className="commerce-private-group-count">{visibleBuyerPrivateThreads.length}</span><span className="commerce-disclosure-chevron" aria-hidden="true">⌄</span></summary>
          <div className="commerce-private-card-list">
            {visibleBuyerPrivateThreads.map((thread) => { const latest = thread.offers[thread.offers.length - 1]; return <button type="button" className="commerce-private-card" key={thread.id} onClick={() => setSelectedPrivateThreadId(thread.id)}>
              {latest?.signed_image_url ? <Image className="commerce-private-card-image" src={latest.signed_image_url} alt={`${latest.produce_name} private offer`} width={90} height={90} unoptimized /> : <span className="commerce-private-card-image-placeholder" aria-hidden="true">M</span>}
              <span className="commerce-private-card-main"><span className="commerce-private-card-role">Buyer · Request #{thread.request_id}</span><strong>{latest?.produce_name ?? thread.request?.produce_name ?? "Private offer"}</strong><span className="commerce-private-card-seller">Seller @{thread.seller_username}</span><span className="commerce-private-card-action">View request vs. offer comparison →</span></span>
              <span className="commerce-private-card-side">{latest && <span className="commerce-private-card-price">{amount(latest.total_price, latest.currency)}</span>}<span className="commerce-private-card-status">{privateOfferStatusLabel(latest?.status ?? thread.state, "buyer", thread.close_reason, thread.state)}</span>{latest?.status === "awaiting_buyer_checkout" && latest.checkout_deadline && <span className="commerce-private-card-meta">Complete by {new Date(latest.checkout_deadline).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} Tanzania time</span>}<span className="commerce-private-card-meta">Attempt {thread.attempt_count}/3</span></span>
            </button>; })}
          </div>
          {!visibleBuyerPrivateThreads.length && <p className="commerce-note">No offers received as a buyer match the current filter.</p>}
        </details>
        <details className="commerce-private-role-group" open>
          <summary className="commerce-private-group-heading"><span><strong>Your offers as a seller</strong><small>{visibleSellerPrivateThreads.length} {visibleSellerPrivateThreads.length === 1 ? "offer" : "offers"}</small></span><span className="commerce-private-group-count">{visibleSellerPrivateThreads.length}</span><span className="commerce-disclosure-chevron" aria-hidden="true">⌄</span></summary>
          <div className="commerce-private-card-list">
            {visibleSellerPrivateThreads.map((thread) => { const latest = thread.offers[thread.offers.length - 1]; const remaining = Math.max(0, 3 - thread.attempt_count); return <button type="button" className="commerce-private-card" key={thread.id} onClick={() => setSelectedPrivateThreadId(thread.id)}>
              {latest?.signed_image_url ? <Image className="commerce-private-card-image" src={latest.signed_image_url} alt={`${latest.produce_name} private offer`} width={90} height={90} unoptimized /> : <span className="commerce-private-card-image-placeholder" aria-hidden="true">M</span>}
              <span className="commerce-private-card-main"><span className="commerce-private-card-role">Seller · Request #{thread.request_id}</span><strong>{latest?.produce_name ?? thread.request?.produce_name ?? "Private offer"}</strong><span>Buyer request</span><span className="commerce-private-card-action">View request vs. offer comparison →</span></span>
              <span className="commerce-private-card-side">{latest && <span className="commerce-private-card-price">{amount(privateOfferAmountForSide(latest, "seller"), latest.currency)}</span>}<span className={`commerce-private-card-status${latest?.status === "declined" ? " commerce-private-card-status-declined" : ""}`}>{privateOfferStatusLabel(latest?.status ?? thread.state, "seller", thread.close_reason, thread.state)}</span>{latest?.status === "awaiting_buyer_checkout" && latest.checkout_deadline && <span className="commerce-private-card-meta">Checkout deadline: {new Date(latest.checkout_deadline).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} Tanzania time</span>}<span className="commerce-private-card-meta">Attempt {thread.attempt_count}/3 · {remaining} remaining</span></span>
            </button>; })}
          </div>
          {!visibleSellerPrivateThreads.length && <p className="commerce-note">No offers sent as a seller match the current filter.</p>}
        </details>
      </div> : <p className="commerce-note">No private produce offers yet. You can send offers to buyer requests directly from the market.</p>}
    </section>}
    {activeTab === "cart" && <>
    <section className="commerce-section commerce-order-section">
      <h3><span>My cart</span> ({data.cartItems.length})</h3>
      {data.cartItems.length ? <div className="commerce-cart-layout">
          <div className="commerce-cart-items">
            <div className="commerce-cart-items-heading">
              <h4>Items to order</h4>
              <span>{`${filteredCartItems.length} shown · ${data.cartItems.length} total`}</span>
            </div>
            <div className="commerce-order-tools commerce-order-tools-compact">
              <label className="commerce-order-search commerce-order-search-compact">
                <Search size={16} aria-hidden="true" />
                <input className="text-input" aria-label="Search cart" type="search" value={cartSearch} placeholder="Product name" onChange={(event) => setCartSearch(event.target.value)} />
              </label>
              <label className="commerce-order-filter commerce-order-filter-compact"><select className="text-input" aria-label="Filter cart by market status" value={cartStatusFilter} onChange={(event) => setCartStatusFilter(event.target.value)}><option value="all">All items</option><option value="listed">Currently listed</option><option value="unavailable">Unavailable</option></select></label>
            </div>
            <div className="commerce-cart-item-list" aria-label="Items in your cart">
              {filteredCartItems.map((item) => {
                const marketListed = isCartListingMarketListed(item);
                const updatedAt = Date.parse(item.updated_at);
                const stale = item.stale || !Number.isFinite(updatedAt) || freshnessNow - updatedAt >= 24 * 60 * 60 * 1000;
                const itemStatus = stale ? "Refresh needed"
                  : marketListed ? "Listed"
                  : item.listing?.marketplace_state === "reserved" ? "Reserved"
                    : item.listing?.marketplace_state === "available" ? "Update quantity" : "Unavailable";
                const { availableWeight, minimumQuantity } = getCartQuantityBounds(item);
                const minimumPurchaseUnit = item.listing?.minimum_purchase_unit ?? item.listing?.unit;
                const minimumPurchaseDisplayWeight = item.listing && minimumPurchaseUnit
                  ? Math.min(
                    item.listing.minimum_purchase_weight,
                    availableWeight > 0
                      ? convertWeight(availableWeight, item.listing.unit, minimumPurchaseUnit)
                      : item.listing.minimum_purchase_weight,
                  )
                  : minimumQuantity;
                const quantity = getCartQuantity(item);
                const quantityDraft = cartQuantityDrafts[item.id];
                const invalidQuantityDraft = quantityDraft !== undefined && parseCartQuantity(item, quantityDraft) === null;
                const previousQuantity = quantity > availableWeight && availableWeight > 0
                  ? availableWeight
                  : Math.max(minimumQuantity, quantity - minimumQuantity);
                const nextQuantity = quantity < minimumQuantity
                  ? minimumQuantity
                  : Math.min(availableWeight, quantity + minimumQuantity);
                const refreshedQuantity = availableWeight > 0
                  ? Math.max(minimumQuantity, Math.min(quantity, availableWeight))
                  : 0;
                const photos = item.listing
                  ? [item.listing.signed_image_url, ...item.listing.signed_image_gallery_urls].filter((url): url is string => Boolean(url))
                  : [];
                const listingProduceName = item.listing?.produce_name ?? "Produce";
                const commitQuantityDraft = () => {
                  if (quantityDraft === undefined) return;
                  const next = parseCartQuantity(item, quantityDraft);
                  if (next === null) return;
                  if (next === item.quantity) {
                    setCartQuantityDrafts((current) => {
                      const updated = { ...current };
                      delete updated[item.id];
                      return updated;
                    });
                    return;
                  }
                  void changeCartQuantity(item, next);
                };
                return <details className="commerce-cart-item-entry" key={item.id}>
                  <summary className="commerce-cart-item-toggle">
                    <span className="commerce-cart-item-toggle-info">
                      <strong>{item.listing?.produce_name ?? "Listing no longer available"}</strong>
                      <small>{item.listing
                        ? `${quantity} ${formatWeightUnit(item.listing.unit)} · ${amount(quantity * Number(item.listing.price), item.listing.currency)}`
                        : "Unavailable"}</small>
                    </span>
                    <span className="commerce-cart-item-disclosure" aria-hidden="true" />
                  </summary>
                  <div className="commerce-cart-item-card">
                    {item.listing ? <>
                      <div className="commerce-cart-product-details">
                        <div className="commerce-cart-product-photo-column">
                          <div className="commerce-cart-product-image">
                            {photos[0] ? <Image src={photos[0]} alt={item.listing.produce_name} width={96} height={96} unoptimized /> : <span>No photo</span>}
                          </div>
                          {photos.length > 0 && <button className="commerce-cart-view-photos" type="button" onClick={() => setCartPhotoGallery({ images: photos, produce: listingProduceName, index: 0 })}>View photos</button>}
                        </div>
                        <div className="commerce-cart-product-information">
                          <h4>{item.listing.produce_name}</h4>
                          <dl className="commerce-cart-product-rows">
                            {item.listing.color && <div><dt>Variety:</dt><dd>{item.listing.color}</dd></div>}
                            <div><dt>Available:</dt><dd>{item.listing.available_weight} {formatWeightUnit(item.listing.unit)}</dd></div>
                            <div><dt>Min order:</dt><dd>{minimumPurchaseDisplayWeight} {formatWeightUnit(minimumPurchaseUnit ?? item.listing.unit)}</dd></div>
                            {item.listing.comment && <div className="commerce-cart-product-row-grade"><dt>Grade:</dt><dd>{item.listing.comment}</dd></div>}
                            <div className="commerce-cart-product-row-price"><dt>Price:</dt><dd>{amount(item.listing.price, item.listing.currency)} / {formatWeightUnit(item.listing.unit)}</dd></div>
                            <div className="commerce-cart-product-row-location"><dt>Location:</dt><dd>{[item.listing.street, item.listing.district, item.listing.region, item.listing.country].filter(Boolean).join(", ") || "Location not provided"}</dd></div>
                          </dl>
                        </div>
                        <div className="commerce-cart-product-actions">
                          <span className={`commerce-cart-item-status${marketListed ? " is-available" : ""}`}>{itemStatus}</span>
                          {stale && availableWeight > 0 && item.listing.marketplace_state === "available" &&
                            <button className="button button-outline commerce-cart-refresh" type="button" disabled={busy !== ""}
                              onClick={() => void changeCartQuantity(item, refreshedQuantity, true)}>Refresh stock</button>}
                          <span className="commerce-cart-product-action-spacer" />
                          <button className="button button-outline commerce-cart-remove" type="button" aria-label={`Remove ${item.listing.produce_name} from cart`} disabled={busy !== ""} onClick={() => void perform(`remove-${item.id}`, "remove_from_cart", { cartItemId: item.id })}>Remove</button>
                        </div>
                      </div>
                      <aside className="commerce-cart-order-preview" aria-label={`Your order for ${item.listing.produce_name}`}>
                        <h4>You are ordering</h4>
                        <p className="commerce-cart-order-quantity">{quantity} {formatWeightUnit(item.listing.unit)}</p>
                        <p className="commerce-cart-order-total">For the total price of <strong>{amount(quantity * Number(item.listing.price), item.listing.currency)}</strong></p>
                        <div className="commerce-cart-quantity-control">
                          <span>Change quantity</span>
                          <div className="commerce-cart-quantity" aria-label={`Quantity of ${item.listing.produce_name}`}>
                            <button className="button button-outline" type="button" aria-label={`Decrease ${item.listing.produce_name} quantity`} disabled={availableWeight <= 0 || item.listing.marketplace_state !== "available" || busy !== "" || previousQuantity >= quantity} onMouseDown={(event) => event.preventDefault()} onClick={() => void changeCartQuantity(item, previousQuantity)}>−</button>
                            <input className="text-input commerce-cart-quantity-input" aria-label={`Set quantity of ${item.listing.produce_name}`} type="number" min={minimumQuantity} max={availableWeight} step="any" value={quantityDraft ?? String(item.quantity)} disabled={availableWeight <= 0 || item.listing.marketplace_state !== "available" || busy !== ""}
                              onChange={(event) => setCartQuantityDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                              onBlur={commitQuantityDraft}
                              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
                            <span>{formatWeightUnit(item.listing.unit)}</span>
                            <button className="button button-outline" type="button" aria-label={`Increase ${item.listing.produce_name} quantity`} disabled={availableWeight <= 0 || item.listing.marketplace_state !== "available" || busy !== "" || nextQuantity <= quantity || nextQuantity > availableWeight} onMouseDown={(event) => event.preventDefault()} onClick={() => void changeCartQuantity(item, nextQuantity)}>+</button>
                          </div>
                          {invalidQuantityDraft && <p className="commerce-cart-quantity-error" role="alert">Enter a quantity from {minimumQuantity} to {availableWeight} {formatWeightUnit(item.listing.unit)}.</p>}
                        </div>
                      </aside>
                    </> : <>
                      <div className="commerce-cart-product-details">
                        <div className="commerce-cart-product-photo-column">
                          <div className="commerce-cart-product-image"><span>No photo</span></div>
                        </div>
                        <div className="commerce-cart-product-information">
                          <h4>Listing no longer available</h4>
                          <p className="commerce-note">This item can no longer be ordered.</p>
                        </div>
                        <div className="commerce-cart-product-actions">
                          <span className="commerce-cart-item-status">Unavailable</span>
                          <span className="commerce-cart-product-action-spacer" />
                          <button className="button button-outline commerce-cart-remove" type="button" aria-label="Remove unavailable item from cart" disabled={busy !== ""} onClick={() => void perform(`remove-${item.id}`, "remove_from_cart", { cartItemId: item.id })}>Remove</button>
                        </div>
                      </div>
                      <aside className="commerce-cart-order-preview"><h4>You are ordering</h4><p>Unavailable</p></aside>
                    </>}
                  </div>
                </details>;
              })}
              {!filteredCartItems.length && <p className="commerce-note">No cart items match your search and status filter.</p>}
            </div>
          </div>
          <aside className="commerce-cart-checkout" aria-labelledby="commerce-cart-checkout-heading">
            <div className="commerce-cart-checkout-heading">
              <h4 id="commerce-cart-checkout-heading">Delivery and order form</h4>
            </div>
            <ul className="commerce-cart-order-summary" aria-label="Items included in this order">
              {data.cartItems.map((item) => <li key={item.id}>
                <span>{item.listing?.produce_name ?? "Listing no longer available"}</span>
                <strong>{item.listing ? `${getCartQuantity(item)} ${formatWeightUnit(item.listing.unit)} · ${amount(getCartQuantity(item) * Number(item.listing.price), item.listing.currency)}` : "Unavailable"}</strong>
              </li>)}
            </ul>
            <p className="commerce-total"><strong><span>Cart total</span> ({data.cartItems.length} <span>{data.cartItems.length === 1 ? "item" : "items"}</span>)</strong> <strong className="commerce-cart-total-value">{amount(total, cartCurrency)}</strong></p>
            {marketplaceTransactionsDisabled && <p className="commerce-warning">New platform checkouts are paused. You can still manage existing orders and payment requests below.</p>}
            {subscriptionStatus === "inactive" && <div className="commerce-warning"><p>An active subscription is required to check out. Your cart is saved until you subscribe.</p><button className="button button-outline" type="button" onClick={onOpenSubscription}>View subscription options</button></div>}
            {subscriptionStatus === "checking" && <p className="commerce-warning" role="status">Checking your subscription. Checkout is unavailable until its status is confirmed.</p>}
            {subscriptionStatus === "error" && <div className="commerce-warning" role="status"><p>We couldn’t verify your subscription. Checkout is paused until we can confirm your status.</p><button className="button button-outline" type="button" onClick={onRetrySubscription}>Try again</button></div>}
            {staleCartItemsCount > 0 && <p className="commerce-warning commerce-cart-unavailable-note">{staleCartItemsCount === 1
              ? "1 cart item has been inactive for 24 hours. Refresh available items to confirm current stock, and remove items that are no longer listed."
              : `${staleCartItemsCount} cart items have been inactive for 24 hours. Refresh available items to confirm current stock, and remove items that are no longer listed.`}</p>}
            {unavailableCartItemsCount > staleCartItemsCount && <p className="commerce-warning commerce-cart-unavailable-note">Update the selected quantity or remove unavailable items before submitting the order.</p>}
            <form className="commerce-checkout" onSubmit={checkout}>
              <label className="field-label">Your name (Buyer)<input className="text-input" required maxLength={120} value={buyerName} onChange={(event) => setBuyerName(event.target.value)} /></label>
              <label className="field-label">Phone number<input className="text-input" required maxLength={40} value={buyerPhone} onChange={(event) => setBuyerPhone(event.target.value)} /></label>
              <div className="field-row">
                <label className="field-label">Country<input className="text-input" required maxLength={100} value={country} onChange={(event) => setCountry(event.target.value)} /></label>
                <label className="field-label">Region<input className="text-input" required maxLength={100} value={region} onChange={(event) => setRegion(event.target.value)} /></label>
              </div>
              <div className="field-row">
                <label className="field-label">District<input className="text-input" required maxLength={100} value={district} onChange={(event) => setDistrict(event.target.value)} /></label>
                <label className="field-label">Street / delivery address<input className="text-input" required maxLength={300} value={address} onChange={(event) => setAddress(event.target.value)} /></label>
              </div>
              <button className="button button-dark" type="submit" disabled={marketplaceTransactionsDisabled || subscriptionStatus !== "active" || busy !== "" || Object.keys(cartQuantityDrafts).length > 0 || unavailableCartItemsCount > 0}>{marketplaceTransactionsDisabled ? "Checkout paused" : subscriptionStatus === "checking" ? "Checking subscription…" : subscriptionStatus === "error" ? "Subscription verification needed" : subscriptionStatus === "inactive" ? "Subscription required" : busy === "checkout" ? "Submitting…" : "Buy now"}</button>
            </form>
          </aside>
        </div> : <p className="commerce-note">Your cart is empty. Add a product from the market to begin.</p>}
    </section>
    {cartAwaitingPaymentOrders.length > 0 && <section className="commerce-section commerce-order-section commerce-cart-pending-orders" aria-labelledby="commerce-cart-pending-orders-heading">
      <h3 id="commerce-cart-pending-orders-heading">Awaiting you to pay <span className="commerce-section-count">{cartAwaitingPaymentOrders.length}</span></h3>
      <div className="commerce-cart-pending-order-list">
        {cartAwaitingPaymentOrders.map((order) => renderBuyerOrder(order, false, true))}
      </div>
    </section>}
    </>}
    {activeTab === "buying" && <>
      <section className="commerce-section commerce-order-section">
      <div className="commerce-section-heading">
        <div><h3>Buying orders</h3><p>Track payment, delivery, and completed purchases.</p></div>
        <span className="commerce-section-count">{buyerBuyingOrderCount} active</span>
      </div>
      <div className="commerce-order-tools commerce-order-tools-compact">
        <label className="commerce-order-search commerce-order-search-compact">
          <Search size={16} aria-hidden="true" />
          <input className="text-input" aria-label="Search buying orders" type="search" value={buyerOrderSearch} placeholder="Order number or product" onChange={(event) => { setBuyerOrderSearch(event.target.value); setBuyerActivePage(1); setBuyerHistoryPage(1); }} />
        </label>
        <label className="commerce-order-filter commerce-order-filter-compact"><select className="text-input" aria-label="Filter buying orders by status" value={buyerStatusFilter} onChange={(event) => { setBuyerStatusFilter(event.target.value); setBuyerActivePage(1); setBuyerHistoryPage(1); }}>
        <option value="all">All statuses</option><option value="payment_submitted">You submitted payment for verification</option><option value="awaiting_seller">Awaiting seller to confirm availability</option><option value="paid">Your payment is verified. Awaiting seller to dispatch your order.</option><option value="shipped">Your order has been shipped. Confirm receipt after delivery</option><option value="delivered">Carrier delivery confirmed. Confirm receipt. For a delivery problem, report it.</option><option value="disputed">Disputed</option><option value="payout_due">Seller payout pending</option><option value="payout_paid">Completed. The seller has been paid.</option><option value="refunded">Refunded</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option>
      </select></label>
      </div>
      <div className="commerce-order-subsection">
      <h4>Active orders <span className="commerce-section-count">{buyerBuyingOrderCount}</span></h4>
      {filteredActiveBuyerOrders.length
        ? <div className="commerce-list">{visibleActiveBuyerOrders.map((order) => renderBuyerOrder(order))}</div>
        : <p className="commerce-note">{buyingActiveBuyerOrders.length ? "No active buying orders match your search and status filter." : buyerBuyingOrderCount ? "Some older active orders are outside the recent list. Open Buying order history and load older orders to find them." : "No active buying orders. Orders awaiting payment are in Cart."}</p>}
      {renderOrderPagination(filteredActiveBuyerOrders.length, currentBuyerActivePage, buyerActivePageCount, "active buying orders", setBuyerActivePage)}
      </div>
      </section>
      <details className="commerce-section commerce-order-section commerce-history commerce-buyer-history-panel">
        <summary>Buying history <span className="commerce-section-count">{data.buyerHistoryCount}</span></summary>
        {data.buyerHistoryCount > 0 && <button className="button button-outline commerce-history-clear" type="button" disabled={busy !== ""} onClick={() => {
          if (window.confirm("Hide all entries from your buying order history? This only removes them from your view; transaction records remain available to Mazaomarket.")) {
            void perform("clear-buyer-history", "clear_order_history", { side: "buyer" });
          }
        }}>{busy === "clear-buyer-history" ? "Clearing…" : "Clear all buying history"}</button>}
        {filteredBuyerHistory.length
          ? <div className="commerce-list commerce-history-list">{visibleBuyerHistory.map((order) => renderBuyerOrder(order, true))}</div>
          : <p className="commerce-note">{buyerOrderHistory.length ? "No history orders match your search and status filter." : "No completed or closed orders yet."}</p>}
        {renderOrderPagination(filteredBuyerHistory.length, currentBuyerHistoryPage, buyerHistoryPageCount, "buying history orders", setBuyerHistoryPage)}
        {buyerHistoryHasMore && <button className="button button-outline commerce-history-more" type="button" disabled={historyLoading !== ""} onClick={() => void loadOlderHistory("buyer")}>{historyLoading === "buyer" ? "Loading…" : "Load older orders"}</button>}
      </details>
    </>}
    {activeTab === "selling" && <>
      <section className="commerce-section commerce-order-section">
      <div className="commerce-section-heading">
        <div><h3>Selling orders</h3><p>Confirm product availability, dispatch paid orders, and track payouts.</p></div>
        <span className="commerce-section-count">{data.sellerOpenOrdersCount} active</span>
      </div>
      <div className="commerce-order-tools commerce-order-tools-compact">
        <label className="commerce-order-search commerce-order-search-compact">
          <Search size={16} aria-hidden="true" />
          <input className="text-input" aria-label="Search selling orders" type="search" value={sellerOrderSearch} placeholder="Order number or product" onChange={(event) => { setSellerOrderSearch(event.target.value); setSellerActivePage(1); setSellerHistoryPage(1); }} />
        </label>
        <label className="commerce-order-filter commerce-order-filter-compact"><select className="text-input" aria-label="Filter selling orders by status" value={sellerStatusFilter} onChange={(event) => { setSellerStatusFilter(event.target.value); setSellerActivePage(1); setSellerHistoryPage(1); }}>
        <option value="all">All statuses</option><option value="awaiting_seller">Awaiting you to confirm availability</option><option value="awaiting_payment">Awaiting buyer to pay</option><option value="payment_submitted">Buyer submitted payment for verification</option><option value="paid">Ship this Order</option><option value="shipped">You submitted tracking details. Awaiting delivery confirmation.</option><option value="delivered">Order delivered. Awaiting buyer to confirm receipt.</option><option value="disputed">Disputed</option><option value="payout_due">Your payout is due</option><option value="payout_paid">Your payout has been sent, view receipt.</option><option value="refund_due">Refund due</option><option value="refunded">Refunded</option><option value="unavailable">Unavailable</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option>
      </select></label>
      </div>
      <div className="commerce-order-subsection">
      <h4>Active orders <span className="commerce-section-count">{data.sellerOpenOrdersCount}</span></h4>
      {filteredActiveSellerOrderGroups.length
        ? <div className="commerce-list">{visibleActiveSellerOrderGroups.map((items) => renderSellerOrderGroup(items))}</div>
        : <p className="commerce-note">{activeSellerItems.length ? "No active selling orders match your search and status filter." : data.sellerOpenOrdersCount ? "Some older active orders are outside the recent list. Open Selling order history and load older orders to find them." : "No active selling orders."}</p>}
      {renderOrderPagination(filteredActiveSellerOrderGroups.length, currentSellerActivePage, sellerActivePageCount, "active selling orders", setSellerActivePage)}
      </div>
      </section>
      <details className="commerce-section commerce-order-section commerce-history commerce-seller-history-panel">
        <summary>Selling order history · completed items <span className="commerce-section-count">{data.sellerHistoryItemCount}</span></summary>
        {data.sellerHistoryItemCount > 0 && <button className="button button-outline commerce-history-clear" type="button" disabled={busy !== ""} onClick={() => {
          if (window.confirm("Hide all entries from your selling order history? This only removes them from your view; transaction records remain available to Mazaomarket.")) {
            void perform("clear-seller-history", "clear_order_history", { side: "seller" });
          }
        }}>{busy === "clear-seller-history" ? "Clearing…" : "Clear all selling history"}</button>}
        {visibleCompletedSellerPayoutGroups.length > 0 && <div className="commerce-seller-payout-groups">
          <h4>Completed seller payouts</h4>
          {visibleCompletedSellerPayoutGroups.map(([payoutGroupKey, items]) => {
            const firstItem = items[0];
            const sellerAmount = items.reduce((total, item) => total + Number(item.seller_amount), 0);
            return <div className="commerce-delivery-details commerce-seller-payout-group" key={payoutGroupKey}>
              <strong>Order {firstItem.order?.control_number} · {items.length} {items.length === 1 ? "item" : "items"}</strong>
              {firstItem.shipping_carrier && firstItem.tracking_number && <span>Shipment: {firstItem.shipping_carrier} · Tracking {firstItem.tracking_number}</span>}
              <ul>{items.map((item) => <li key={item.id}>{item.produce_name} · {item.weight} {formatWeightUnit(item.unit)}: {amount(item.seller_amount, item.currency)}</li>)}</ul>
              <strong>Total payout: {amount(sellerAmount, firstItem.currency)}</strong>
              <PayoutMethodDetails className="commerce-delivery-details" item={firstItem} heading="Payout method used" missingMessage="No payout method details were recorded for this payout." />
              {firstItem.payout_reference && <span>Transaction reference: {firstItem.payout_reference}</span>}
              {firstItem.payout_receipt_url && <a className="certificate-file-link" href={firstItem.payout_receipt_url} target="_blank" rel="noreferrer">View payout receipt</a>}
            </div>;
          })}
        </div>}
        {filteredSellerHistoryOrderGroups.length
          ? <div className="commerce-list commerce-history-list">{visibleSellerHistoryOrderGroups.map((items) => renderSellerOrderGroup(items, true))}</div>
          : <p className="commerce-note">{sellerItemHistory.length ? "No history orders match your search and status filter." : "No completed or closed orders yet."}</p>}
        {renderOrderPagination(filteredSellerHistoryOrderGroups.length, currentSellerHistoryPage, sellerHistoryPageCount, "selling history orders", setSellerHistoryPage)}
        {sellerHistoryHasMore && <button className="button button-outline commerce-history-more" type="button" disabled={historyLoading !== ""} onClick={() => void loadOlderHistory("seller")}>{historyLoading === "seller" ? "Loading…" : "Load older orders"}</button>}
      </details>
    </>}
    {selectedPrivateThread && !acceptOffer && !declineOffer && <div className="modal-backdrop commerce-private-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) setSelectedPrivateThreadId(null); }}>
      <section className="dialog-panel commerce-private-dialog" role="dialog" aria-modal="true" aria-labelledby="private-thread-title">
        <div className="commerce-private-dialog-header">
          <div className="dialog-kicker">{selectedPrivateThread.side === "buyer" ? "OFFERS AS BUYER" : "OFFERS AS SELLER"}</div>
          <button className="dialog-close" type="button" aria-label="Close offer panel" onClick={() => setSelectedPrivateThreadId(null)}><X size={19} /></button>
        </div>
        <h2 id="private-thread-title">{selectedPrivateThread.request?.produce_name ?? "Private produce offer"} · Request #{selectedPrivateThread.request_id}</h2>
        {selectedPrivateThread.offers.map((offer) => <article className="commerce-private-offer" key={offer.id} aria-label={`Offer ${offer.attempt_number} details`}>
          <div className="commerce-private-offer-content">
          <div className="commerce-order-heading"><strong>Offer {offer.attempt_number} · {offer.produce_name}</strong><span className={selectedPrivateThread.side === "seller" && offer.status === "declined" ? "commerce-private-offer-status-declined" : undefined}>{privateOfferStatusLabel(offer.status, selectedPrivateThread.side, selectedPrivateThread.close_reason)}</span></div>
          {offer.status === "awaiting_buyer_checkout" && offer.checkout_deadline && <p className="commerce-note">Checkout must be completed by {new Date(offer.checkout_deadline).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} Tanzania time. If the deadline passes, the acceptance is cancelled, the request reopens, and other eligible offers become available again.</p>}
          {offer.status === "closed" && selectedPrivateThread.close_reason === "buyer_checkout_expired" && <p className="commerce-note">The checkout deadline passed before an order was created. No payment was taken; the buyer request and eligible competing offers are available again.</p>}
          {offer.status === "ordered" && <p className="commerce-note">The order has been created. Continue with payment, shipping, delivery confirmation, and dispute handling in My orders.</p>}
          {offer.signed_image_url && <div className="commerce-private-image"><Image src={offer.signed_image_url} alt={`${offer.produce_name} private offer`} width={800} height={800} unoptimized /></div>}
          {selectedPrivateThread.request
            ? <div className="private-offer-comparison">
                {selectedPrivateThread.side === "buyer"
                  ? <div className="private-offer-compare-column"><span className="private-offer-compare-title">Your original request</span><strong>{selectedPrivateThread.request.produce_name}</strong><span>{selectedPrivateThread.request.weight} {formatWeightUnit(selectedPrivateThread.request.unit)}</span><span>{produceDetails(selectedPrivateThread.request.color, selectedPrivateThread.request.quality)}</span><span>Location: {selectedPrivateThread.request.location}</span><strong className="private-offer-request-price">Your requested offer: {amount(selectedPrivateThread.request.offer, selectedPrivateThread.request.currency)}</strong></div>
                  : <div className="private-offer-compare-column"><span className="private-offer-compare-title">Your offer</span><strong>{offer.produce_name}</strong><span>{offer.weight} {formatWeightUnit(offer.unit)}</span><span>{produceDetails(offer.color, offer.quality)}</span><span>Location: {offer.district}, {offer.region}, {offer.country}</span><strong className="private-offer-total-price">Your price: {amount(privateOfferAmountForSide(offer, "seller"), offer.currency)}</strong></div>}
                {selectedPrivateThread.side === "buyer"
                  ? <div className="private-offer-compare-column"><span className="private-offer-compare-title">Seller’s offer</span><strong>{offer.produce_name}</strong><span>{offer.weight} {formatWeightUnit(offer.unit)}</span><span>{produceDetails(offer.color, offer.quality)}</span><span>Location: {offer.district}, {offer.region}, {offer.country}</span><strong className="private-offer-total-price">Seller’s offer — buyer should pay a total of: {amount(offer.total_price, offer.currency)}</strong></div>
                  : <div className="private-offer-compare-column"><span className="private-offer-compare-title">Buyer’s original request</span><strong>{selectedPrivateThread.request.produce_name}</strong><span>{selectedPrivateThread.request.weight} {formatWeightUnit(selectedPrivateThread.request.unit)}</span><span>{produceDetails(selectedPrivateThread.request.color, selectedPrivateThread.request.quality)}</span><span>Location: {selectedPrivateThread.request.location}</span><strong className="private-offer-request-price">Buyer’s requested offer: {amount(selectedPrivateThread.request.offer, selectedPrivateThread.request.currency)}</strong></div>}
                {selectedPrivateThread.request.currency === offer.currency && <p className="private-offer-difference">{offerDifference(selectedPrivateThread.request.offer, privateOfferAmountForSide(offer, selectedPrivateThread.side), offer.currency, selectedPrivateThread.side)}</p>}
              </div>
            : <p>{selectedPrivateThread.side === "seller" ? "Your price:" : "Seller’s offer — buyer should pay a total of:"} <strong>{amount(privateOfferAmountForSide(offer, selectedPrivateThread.side), offer.currency)}</strong></p>}
          {selectedPrivateThread.side === "buyer" && offer.status === "pending" && <div className="commerce-private-actions">{marketplaceTransactionsDisabled
            ? <p className="commerce-warning">New private-offer purchases are paused. You can still decline this offer.</p>
            : <button className="button button-dark" type="button" onClick={() => { setAcceptOffer(offer); setAcceptRequestOffer(selectedPrivateThread.request?.offer ?? null); setAcceptRequestCurrency(selectedPrivateThread.request?.currency ?? offer.currency); setAcceptRequestDetails(selectedPrivateThread.request); }}>Accept to buy</button>}<button className="button button-outline" type="button" onClick={() => { setDeclineOffer(offer); setDeclineReason(""); setDeclineExplanation(""); }}>Decline offer</button></div>}
          {selectedPrivateThread.side === "seller" && offer.status === "declined" && <p className="commerce-warning"><strong>Buyer declined:</strong> {offer.decline_reason}{offer.decline_explanation ? ` — ${offer.decline_explanation}` : ""}<br />Remaining offer attempts: {Math.max(0, 3 - offer.attempt_number)}.</p>}
          {selectedPrivateThread.side === "seller" && (offer.status === "accepted" || offer.status === "awaiting_buyer_checkout") && <p className="commerce-note"><strong>Buyer accepted your offer.</strong> The buyer can now enter delivery details.</p>}
          </div>
        </article>)}
        {selectedPrivateThread.side === "buyer" && selectedCheckoutOffer?.status === "awaiting_buyer_checkout" && <form className="commerce-checkout" onSubmit={(event) => { event.preventDefault(); if (busy !== "") return; void performPrivateOffer(checkoutOfferKey, { action: "checkout_offer", offerId: selectedCheckoutOffer.id, buyerName, buyerPhone, country, region, district, address }); }}>
          <h4>Confirm product and delivery details</h4>
          <p className="commerce-note">{selectedCheckoutOffer.availability_confirmed_at
            ? "The seller confirmed availability when sending this offer. Confirm your delivery details to create the order; the payment deadline starts after checkout."
            : "Confirm your delivery details to create the order. The seller must confirm availability before the payment window begins."}</p>
          <label className="field-label">Buyer name<input className="text-input" required maxLength={120} value={buyerName} onChange={(event) => setBuyerName(event.target.value)} /></label>
          <label className="field-label">Phone number<input className="text-input" required maxLength={40} value={buyerPhone} onChange={(event) => setBuyerPhone(event.target.value)} /></label>
          <div className="field-row"><label className="field-label">Country<input className="text-input" required value={country} onChange={(event) => setCountry(event.target.value)} /></label><label className="field-label">Region<input className="text-input" required value={region} onChange={(event) => setRegion(event.target.value)} /></label><label className="field-label">District<input className="text-input" required value={district} onChange={(event) => setDistrict(event.target.value)} /></label><label className="field-label">Street / address<input className="text-input" required maxLength={300} value={address} onChange={(event) => setAddress(event.target.value)} /></label></div>
          <button className="button button-dark" type="submit" disabled={busy !== ""} aria-busy={checkoutBusy}>{checkoutBusy ? "Confirming…" : "Confirm and continue"}</button>
          <button className="button button-outline" type="button" disabled={busy !== ""} aria-busy={cancelAcceptanceBusy} onClick={() => {
            if (window.confirm("Cancel this accepted offer and make your buyer request available for new offers again?")) {
              void performPrivateOffer(cancelAcceptanceKey, { action: "cancel_offer_acceptance", offerId: selectedCheckoutOffer.id });
            }
          }}>{cancelAcceptanceBusy ? "Cancelling…" : "Cancel accepted offer"}</button>
        </form>}
        {selectedPrivateThread.side === "seller" && selectedPrivateThread.state === "open" && ["declined", "closed"].includes(selectedPrivateThread.offers[selectedPrivateThread.offers.length - 1]?.status ?? "") && selectedPrivateThread.attempt_count < 3 && selectedPrivateThread.request && data.privateOffers.feeRate !== null && <div className="commerce-revised-offer"><h4>{selectedPrivateThread.offers[selectedPrivateThread.offers.length - 1]?.status === "closed" ? "Send a new offer" : "Send a revised offer"} ({selectedPrivateThread.attempt_count}/3 used)</h4>{marketplaceTransactionsDisabled
          ? <p className="commerce-warning">Sending new private offers is paused.</p>
          : <PrivateOfferForm requestId={selectedPrivateThread.request_id} requestProduceName={selectedPrivateThread.request.produce_name} threadId={selectedPrivateThread.id} feeRate={data.privateOffers.feeRate} usdEnabled={data.privateOffers.usdEnabled} defaultCurrency={data.privateOffers.usdEnabled ? selectedPrivateThread.request.currency : "TZS"} submitting={busy === `revise-offer-${selectedPrivateThread.id}`} onSubmit={(details) => void performPrivateOffer(`revise-offer-${selectedPrivateThread.id}`, details)} />}</div>}
        {(selectedPrivateThread.state === "open" || selectedPrivateThread.state === "closed") && <div className="dialog-actions">
          {selectedPrivateThread.state === "open" && <button className="button button-outline" type="button" disabled={busy !== ""} onClick={() => {
            const isSeller = selectedPrivateThread.side === "seller";
            if (window.confirm(isSeller
              ? "Withdraw this offer? The buyer will no longer be able to accept it."
              : "Close this private offer? No more offers or revised attempts can be sent.")) {
              void performPrivateOffer(`close-offer-${selectedPrivateThread.id}`, { action: "close_offer_thread", threadId: selectedPrivateThread.id });
            }
          }}>{selectedPrivateThread.side === "seller" ? "Withdraw offer" : "Close offer"}</button>}
          {selectedPrivateThread.state === "closed" && <button className="button button-outline" type="button" disabled={busy !== ""} onClick={() => { if (window.confirm("Delete this closed private offer from your view?")) void performPrivateOffer(`delete-offer-${selectedPrivateThread.id}`, { action: "delete_closed_offer_thread", threadId: selectedPrivateThread.id }); }}>Delete closed offer</button>}
        </div>}
      </section>
    </div>}
    {!acceptOffer && !declineOffer && !receiptConfirmationItemId && <CommerceDialogScrollIndicator />}
    {(acceptOffer || declineOffer || receiptConfirmationItemId) && <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target && busy === "") { setAcceptOffer(null); setDeclineOffer(null); setReceiptConfirmationItemId(null); } }}>
      {receiptConfirmationItemId && <div className="dialog-card commerce-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-receipt-title" aria-describedby="confirm-receipt-description">
        <div className="dialog-kicker">CONFIRM RECEIPT</div>
        <h2 id="confirm-receipt-title">Confirm receipt of this shipment?</h2>
        <p id="confirm-receipt-description">Confirm that you received all items in this shipment and everything is correct. If anything is missing or incorrect, cancel and report a delivery issue.</p>
        <div className="dialog-actions">
          <button type="button" className="button button-outline" disabled={busy !== ""} onClick={() => setReceiptConfirmationItemId(null)}>Cancel</button>
          <button type="button" className="button button-dark" disabled={busy !== ""} onClick={() => {
            const itemId = receiptConfirmationItemId;
            if (!itemId || busy !== "") return;
            setReceiptConfirmationItemId(null);
            void perform(`receipt-${itemId}`, "confirm_receipt", { itemId });
          }}>Confirm receipt</button>
        </div>
      </div>}
      {acceptOffer && <div className="dialog-card commerce-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="accept-offer-title" aria-busy={acceptOfferBusy}>
        <div className="dialog-kicker">CONFIRM PURCHASE</div>
        <h2 id="accept-offer-title">Accept this offer to buy?</h2>
        {acceptRequestOffer !== null && <p><strong>Your requested offer:</strong> {amount(acceptRequestOffer, acceptRequestCurrency)}</p>}
        <p><strong>Seller’s offer — buyer should pay a total of:</strong> {amount(acceptOffer.total_price, acceptOffer.currency)}</p>
        {acceptRequestDetails && <div className="commerce-note"><strong>Compared product details</strong><br />Your request: {acceptRequestDetails.produce_name}, {acceptRequestDetails.weight} {formatWeightUnit(acceptRequestDetails.unit)}, {produceDetails(acceptRequestDetails.color, acceptRequestDetails.quality)}, {acceptRequestDetails.location}<br />Seller offer: {acceptOffer.produce_name}, {acceptOffer.weight} {formatWeightUnit(acceptOffer.unit)}, {produceDetails(acceptOffer.color, acceptOffer.quality)}, {acceptOffer.district}, {acceptOffer.region}, {acceptOffer.country}</div>}
        <p className="commerce-note"><strong>You will not pay until checkout.</strong> {acceptOffer.availability_confirmed_at
          ? "The seller confirmed availability with this offer. Confirming your delivery details starts the payment window."
          : "The seller will confirm availability after checkout."}</p>
        <p className="commerce-warning">By clicking Accept to Buy, you agree to purchase this product at the seller’s offered total price of {amount(acceptOffer.total_price, acceptOffer.currency)}.</p>
        <div className="dialog-actions"><button type="button" className="button button-outline" disabled={busy !== ""} onClick={() => setAcceptOffer(null)}>Cancel</button><button type="button" className="button button-dark" disabled={marketplaceTransactionsDisabled || busy !== ""} aria-busy={acceptOfferBusy} onClick={async () => { const offer = acceptOffer; if (!offer || busy !== "" || marketplaceTransactionsDisabled) return; const succeeded = await performPrivateOffer(`offer-${offer.id}`, { action: "decide_offer", offerId: offer.id, agree: true }); if (succeeded) setAcceptOffer(null); }}>{marketplaceTransactionsDisabled ? "New purchases paused" : acceptOfferBusy ? "Processing…" : "Accept to Buy"}</button></div>
      </div>}
      {declineOffer && <form className="dialog-card commerce-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="decline-offer-title" onSubmit={(event) => { event.preventDefault(); const offer = declineOffer; if (!declineReason) return; setDeclineOffer(null); void performPrivateOffer(`offer-${offer.id}`, { action: "decide_offer", offerId: offer.id, agree: false, declineReason, declineExplanation }); }}>
        <div className="dialog-kicker">DECLINE OFFER</div>
        <h2 id="decline-offer-title">Decline this offer?</h2>
        <p className="commerce-note">The seller will see your reason. <strong>This action cannot be undone.</strong></p>
        <label className="field-label">Reason<select className="text-input" required value={declineReason} onChange={(event) => setDeclineReason(event.target.value)}><option value="">Choose a reason</option><option>Price is too high</option><option>Product details do not match</option><option>Photo is unclear</option><option>Changed my mind</option><option>Other reason</option></select></label>
        <label className="field-label">Additional explanation<textarea className="text-input" maxLength={500} value={declineExplanation} onChange={(event) => setDeclineExplanation(event.target.value)} /></label>
        <div className="dialog-actions"><button type="button" className="button button-outline" onClick={() => setDeclineOffer(null)}>Cancel</button><button type="submit" className="button button-dark" disabled={busy !== "" || !declineReason}>Yes, decline offer</button></div>
      </form>}
    </div>}
    </div>
    {cartPhotoGalleryOverlay}
  </>;
}
