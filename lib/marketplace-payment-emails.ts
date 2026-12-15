import "server-only";

import { sendGmailEmail } from "@/lib/gmail";
import { getPublicAppUrl } from "@/lib/public-app-url";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

type PaidOrder = {
  id: string;
  control_number: string;
  buyer_email: string;
  buyer_name: string;
};

type DispatchItem = {
  id: string;
  order_id: string;
  seller_id: string | null;
  seller_email: string;
  produce_name: string;
  weight: number | string;
  unit: string;
  seller_amount: number | string;
  currency: string;
  order: {
    control_number: string;
    buyer_name: string;
    buyer_phone: string | null;
    delivery_country: string;
    delivery_region: string;
    delivery_district: string;
    delivery_address: string;
  } | {
    control_number: string;
    buyer_name: string;
    buyer_phone: string | null;
    delivery_country: string;
    delivery_region: string;
    delivery_district: string;
    delivery_address: string;
  }[] | null;
};

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

function uniqueAddressParts(parts: (string | null | undefined)[]) {
  const seen = new Set<string>();
  return parts.flatMap((part) => {
    const value = part?.trim();
    if (!value) return [];
    const key = value.replace(/\s+/g, " ").toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    return [value];
  });
}

function relatedOrder(item: DispatchItem) {
  return Array.isArray(item.order) ? item.order[0] : item.order;
}

