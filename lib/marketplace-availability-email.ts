import "server-only";

import { sendLocalizedEmail } from "@/lib/email-localization";
import { getPublicAppUrl } from "@/lib/public-app-url";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

type AvailabilityItem = {
  id: string;
  order_id: string;
  seller_id: string | null;
  seller_email: string;
  produce_name: string;
  weight: number | string;
  unit: string;
  total_price: number | string;
  currency: string;
  order: { control_number: string; seller_response_deadline: string } | { control_number: string; seller_response_deadline: string }[] | null;
};

function getSellerSignInUrl() {
  const url = getPublicAppUrl();
  url.searchParams.set("signin", "1");
  url.searchParams.set("returnTo", "orders");
  return url.toString();
}

export async function sendPendingSellerAvailabilityEmails(orderId?: string) {
  const admin = createSupabaseAdminClient();
  const now = new Date();
  const reclaimBefore = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
  const signInUrl = getSellerSignInUrl();

  let itemsQuery = admin.from("marketplace_order_items")
    .select("id, order_id, seller_id, seller_email, produce_name, weight, unit, total_price, currency, order:marketplace_orders!inner(control_number, seller_response_deadline)")
    .eq("status", "awaiting_seller")
    .is("availability_email_sent_at", null)
    .or(`availability_email_claimed_at.is.null,availability_email_claimed_at.lt.${reclaimBefore}`)
    .order("created_at")
    .limit(orderId ? 1000 : 20);
  if (orderId) itemsQuery = itemsQuery.eq("order_id", orderId);

  const { data: pendingItems, error: pendingItemsError } = await itemsQuery;
  if (pendingItemsError) throw pendingItemsError;

  const sellerGroups = new Map<string, AvailabilityItem[]>();
  for (const item of (pendingItems ?? []) as AvailabilityItem[]) {
    const groupKey = `${item.order_id}:${item.seller_id ?? item.seller_email.toLowerCase()}`;
    sellerGroups.set(groupKey, [...(sellerGroups.get(groupKey) ?? []), item]);
  }

  let sentCount = 0;
  let emailFailures = 0;
  for (const [sellerId, sellerItems] of sellerGroups) {
    const claimedAt = new Date().toISOString();
    const { data: claimedRows, error: claimError } = await admin.from("marketplace_order_items")
      .update({ availability_email_claimed_at: claimedAt })
      .in("id", sellerItems.map((item) => item.id))
      .eq("status", "awaiting_seller")
      .is("availability_email_sent_at", null)
      .or(`availability_email_claimed_at.is.null,availability_email_claimed_at.lt.${reclaimBefore}`)
      .select("id");
    if (claimError) {
      emailFailures += 1;
      console.error(`Could not claim seller availability email for ${sellerId}`, claimError);
      continue;
    }

    const claimedIds = new Set((claimedRows ?? []).map((item) => item.id as string));
    const claimedSellerItems = sellerItems.filter((item) => claimedIds.has(item.id));
    if (!claimedSellerItems.length) continue;

    const firstItem = claimedSellerItems[0];
    const order = Array.isArray(firstItem.order) ? firstItem.order[0] : firstItem.order;
    const responseDeadline = order?.seller_response_deadline
      ? new Date(order.seller_response_deadline).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })
      : "—";
    const orderItemsText = claimedSellerItems.map((item) =>
      `- ${item.produce_name}: ${item.weight} ${item.unit} - ${item.currency} ${Number(item.total_price).toLocaleString("en-US")}`,
    ).join("\n");
    const itemIds = claimedSellerItems.map((item) => item.id);

    try {
      await sendLocalizedEmail(admin, {
        to: firstItem.seller_email,
        templateKey: "seller_availability",
        values: {
          responseDeadline,
          orderNumber: order?.control_number ?? "New order",
          orderItems: orderItemsText,
          signInUrl,
        },
      });

      const { error: sentUpdateError } = await admin.from("marketplace_order_items")
        .update({ availability_email_sent_at: new Date().toISOString(), availability_email_claimed_at: null })
        .in("id", itemIds)
        .eq("availability_email_claimed_at", claimedAt)
        .is("availability_email_sent_at", null);
      if (sentUpdateError) throw sentUpdateError;
      sentCount += 1;
    } catch (error) {
      emailFailures += 1;
      console.error(`Seller availability notification failed for order ${order?.control_number ?? "unknown"} and seller ${sellerId}`, error);
      const { error: releaseError } = await admin.from("marketplace_order_items")
        .update({ availability_email_claimed_at: null })
        .in("id", itemIds)
        .eq("availability_email_claimed_at", claimedAt)
        .is("availability_email_sent_at", null);
      if (releaseError) console.error("Could not release failed seller availability email claims for retry.", releaseError);
    }
  }

  return { sentCount, emailFailures };
}
