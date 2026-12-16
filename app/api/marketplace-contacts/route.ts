import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";

const MAX_IDS_PER_KIND = 60;
const MAX_TOTAL_IDS = 120;

function readIds(value: unknown) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_IDS_PER_KIND ||
    !value.every((id) => Number.isSafeInteger(id) && Number(id) > 0)) return null;
  return [...new Set(value as number[])];
}

export async function POST(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in to view marketplace contact details." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid marketplace post identifiers." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Enter valid marketplace post identifiers." }, { status: 400 });
  }
  const values = body as Record<string, unknown>;
  const listingIds = readIds(values.listingIds);
  const requestIds = readIds(values.requestIds);
  if (!listingIds || !requestIds || listingIds.length + requestIds.length > MAX_TOTAL_IDS) {
    return NextResponse.json({ error: "Choose up to 120 valid marketplace posts." }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();
    const [{ data: settings, error: settingsError }, { data: subscription, error: subscriptionError }] = await Promise.all([
      admin.from("marketplace_settings")
        .select("marketplace_transactions_disabled, marketplace_contact_details_enabled")
        .eq("id", true)
        .single(),
      admin.from("account_subscriptions")
        .select("id")
        .eq("website_user_id", accountId)
        .eq("status", "active")
        .lte("starts_at", now)
        .gt("expires_at", now)
        .limit(1)
        .maybeSingle(),
    ]);
    if (settingsError || subscriptionError) throw settingsError ?? subscriptionError;
    if (!settings.marketplace_transactions_disabled || !settings.marketplace_contact_details_enabled || !subscription) {
      return NextResponse.json(
        { sellerContacts: {}, buyerContacts: {} },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const [visibleListings, visibleRequests] = await Promise.all([
      listingIds.length
        ? admin.from("market_listing_feed").select("id").in("id", listingIds)
        : Promise.resolve({ data: [], error: null }),
      requestIds.length
        ? admin.from("marketplace_buy_requests").select("id").in("id", requestIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (visibleListings.error || visibleRequests.error) throw visibleListings.error ?? visibleRequests.error;

    const publicListingIds = (visibleListings.data ?? []).map((listing) => Number(listing.id));
    const publicRequestIds = (visibleRequests.data ?? []).map((requestRow) => Number(requestRow.id));
    const [listings, requests] = await Promise.all([
      publicListingIds.length
        ? admin.from("listings")
          .select("id, website_user_id, seller_name, phone")
          .in("id", publicListingIds)
          .eq("status", "approved")
          .eq("is_active", true)
        : Promise.resolve({ data: [], error: null }),
      publicRequestIds.length
        ? admin.from("buy_requests")
          .select("id, website_user_id, buyer_name, phone")
          .in("id", publicRequestIds)
          .eq("status", "approved")
          .eq("is_active", true)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (listings.error || requests.error) throw listings.error ?? requests.error;

    const ownerIds = [...new Set([
      ...(listings.data ?? []).map((listing) => listing.website_user_id).filter((id): id is string => Boolean(id)),
      ...(requests.data ?? []).map((requestRow) => requestRow.website_user_id).filter((id): id is string => Boolean(id)),
    ])];
    const { data: owners, error: ownersError } = ownerIds.length
      ? await admin.from("website_accounts")
        .select("id, marketplace_contact_sharing_consent, is_active")
        .in("id", ownerIds)
      : { data: [], error: null };
    if (ownersError) throw ownersError;
    const consentedOwnerIds = new Set((owners ?? [])
      .filter((owner) => owner.is_active && owner.marketplace_contact_sharing_consent)
      .map((owner) => owner.id));

    const sellerContacts: Record<number, { name: string; phone: string }> = {};
    for (const listing of listings.data ?? []) {
      const name = listing.seller_name?.trim() ?? "";
      const phone = listing.phone?.trim() ?? "";
      if (listing.website_user_id && consentedOwnerIds.has(listing.website_user_id) && name && phone) {
        sellerContacts[Number(listing.id)] = { name, phone };
      }
    }

    const buyerContacts: Record<number, { name: string; phone: string }> = {};
    for (const requestRow of requests.data ?? []) {
      const name = requestRow.buyer_name?.trim() ?? "";
      const phone = requestRow.phone?.trim() ?? "";
      if (requestRow.website_user_id && consentedOwnerIds.has(requestRow.website_user_id) && name && phone) {
        buyerContacts[Number(requestRow.id)] = { name, phone };
      }
    }

    return NextResponse.json(
      { sellerContacts, buyerContacts },
      { headers: { "Cache-Control": "no-store", Vary: "Authorization" } },
    );
  } catch (error) {
    console.error("Could not load subscribed marketplace contact details.", error);
    return NextResponse.json({ error: "Could not load marketplace contact details." }, { status: 503 });
  }
}
