import { NextResponse } from "next/server";

import { isMarketOpenAt, type MarketHoursSchedule } from "@/lib/market-hours";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";
import { isWebsiteAccountTrialActive } from "@/lib/website-subscription-access";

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
    const [
      { data: viewer, error: viewerError },
      { data: settings, error: settingsError },
      { data: subscription, error: subscriptionError },
    ] = await Promise.all([
      admin.from("website_accounts")
        .select("account_type, is_active, subscription_trial_started_at, subscription_trial_expires_at")
        .eq("id", accountId)
        .maybeSingle(),
      admin.from("marketplace_settings")
        .select("marketplace_transactions_disabled, marketplace_contact_details_enabled, market_open_days, market_open_time, market_close_time, market_manually_closed")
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
    if (viewerError || settingsError || subscriptionError) throw viewerError ?? settingsError ?? subscriptionError;
    if (!viewer) return NextResponse.json({ error: "Your account could not be found." }, { status: 404 });
    const schedule: MarketHoursSchedule = {
      openDays: settings.market_open_days,
      openTime: settings.market_open_time.slice(0, 5),
      closeTime: settings.market_close_time.slice(0, 5),
      updatedAt: null,
      manuallyClosed: settings.market_manually_closed,
    };
    if (!viewer.is_active || !settings.marketplace_transactions_disabled || !settings.marketplace_contact_details_enabled ||
      (!subscription && !isWebsiteAccountTrialActive(viewer)) ||
      settings.market_manually_closed || !isMarketOpenAt(schedule)) {
      return NextResponse.json(
        { sellerContacts: {}, buyerContacts: {} },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const [listingsResult, requestsResult] = await Promise.all([
      listingIds.length
        ? admin.from("listings")
          .select("id, website_user_id, available_weight, marketplace_state")
          .in("id", listingIds)
          .eq("status", "approved")
          .eq("is_active", true)
        : Promise.resolve({ data: [], error: null }),
      requestIds.length
        ? admin.from("buy_requests")
          .select("id, website_user_id")
          .in("id", requestIds)
          .eq("status", "approved")
          .eq("is_active", true)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (listingsResult.error || requestsResult.error) throw listingsResult.error ?? requestsResult.error;
    const listings = (listingsResult.data ?? []).filter((listing) =>
      Number(listing.available_weight) > 0 || listing.marketplace_state === "reserved",
    );
    const requests = requestsResult.data ?? [];

    const ownerIds = [...new Set([
      ...listings.map((listing) => listing.website_user_id).filter((id): id is string => Boolean(id)),
      ...requests.map((requestRow) => requestRow.website_user_id).filter((id): id is string => Boolean(id)),
    ])];
    const ownersQuery = ownerIds.length
      ? admin.from("website_accounts")
        .select("id, display_name, account_type, company_name, phone, is_active, subscription_trial_started_at, subscription_trial_expires_at")
        .in("id", ownerIds)
      : Promise.resolve({ data: [], error: null });
    const ownerSubscriptionsQuery = ownerIds.length
      ? admin.from("account_subscriptions")
        .select("website_user_id")
        .in("website_user_id", ownerIds)
        .eq("status", "active")
        .lte("starts_at", now)
        .gt("expires_at", now)
      : Promise.resolve({ data: [], error: null });
    const [{ data: owners, error: ownersError }, { data: ownerSubscriptions, error: ownerSubscriptionsError }] = await Promise.all([
      ownersQuery,
      ownerSubscriptionsQuery,
    ]);
    if (ownersError || ownerSubscriptionsError) throw ownersError ?? ownerSubscriptionsError;
    const sellerOwnerIds = [...new Set(listings.map((listing) => listing.website_user_id).filter((id): id is string => Boolean(id)))];
    const { data: approvedCertificates, error: certificatesError } = sellerOwnerIds.length
      ? await admin.from("website_account_certificates")
        .select("website_user_id")
        .in("website_user_id", sellerOwnerIds)
        .eq("status", "approved")
      : { data: [], error: null };
    if (certificatesError) throw certificatesError;
    const subscribedOwnerIds = new Set((ownerSubscriptions ?? []).map((ownerSubscription) => ownerSubscription.website_user_id));
    const licensedSellerIds = new Set((approvedCertificates ?? []).map((certificate) => certificate.website_user_id));
    const ownerById = new Map((owners ?? [])
      .filter((owner) => owner.is_active && (
        subscribedOwnerIds.has(owner.id) || isWebsiteAccountTrialActive(owner)
      ))
      .map((owner) => [owner.id, owner]));

    const sellerContacts: Record<number, { name: string; phone: string }> = {};
    for (const listing of listings) {
      if (viewer.account_type === "farmer_producer" && listing.website_user_id !== accountId) continue;
      const owner = listing.website_user_id ? ownerById.get(listing.website_user_id) : null;
      if (owner?.account_type !== "farmer_producer" && owner && !licensedSellerIds.has(owner.id)) continue;
      const name = owner?.account_type === "company"
        ? owner.company_name?.trim() || owner.display_name.trim()
        : owner?.display_name.trim() ?? "";
      const phone = owner?.phone?.trim() ?? "";
      if (owner && name && phone) {
        sellerContacts[Number(listing.id)] = { name, phone };
      }
    }

    const buyerContacts: Record<number, { name: string; phone: string }> = {};
    for (const requestRow of requests) {
      const owner = requestRow.website_user_id ? ownerById.get(requestRow.website_user_id) : null;
      if (owner?.account_type === "farmer_producer") continue;
      const name = owner?.account_type === "company"
        ? owner.company_name?.trim() || owner.display_name.trim()
        : owner?.display_name.trim() ?? "";
      const phone = owner?.phone?.trim() ?? "";
      if (owner && name && phone) {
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