export async function sendPendingMarketplacePaymentEmails(orderId?: string) {
  const admin = createSupabaseAdminClient();
  const reclaimBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const publicAppUrl = getPublicAppUrl().toString();
  let sentCount = 0;
  let emailFailures = 0;

  let buyerOrdersQuery = admin.from("marketplace_orders")
    .select("id, control_number, buyer_email, buyer_name")
    .eq("payment_status", "paid")
    .is("buyer_payment_verified_email_sent_at", null)
    .or(`buyer_payment_verified_email_claimed_at.is.null,buyer_payment_verified_email_claimed_at.lt.${reclaimBefore}`)
    .order("updated_at")
    .limit(orderId ? 1 : 20);
  if (orderId) buyerOrdersQuery = buyerOrdersQuery.eq("id", orderId);

  const { data: buyerOrders, error: buyerOrdersError } = await buyerOrdersQuery;
  if (buyerOrdersError) throw buyerOrdersError;

  for (const order of (buyerOrders ?? []) as PaidOrder[]) {
    const claimedAt = new Date().toISOString();
    const { data: claimedOrder, error: claimError } = await admin.from("marketplace_orders")
      .update({ buyer_payment_verified_email_claimed_at: claimedAt })
      .eq("id", order.id)
      .eq("payment_status", "paid")
      .is("buyer_payment_verified_email_sent_at", null)
      .or(`buyer_payment_verified_email_claimed_at.is.null,buyer_payment_verified_email_claimed_at.lt.${reclaimBefore}`)
      .select("id")
      .maybeSingle();
    if (claimError) {
      emailFailures += 1;
      console.error(`Could not claim buyer payment-verification email for order ${order.id}`, claimError);
      continue;
    }
    if (!claimedOrder) continue;

    try {
      await sendGmailEmail({
        to: order.buyer_email,
        subject: `Payment verified for order ${order.control_number}`,
        text: `Hello ${order.buyer_name},\n\nYour payment for order ${order.control_number} has been verified. Sellers have been asked to dispatch your available produce. Follow shipping information in Orders and Cart > Buying.\n\nMazaomarket`,
        html: `<p>Hello ${escapeHtml(order.buyer_name)},</p><p>Your payment for order <strong>${escapeHtml(order.control_number)}</strong> has been verified. Sellers have been asked to dispatch your available produce. Follow shipping information in <strong>Orders and Cart → Buying</strong>.</p><p>Mazaomarket</p>`,
      });
      const { error: sentError } = await admin.from("marketplace_orders")
        .update({
          buyer_payment_verified_email_sent_at: new Date().toISOString(),
          buyer_payment_verified_email_claimed_at: null,
        })
        .eq("id", order.id)
        .eq("buyer_payment_verified_email_claimed_at", claimedAt)
        .is("buyer_payment_verified_email_sent_at", null);
      if (sentError) throw sentError;
      sentCount += 1;
    } catch (error) {
      emailFailures += 1;
      console.error(`Payment verification email failed for order ${order.id}`, error);
      const { error: releaseError } = await admin.from("marketplace_orders")
        .update({ buyer_payment_verified_email_claimed_at: null })
        .eq("id", order.id)
        .eq("buyer_payment_verified_email_claimed_at", claimedAt)
        .is("buyer_payment_verified_email_sent_at", null);
      if (releaseError) console.error("Could not release failed payment-verification email claim for retry.", releaseError);
    }
  }

  let dispatchItemsQuery = admin.from("marketplace_order_items")
    .select("id, order_id, seller_id, seller_email, produce_name, weight, unit, seller_amount, currency, order:marketplace_orders!inner(control_number, buyer_name, buyer_phone, delivery_country, delivery_region, delivery_district, delivery_address)")
    .eq("status", "paid")
    .is("dispatch_email_sent_at", null)
    .or(`dispatch_email_claimed_at.is.null,dispatch_email_claimed_at.lt.${reclaimBefore}`)
    .order("created_at")
    .limit(orderId ? 1000 : 20);
  if (orderId) dispatchItemsQuery = dispatchItemsQuery.eq("order_id", orderId);

  const { data: dispatchItems, error: dispatchItemsError } = await dispatchItemsQuery;
  if (dispatchItemsError) throw dispatchItemsError;

  const sellerGroups = new Map<string, DispatchItem[]>();
  for (const item of (dispatchItems ?? []) as DispatchItem[]) {
    const groupKey = JSON.stringify([item.order_id, item.seller_id ?? item.seller_email.toLowerCase(), item.seller_email.toLowerCase()]);
    sellerGroups.set(groupKey, [...(sellerGroups.get(groupKey) ?? []), item]);
  }

  for (const [groupKey, items] of sellerGroups) {
    const claimedAt = new Date().toISOString();
    const itemIds = items.map((item) => item.id);
    const { data: claimedItems, error: claimError } = await admin.from("marketplace_order_items")
      .update({ dispatch_email_claimed_at: claimedAt })
      .in("id", itemIds)
      .eq("status", "paid")
      .is("dispatch_email_sent_at", null)
      .or(`dispatch_email_claimed_at.is.null,dispatch_email_claimed_at.lt.${reclaimBefore}`)
      .select("id");
    if (claimError) {
      emailFailures += 1;
      console.error(`Could not claim seller dispatch email for order and seller ${groupKey}`, claimError);
      continue;
    }

    const claimedIds = new Set((claimedItems ?? []).map((item) => item.id as string));
    if (claimedIds.size !== items.length) {
      if (claimedIds.size > 0) {
        const { error: releaseError } = await admin.from("marketplace_order_items")
          .update({ dispatch_email_claimed_at: null })
          .in("id", [...claimedIds])
          .eq("dispatch_email_claimed_at", claimedAt)
          .is("dispatch_email_sent_at", null);
        if (releaseError) console.error("Could not release partial seller dispatch email claims for retry.", releaseError);
      }
      continue;
    }

    const firstItem = items[0];
    const order = relatedOrder(firstItem);
    const sellerEmail = firstItem.seller_email.trim();
    if (!order || !sellerEmail) {
      emailFailures += 1;
      console.error(`Seller dispatch email is missing order or seller details for ${groupKey}`);
      const { error: releaseError } = await admin.from("marketplace_order_items")
        .update({ dispatch_email_claimed_at: null })
        .in("id", itemIds)
        .eq("dispatch_email_claimed_at", claimedAt)
        .is("dispatch_email_sent_at", null);
      if (releaseError) console.error("Could not release invalid seller dispatch email claims for retry.", releaseError);
      continue;
    }

    const lines = items.map((item) =>
      `- ${item.produce_name} (${item.weight} ${item.unit}) — ${item.currency} ${Number(item.seller_amount).toLocaleString("en-US")}`,
    );
    const payoutTotals = new Map<string, number>();
    for (const item of items) {
      payoutTotals.set(item.currency, (payoutTotals.get(item.currency) ?? 0) + Number(item.seller_amount));
    }
    const payoutSummary = [...payoutTotals.entries()]
      .map(([currency, amount]) => `${currency} ${amount.toLocaleString("en-US")}`)
      .join(" · ");
    const deliveryAddress = uniqueAddressParts([
      order.delivery_address,
      order.delivery_district,
      order.delivery_region,
      order.delivery_country,
    ]).join(", ");

    try {
      await sendGmailEmail({
        to: sellerEmail,
        subject: `Payment verified: dispatch order ${order.control_number}`,
        text: `Payment for order ${order.control_number} is verified. Dispatch all the following produce and record courier tracking in Orders and Cart > Selling:\n${lines.join("\n")}\n\nBuyer: ${order.buyer_name}\nPhone: ${order.buyer_phone ?? ""}\nDelivery: ${deliveryAddress}\nTotal payout (excluding Mazaomarket fee): ${payoutSummary}\n\nThe buyer email is intentionally not included. Sign in at ${publicAppUrl}.`,
        html: `<p>Payment for order <strong>${escapeHtml(order.control_number)}</strong> is verified. Dispatch all the following produce and record courier tracking in <strong>Orders and Cart → Selling</strong>:</p><ul>${items.map((item) => `<li>${escapeHtml(item.produce_name)} (${escapeHtml(String(item.weight))} ${escapeHtml(item.unit)}) — ${escapeHtml(item.currency)} ${Number(item.seller_amount).toLocaleString("en-US")}</li>`).join("")}</ul><p><strong>Buyer:</strong> ${escapeHtml(order.buyer_name)}<br><strong>Phone:</strong> ${escapeHtml(order.buyer_phone ?? "")}<br><strong>Delivery:</strong> ${escapeHtml(deliveryAddress)}</p><p><strong>Total payout (excluding Mazaomarket fee):</strong> ${escapeHtml(payoutSummary)}</p><p>The buyer email is intentionally not included. <a href="${escapeHtml(publicAppUrl)}">Sign in to Mazaomarket</a>.</p>`,
      });
      const { data: sentItems, error: sentError } = await admin.from("marketplace_order_items")
        .update({ dispatch_email_sent_at: new Date().toISOString(), dispatch_email_claimed_at: null })
        .in("id", itemIds)
        .eq("dispatch_email_claimed_at", claimedAt)
        .is("dispatch_email_sent_at", null)
        .select("id");
      if (sentError) throw sentError;
      if ((sentItems ?? []).length !== itemIds.length) {
        throw new Error("The seller dispatch email was sent, but its order-item sent markers were incomplete.");
      }
      sentCount += 1;
    } catch (error) {
      emailFailures += 1;
      console.error(`Dispatch notification failed for order ${order.control_number} and seller ${groupKey}`, error);
      const { error: releaseError } = await admin.from("marketplace_order_items")
        .update({ dispatch_email_claimed_at: null })
        .in("id", itemIds)
        .eq("dispatch_email_claimed_at", claimedAt)
        .is("dispatch_email_sent_at", null);
      if (releaseError) console.error("Could not release failed seller dispatch email claims for retry.", releaseError);
    }
  }

  return { sentCount, emailFailures };
}
