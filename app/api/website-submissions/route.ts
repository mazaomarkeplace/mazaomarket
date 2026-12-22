import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";
import { calculateListingPrice, type ListingCurrency } from "@/lib/listing-pricing";
import { convertWeight, isWeightUnit, normalizeWeight } from "@/lib/weight-units";

type WebsiteSellerProfile = {
  display_name: string;
  account_type: "individual_trader" | "farmer_producer" | "company";
  company_name: string | null;
  email: string;
  phone: string | null;
  delivery_country: string | null;
  delivery_region: string | null;
  delivery_district: string | null;
  delivery_address: string | null;
};

type ListingLocation = {
  country: string;
  region: string;
  district: string;
  street: string;
};

function text(values: Record<string, unknown>, key: string, maxLength = 500) {
  const value = typeof values[key] === "string" ? values[key].trim() : "";
  return value && value.length <= maxLength ? value : null;
}

function positiveNumber(values: Record<string, unknown>, key: string) {
  const value = Number(values[key]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseEstimatedDeliveryDaysChoice(value: unknown): 1 | 2 | 3 | null {
  if (value == null || value === "") return 1;
  if (value === 1 || value === "1") return 1;
  if (value === 2 || value === "2") return 2;
  if (value === 3 || value === "3") return 3;
  return null;
}

function validEmail(value: string | null) {
  return Boolean(value && value.length <= 254 && /^\S+@\S+\.\S+$/.test(value));
}

function getPendingSubmissionRequirements(kind: "seller" | "buyer", sellerLicenceRequired: boolean, hasApprovedSellerLicence: boolean, hasActiveSubscription: boolean, sellerLicenceLabel: string) {
  return [
    ...(kind === "seller" && sellerLicenceRequired && !hasApprovedSellerLicence ? [`approved ${sellerLicenceLabel}`] : []),
    ...(!hasActiveSubscription ? ["active account subscription"] : []),
  ];
}

async function readOwnedRows(admin: ReturnType<typeof createSupabaseAdminClient>, table: "listings" | "buy_requests", accountId: string) {
  const { data, error } = await admin.from(table).select("*")
    .eq("website_user_id", accountId)
    .in("status", ["pending", "rejected"])
    .order("created_at", { ascending: false });
  if (error) throw error;
  return Promise.all((data ?? []).map(async (row) => {
    const [signedImage, signedGallery] = await Promise.all([
      row.image_path ? admin.storage.from("produce-images").createSignedUrl(row.image_path, 3600) : Promise.resolve({ data: null, error: null }),
      Array.isArray(row.image_gallery_paths)
        ? Promise.all(row.image_gallery_paths.map((path: string) => admin.storage.from("produce-images").createSignedUrl(path, 3600)))
        : Promise.resolve([]),
    ]);
    if (signedImage.error) throw signedImage.error;
    const galleryError = signedGallery.find((result) => result.error)?.error;
    if (galleryError) throw galleryError;
    return {
      ...row,
      signed_image_url: signedImage.data?.signedUrl ?? "",
      signed_image_gallery_urls: signedGallery.map((result) => result.data?.signedUrl ?? ""),
    };
  }));
}

async function readOwnedMarketRows(admin: ReturnType<typeof createSupabaseAdminClient>, table: "listings" | "buy_requests", accountId: string) {
  if (table === "listings") {
    const { data, error } = await admin.from("listings")
      .select("id, produce_name, color, comment, other_details, weight, available_weight, minimum_purchase_weight, minimum_purchase_unit, estimated_delivery_days, unit, seller_price, platform_fee_rate, platform_fee_amount, price, currency, country, region, district, street, image_path, image_gallery_paths, marketplace_state")
      .eq("website_user_id", accountId)
      .eq("status", "approved")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const listings = data ?? [];
    if (listings.length === 0) return [];
    const listingIds = listings.map((listing) => listing.id);
    const imagePaths = [...new Set(listings.flatMap((listing) => [
      ...(listing.image_path ? [listing.image_path] : []),
      ...(Array.isArray(listing.image_gallery_paths) ? listing.image_gallery_paths : []),
    ]))];
    const [cartResult, orderResult, signedImagesResult] = await Promise.all([
      admin.from("marketplace_cart_items").select("listing_id").in("listing_id", listingIds),
      admin.from("marketplace_order_items").select("listing_id, status").in("listing_id", listingIds)
        .in("status", ["awaiting_seller", "awaiting_payment", "payment_submitted", "paid", "shipped", "delivered", "disputed", "payout_due", "refund_due"]),
      imagePaths.length ? admin.storage.from("produce-images").createSignedUrls(imagePaths, 3600) : Promise.resolve(null),
    ]);
    if (cartResult.error) throw cartResult.error;
    if (orderResult.error) throw orderResult.error;
    if (signedImagesResult?.error) throw signedImagesResult.error;
    const signedImageError = signedImagesResult?.data?.find((image) => image.error)?.error;
    if (signedImageError) throw new Error("Could not prepare listing images.");
    const cartListingIds = new Set((cartResult.data ?? []).map((item) => item.listing_id));
    const orderedListingIds = new Set((orderResult.data ?? []).map((item) => item.listing_id));
    const signedImageUrls = new Map((signedImagesResult?.data ?? []).map((image) => [image.path, image.signedUrl ?? ""]));
    return listings.map((row) => {
      const inCart = cartListingIds.has(row.id);
      const hasOrder = orderedListingIds.has(row.id);
      const canManage = row.marketplace_state === "available" && !inCart && !hasOrder;
      const manageBlockReason = row.marketplace_state !== "available"
        ? "This product is reserved or unavailable."
        : inCart
          ? "This product is in a buyer's cart."
          : hasOrder
            ? "This product is linked to an order."
            : null;
      return {
        ...row,
        minimum_purchase_weight: Number(row.available_weight) > 0
          ? Math.min(Number(row.minimum_purchase_weight), convertWeight(Number(row.available_weight), row.unit, row.minimum_purchase_unit ?? row.unit))
          : row.minimum_purchase_weight,
        can_manage: canManage,
        manage_block_reason: manageBlockReason,
        signed_image_url: row.image_path ? signedImageUrls.get(row.image_path) ?? "" : "",
        signed_image_gallery_urls: Array.isArray(row.image_gallery_paths)
          ? row.image_gallery_paths.map((path: string) => signedImageUrls.get(path) ?? "")
          : [],
      };
    });
  }
  const { data, error } = await admin.from("buy_requests")
    .select("id, produce_name, weight, unit, color, shape, quality, offer, currency, location, is_active")
    .eq("website_user_id", accountId)
    .eq("status", "approved")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const requests = data ?? [];
  if (requests.length === 0) return [];

  const { data: threads, error: threadError } = await admin.from("marketplace_private_offer_threads")
    .select("id, request_id")
    .in("request_id", requests.map((request) => request.id));
  if (threadError) throw threadError;
  const requestIdsWithThreads = new Set((threads ?? []).map((thread) => thread.request_id));
  const threadIds = (threads ?? []).map((thread) => thread.id);
  const { data: offers, error: offerError } = threadIds.length
    ? await admin.from("marketplace_private_offers").select("id, thread_id").in("thread_id", threadIds)
    : { data: [], error: null };
  if (offerError) throw offerError;
  const offerIds = (offers ?? []).map((offer) => offer.id);
  const { data: orderItems, error: orderItemError } = offerIds.length
    ? await admin.from("marketplace_order_items").select("private_offer_id").in("private_offer_id", offerIds).eq("status", "payout_paid")
    : { data: [], error: null };
  if (orderItemError) throw orderItemError;

  const requestIdByThreadId = new Map((threads ?? []).map((thread) => [thread.id, thread.request_id]));
  const requestIdByOfferId = new Map<string, number>();
  for (const offer of offers ?? []) {
    const requestId = requestIdByThreadId.get(offer.thread_id);
    if (requestId !== undefined) requestIdByOfferId.set(offer.id, requestId);
  }
  const fulfilledRequestIds = new Set<number>();
  for (const item of orderItems ?? []) {
    if (!item.private_offer_id) continue;
    const requestId = requestIdByOfferId.get(item.private_offer_id);
    if (requestId !== undefined) fulfilledRequestIds.add(requestId);
  }
  return requests.filter((request) => !fulfilledRequestIds.has(request.id)).map((request) => ({
    ...request,
    marketplace_status: request.is_active ? "available" : "temporarily_unavailable",
    can_manage: !requestIdsWithThreads.has(request.id),
    manage_block_reason: requestIdsWithThreads.has(request.id)
      ? "A seller has already started a private offer for this request."
      : null,
  }));
}

export async function GET(request: Request) {
  try {
    const accountId = await getWebsiteAccountId(request);
    if (!accountId) return NextResponse.json({ error: "Sign in to view your submissions." }, { status: 401 });
    const admin = createSupabaseAdminClient();
    const marketPanel = new URL(request.url).searchParams.get("market");
    if (marketPanel === "selling" || marketPanel === "buying") {
      const marketRows = await readOwnedMarketRows(admin, marketPanel === "selling" ? "listings" : "buy_requests", accountId);
      return NextResponse.json(
        marketPanel === "selling" ? { marketSellers: marketRows } : { marketBuyers: marketRows },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (marketPanel !== null) return NextResponse.json({ error: "Choose selling or buying items." }, { status: 400 });
    const [sellers, buyers, marketSellers, marketBuyers] = await Promise.all([
      readOwnedRows(admin, "listings", accountId),
      readOwnedRows(admin, "buy_requests", accountId),
      readOwnedMarketRows(admin, "listings", accountId),
      readOwnedMarketRows(admin, "buy_requests", accountId),
    ]);
    const hasPendingSubmissions = sellers.some((item) => item.status === "pending") || buyers.some((item) => item.status === "pending");
    let autoPublishSubmissions = false;
    let sellerLicenceRequired = true;
    let sellerLicenceLabel = "trader licence";
    let hasApprovedSellerLicence = false;
    let hasActiveSubscription = false;
    if (hasPendingSubmissions) {
      const [postingSettingsResult, accountResult] = await Promise.all([
        admin.from("marketplace_settings").select("auto_publish_submissions").eq("id", true).single(),
        admin.from("website_accounts").select("account_type").eq("id", accountId).single(),
      ]);
      if (postingSettingsResult.error || accountResult.error) throw postingSettingsResult.error ?? accountResult.error;
      const postingSettings = postingSettingsResult.data;
      autoPublishSubmissions = postingSettings.auto_publish_submissions;
      sellerLicenceRequired = accountResult.data.account_type !== "farmer_producer";
      sellerLicenceLabel = accountResult.data.account_type === "company" ? "business licence" : "trader licence";
      if (autoPublishSubmissions) {
        const now = new Date().toISOString();
        const [licenceResult, subscriptionResult] = await Promise.all([
          admin.from("website_account_certificates")
            .select("id", { count: "exact", head: true })
            .eq("website_user_id", accountId)
            .eq("status", "approved"),
          admin.from("account_subscriptions")
            .select("id")
            .eq("website_user_id", accountId)
            .eq("status", "active")
            .lte("starts_at", now)
            .gt("expires_at", now)
            .limit(1)
            .maybeSingle(),
        ]);
        if (licenceResult.error || subscriptionResult.error) throw licenceResult.error ?? subscriptionResult.error;
        hasApprovedSellerLicence = Boolean(licenceResult.count);
        hasActiveSubscription = Boolean(subscriptionResult.data);
      }
    }
    const withPendingReason = (rows: typeof sellers, kind: "seller" | "buyer") => rows.map((item) => {
      if (item.status !== "pending") return item;
      if (!autoPublishSubmissions) return { ...item, pending_reason: "Your submission is waiting for admin review." };
      const requirements = getPendingSubmissionRequirements(kind, sellerLicenceRequired, hasApprovedSellerLicence, hasActiveSubscription, sellerLicenceLabel);
      return {
        ...item,
        pending_reason: requirements.length
          ? `To publish automatically, you still need: ${requirements.join(", ")}.`
          : "All account requirements are met. This submission will publish automatically.",
      };
    });
    return NextResponse.json({
      sellers: withPendingReason(sellers, "seller"),
      buyers: withPendingReason(buyers, "buyer"),
      marketSellers,
      marketBuyers,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load website account submissions.", error);
    return NextResponse.json({ error: "Could not load your submissions." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await request.formData();
      const rawValues = form.get("values");
      body = {
        kind: form.get("kind"),
        id: form.get("id"),
        imageData: form.get("imageData"),
        values: typeof rawValues === "string" ? JSON.parse(rawValues) : null,
      };
    } else {
      const parsed: unknown = await request.json();
      if (typeof parsed !== "object" || parsed === null) throw new Error("Invalid request");
      body = parsed as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json({ error: "Invalid submission details." }, { status: 400 });
  }

  const kind = body.kind === "seller" || body.kind === "buyer" ? body.kind : null;
  const values = typeof body.values === "object" && body.values !== null ? body.values as Record<string, unknown> : null;
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in again before submitting." }, { status: 401 });
  if (!kind || !values) return NextResponse.json({ error: "Invalid submission details." }, { status: 400 });

  const table = kind === "seller" ? "listings" : "buy_requests";
  const admin = createSupabaseAdminClient();
  let sellerProfile: WebsiteSellerProfile | null = null;
  if (kind === "buyer") {
    const { data: account, error } = await admin.from("website_accounts")
      .select("account_type")
      .eq("id", accountId)
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Could not verify your account type." }, { status: 503 });
    if (!account) return NextResponse.json({ error: "Your account could not be found." }, { status: 404 });
    if (account.account_type === "farmer_producer") {
      return NextResponse.json(
        { error: "Farmer/Producer accounts can sell produce and send private offers, but cannot post buying requests." },
        { status: 403 },
      );
    }
  }
  if (kind === "seller") {
    const { data, error } = await admin.from("website_accounts")
      .select("display_name, account_type, company_name, email, phone, delivery_country, delivery_region, delivery_district, delivery_address")
      .eq("id", accountId)
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Could not load your account details." }, { status: 503 });
    if (!data) return NextResponse.json({ error: "Your seller account could not be found." }, { status: 404 });
    sellerProfile = {
      display_name: data.display_name,
      account_type: data.account_type,
      company_name: data.company_name,
      email: data.email,
      phone: data.phone,
      delivery_country: data.delivery_country,
      delivery_region: data.delivery_region,
      delivery_district: data.delivery_district,
      delivery_address: data.delivery_address,
    };
  }
  const { data: postingSettings, error: postingSettingsError } = await admin.from("marketplace_settings")
    .select("auto_publish_submissions")
    .eq("id", true)
    .single();
  if (postingSettingsError) {
    return NextResponse.json({ error: "Could not verify marketplace posting settings." }, { status: 503 });
  }
  const autoPublishSubmissions = postingSettings.auto_publish_submissions;
  const sellerLicenceRequired = sellerProfile?.account_type !== "farmer_producer";
  const sellerLicenceLabel = sellerProfile?.account_type === "company" ? "business licence" : "trader licence";
  if (text(values, "currency", 3) === "USD") {
    const { data: currencySettings, error } = await admin.from("marketplace_settings")
      .select("usd_enabled")
      .eq("id", true)
      .single();
    if (error) return NextResponse.json({ error: "Could not verify marketplace currency settings." }, { status: 503 });
    if (!currencySettings.usd_enabled) {
      return NextResponse.json({ error: "USD is disabled. Select TSh to submit." }, { status: 400 });
    }
  }
  let hasApprovedSellerLicence = false;
  if (kind === "seller" && sellerLicenceRequired) {
    const { count, error } = await admin.from("website_account_certificates")
      .select("id", { count: "exact", head: true })
      .eq("website_user_id", accountId)
      .eq("status", "approved");
    if (error) return NextResponse.json({ error: "Could not verify your seller licence." }, { status: 503 });
    hasApprovedSellerLicence = Boolean(count);
    if (!hasApprovedSellerLicence && !autoPublishSubmissions) {
      return NextResponse.json({ error: `An approved ${sellerLicenceLabel} is required before listing produce.` }, { status: 403 });
    }
  }
  let hasActiveSubscription = false;
  if (autoPublishSubmissions) {
    const now = new Date().toISOString();
    const { data: activeSubscription, error } = await admin.from("account_subscriptions")
      .select("id")
      .eq("website_user_id", accountId)
      .eq("status", "active")
      .lte("starts_at", now)
      .gt("expires_at", now)
      .limit(1)
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Could not verify your account subscription." }, { status: 503 });
    hasActiveSubscription = Boolean(activeSubscription);
  }
  const pendingRequirements = getPendingSubmissionRequirements(kind, sellerLicenceRequired, hasApprovedSellerLicence, hasActiveSubscription, sellerLicenceLabel);
  const id = Number(body.id);
  const editing = Number.isSafeInteger(id) && id > 0;
  const { data: draft, error: draftError } = await admin.from("website_account_drafts")
    .select("image_path, image_gallery_paths")
    .eq("website_user_id", accountId)
    .eq("kind", kind)
    .maybeSingle();
  if (draftError) return NextResponse.json({ error: "Could not load your saved draft." }, { status: 503 });
  let existing: { id: number; image_path: string | null; image_gallery_paths: string[]; platform_fee_rate: number | null } | null = null;

  if (editing) {
    if (kind === "seller") {
      const { data, error } = await admin.from("listings").select("id, image_path, image_gallery_paths, platform_fee_rate, status")
        .eq("id", id).eq("website_user_id", accountId).maybeSingle();
      if (error) return NextResponse.json({ error: "Could not load that submission." }, { status: 503 });
      if (!data || !["pending", "rejected"].includes(data.status)) {
        return NextResponse.json({ error: "That submission can no longer be edited." }, { status: 404 });
      }
      existing = { id: data.id, image_path: data.image_path, image_gallery_paths: Array.isArray(data.image_gallery_paths) ? data.image_gallery_paths : [], platform_fee_rate: Number(data.platform_fee_rate) };
    } else {
      const { data, error } = await admin.from("buy_requests").select("id, status")
        .eq("id", id).eq("website_user_id", accountId).maybeSingle();
      if (error) return NextResponse.json({ error: "Could not load that submission." }, { status: 503 });
      if (!data || !["pending", "rejected"].includes(data.status)) {
        return NextResponse.json({ error: "That submission can no longer be edited." }, { status: 404 });
      }
      existing = { id: data.id, image_path: null, image_gallery_paths: [], platform_fee_rate: null };
    }
  }

  const common = {
    user_id: null,
    website_user_id: accountId,
    status: "pending",
    review_message: null,
    reviewed_by: null,
    reviewed_at: null,
  };
  let rowValues: Record<string, unknown>;
  let imagePath = existing?.image_path ?? null;
  let uploadedPath: string | null = null;
  const uploadedGalleryPaths: string[] = [];

  if (kind === "seller") {
    const produceName = text(values, "produce_name", 120);
    const color = text(values, "color", 60);
    const comment = text(values, "comment", 100);
    const otherDetailsValue = values.other_details;
    const otherDetails = typeof otherDetailsValue === "string" ? otherDetailsValue.trim() : "";
    if ((typeof values.color === "string" && values.color.length > 60) ||
      (typeof values.comment === "string" && (values.comment.length > 100 || /[\r\n]/.test(values.comment))) ||
      (otherDetailsValue !== undefined && typeof otherDetailsValue !== "string") ||
      otherDetails.length > 500) {
      return NextResponse.json({ error: "Color must be 60 characters or fewer, Grade must be one line of up to 100 characters, and Other details must be 500 characters or fewer." }, { status: 400 });
    }
    const weightInput = positiveNumber(values, "weight");
    const minimumPurchaseWeightInput = positiveNumber(values, "minimum_purchase_weight");
    const unitInput = text(values, "unit", 10);
    const minimumPurchaseUnitInput = values.minimum_purchase_unit == null
      ? unitInput
      : text(values, "minimum_purchase_unit", 10);
    const estimatedDeliveryDaysValue = values.estimated_delivery_days;
    const estimatedDeliveryDaysChoice = parseEstimatedDeliveryDaysChoice(estimatedDeliveryDaysValue);
    const normalizedWeight = weightInput !== null && isWeightUnit(unitInput) ? normalizeWeight(weightInput, unitInput) : null;
    const normalizedMinimumPurchase = minimumPurchaseWeightInput !== null && isWeightUnit(minimumPurchaseUnitInput)
      ? normalizeWeight(minimumPurchaseWeightInput, minimumPurchaseUnitInput)
      : null;
    const weight = normalizedWeight?.value ?? null;
    const minimumPurchaseWeight = normalizedMinimumPurchase?.value ?? null;
    const unit = normalizedWeight?.unit ?? unitInput;
    const minimumPurchaseUnit = normalizedMinimumPurchase?.unit ?? minimumPurchaseUnitInput;
    const minimumPurchaseInStockUnit = normalizedMinimumPurchase && normalizedWeight
      ? convertWeight(normalizedMinimumPurchase.value, normalizedMinimumPurchase.unit, normalizedWeight.unit)
      : null;
    const sellerPrice = positiveNumber(values, "price");
    const currency = text(values, "currency", 3);
    const sellerName = sellerProfile?.account_type === "company"
      ? sellerProfile.company_name?.trim() ?? ""
      : sellerProfile?.display_name.trim() ?? "";
    const country = sellerProfile?.delivery_country?.trim() ?? "";
    const region = sellerProfile?.delivery_region?.trim() ?? "";
    const district = sellerProfile?.delivery_district?.trim() ?? "";
    const street = sellerProfile?.delivery_address?.trim() ?? "";
    const email = sellerProfile?.email.trim() ?? "";
    const phone = sellerProfile?.phone?.trim() ?? "";
    if (!produceName || !weight || !minimumPurchaseWeight || minimumPurchaseInStockUnit === null ||
      minimumPurchaseInStockUnit > weight || !isWeightUnit(unit) || !isWeightUnit(minimumPurchaseUnit) ||
      estimatedDeliveryDaysChoice === null ||
      !sellerPrice || !["TZS", "USD"].includes(currency ?? "") ||
      !sellerName || sellerName.length > 250 || !country || country.length > 100 ||
      !region || region.length > 100 || !district || district.length > 100 ||
      !street || street.length > 300 || !validEmail(email) || !phone || phone.length > 40) {
      return NextResponse.json({ error: "Complete your account location and contact details before submitting a listing." }, { status: 400 });
    }
    let feeRate = existing?.platform_fee_rate;
    if (feeRate == null) {
      const { data: settings, error } = await admin.from("marketplace_settings")
        .select("listing_fee_rate")
        .eq("id", true)
        .single();
      if (error || !settings || !Number.isFinite(Number(settings.listing_fee_rate))) {
        return NextResponse.json({ error: "Could not load the current produce listing fee." }, { status: 503 });
      }
      feeRate = Number(settings.listing_fee_rate);
    }
    const pricing = calculateListingPrice(sellerPrice, currency as ListingCurrency, feeRate);
    const requestedGalleryPaths = values.image_gallery_paths;
    const retainedGalleryPaths = Array.isArray(requestedGalleryPaths)
      ? requestedGalleryPaths
      : existing?.image_gallery_paths.length
        ? existing.image_gallery_paths
        : draft?.image_gallery_paths ?? [];
    if (!Array.isArray(retainedGalleryPaths) || retainedGalleryPaths.length > 2 ||
      !retainedGalleryPaths.every((path) => typeof path === "string" && path.startsWith(`${accountId}/`) && !path.includes("..")) ||
      new Set(retainedGalleryPaths).size !== retainedGalleryPaths.length) {
      return NextResponse.json({ error: "Choose up to two valid additional product photos." }, { status: 400 });
    }
    let galleryImageData: unknown = body.imageGalleryData ?? [];
    if (typeof galleryImageData === "string") {
      try {
        galleryImageData = galleryImageData ? JSON.parse(galleryImageData) : [];
      } catch {
        return NextResponse.json({ error: "The additional photo data is invalid." }, { status: 400 });
      }
    }
    if (!Array.isArray(galleryImageData) || galleryImageData.length + retainedGalleryPaths.length > 2 ||
      !galleryImageData.every((image) => typeof image === "string")) {
      return NextResponse.json({ error: "A listing can have no more than two additional photos." }, { status: 400 });
    }
    const imageData = typeof body.imageData === "string" ? body.imageData : "";
    if (imageData) {
      const match = /^data:image\/jpeg;base64,([A-Za-z\d+/=]+)$/.exec(imageData);
      if (!match || match[1].length > 7_000_000) {
        return NextResponse.json({ error: "Choose a PNG or JPG photo under 5 MB." }, { status: 400 });
      }
      const image = Buffer.from(match[1], "base64");
      if (image.length > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "Choose a PNG or JPG photo under 5 MB." }, { status: 400 });
      }
      uploadedPath = `${accountId}/${randomUUID()}.jpg`;
      const { error } = await admin.storage.from("produce-images").upload(uploadedPath, image, { contentType: "image/jpeg" });
      if (error) {
        return NextResponse.json({ error: "The photo could not be uploaded." }, { status: 503 });
      }
      imagePath = uploadedPath;
    } else if (draft?.image_path) imagePath = draft.image_path;
    if (!imagePath) {
      return NextResponse.json({ error: "Choose a product photo before submitting." }, { status: 400 });
    }
    const galleryPaths = [...retainedGalleryPaths];
    for (const rawImage of galleryImageData as string[]) {
      const match = /^data:image\/jpeg;base64,([A-Za-z\d+/=]+)$/.exec(rawImage);
      if (!match || match[1].length > 7_000_000) {
        if (uploadedPath) await admin.storage.from("produce-images").remove([uploadedPath]);
        return NextResponse.json({ error: "Choose PNG or JPG additional photos under 5 MB each." }, { status: 400 });
      }
      const image = Buffer.from(match[1], "base64");
      if (image.length > 5 * 1024 * 1024) {
        if (uploadedPath) await admin.storage.from("produce-images").remove([uploadedPath]);
        return NextResponse.json({ error: "Choose PNG or JPG additional photos under 5 MB each." }, { status: 400 });
      }
      const galleryPath = `${accountId}/${randomUUID()}.jpg`;
      const { error } = await admin.storage.from("produce-images").upload(galleryPath, image, { contentType: "image/jpeg" });
      if (error) {
        if (uploadedGalleryPaths.length) await admin.storage.from("produce-images").remove(uploadedGalleryPaths);
        if (uploadedPath) await admin.storage.from("produce-images").remove([uploadedPath]);
        return NextResponse.json({ error: "An additional photo could not be uploaded." }, { status: 503 });
      }
      uploadedGalleryPaths.push(galleryPath);
      galleryPaths.push(galleryPath);
    }
    rowValues = {
      ...common, produce_name: produceName, color, comment, other_details: otherDetails || null, listing_type: "single", weight,
      available_weight: weight, minimum_purchase_weight: minimumPurchaseWeight, minimum_purchase_unit: minimumPurchaseUnit, estimated_delivery_days: estimatedDeliveryDaysChoice, unit,
      smallest_package_weight: null, largest_package_weight: null,
      package_weight_unit: null, seller_price: pricing.sellerPrice,
      platform_fee_rate: pricing.platformFeeRate, platform_fee_amount: pricing.platformFeeAmount,
      price: pricing.marketPrice, currency, seller_name: sellerName,
      country, region, district, street, email, phone, image_path: imagePath, image_gallery_paths: galleryPaths,
    };
  } else {
    const produceName = text(values, "produce_name", 120);
    const weightInput = text(values, "weight", 80);
    const unitInput = text(values, "unit", 10);
    const numericWeight = weightInput === null ? Number.NaN : Number(weightInput);
    const normalizedWeight = Number.isFinite(numericWeight) && numericWeight > 0 && isWeightUnit(unitInput)
      ? normalizeWeight(numericWeight, unitInput)
      : null;
    const weight = normalizedWeight ? String(normalizedWeight.value) : weightInput;
    const unit = normalizedWeight?.unit ?? unitInput;
    const offer = positiveNumber(values, "offer");
    const currency = text(values, "currency", 3);
    const buyerName = text(values, "buyer_name", 120);
    const location = text(values, "location", 200);
    const email = text(values, "email", 254);
    const phone = text(values, "phone", 40);
    const optionalVariety = typeof values.color === "string" ? values.color.trim() : "";
    const optionalGrade = typeof values.quality === "string" ? values.quality.trim() : "";
    const shape = typeof values.shape === "string" ? values.shape.trim() : values.shape == null ? "" : null;
    const quality = optionalGrade || "Not specified";
    if (!produceName || !weight || !isWeightUnit(unit) ||
      shape === null || shape.length > 200 ||
      optionalVariety.length > 100 || optionalGrade.length > 200 ||
      !offer || !["TZS", "USD"].includes(currency ?? "") || !buyerName || !location || !validEmail(email) || !phone) {
      return NextResponse.json({ error: "Check the buyer request details and try again." }, { status: 400 });
    }
    const color = optionalVariety;
    rowValues = {
      ...common, produce_name: produceName, weight, unit, color, shape, quality, offer, currency,
      buyer_name: buyerName, location, email, phone,
    };
  }

  const result = editing
    ? await admin.from(table).update(rowValues).eq("id", id).eq("website_user_id", accountId).in("status", ["pending", "rejected"]).select("id, status").maybeSingle()
    : await admin.from(table).insert(rowValues).select("id, status").single();
  if (result.error || !result.data) {
    if (uploadedPath) await admin.storage.from("produce-images").remove([uploadedPath]);
    if (uploadedGalleryPaths.length) await admin.storage.from("produce-images").remove(uploadedGalleryPaths);
    return NextResponse.json({ error: "The submission could not be saved." }, { status: 503 });
  }
  if (kind === "seller" && existing?.image_path && existing.image_path !== imagePath) {
    await admin.storage.from("produce-images").remove([existing.image_path]);
  }
  if (kind === "seller" && existing) {
    const retained = new Set(rowValues.image_gallery_paths as string[]);
    const removed = existing.image_gallery_paths.filter((path) => !retained.has(path));
    if (removed.length) await admin.storage.from("produce-images").remove(removed);
  }
  if (kind === "seller" && draft?.image_path && draft.image_path !== imagePath) {
    await admin.storage.from("produce-images").remove([draft.image_path]);
  }
  if (kind === "seller") {
    const retained = new Set(rowValues.image_gallery_paths as string[]);
    const unusedDraftPaths = (draft?.image_gallery_paths ?? []).filter((path: string) => path.startsWith(`${accountId}/drafts/seller/`) && !retained.has(path));
    if (unusedDraftPaths.length) await admin.storage.from("produce-images").remove(unusedDraftPaths);
  }
  await admin.from("website_account_drafts").delete()
    .eq("website_user_id", accountId)
    .eq("kind", kind);
  const { data: savedSubmission, error: savedSubmissionError } = await admin.from(table)
    .select("status")
    .eq("id", result.data.id)
    .single();
  if (savedSubmissionError) {
    return NextResponse.json({
      error: "The submission was saved, but its publishing status could not be confirmed. Refresh your submissions before trying again.",
      id: result.data.id,
    }, { status: 503 });
  }
  return NextResponse.json({
    id: result.data.id,
    status: savedSubmission.status,
    pendingRequirements: savedSubmission.status === "pending" && autoPublishSubmissions ? pendingRequirements : [],
  }, { status: editing ? 200 : 201 });
}

async function readManagementRequest(request: Request) {
  let values: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) throw new Error("Invalid request");
    values = body as Record<string, unknown>;
  } catch {
    return { response: NextResponse.json({ error: "Invalid submission details." }, { status: 400 }) };
  }

  const accountId = await getWebsiteAccountId(request);
  const kind: "seller" | "buyer" | null = values.kind === "seller" || values.kind === "buyer" ? values.kind : null;
  const id = Number(values.id);
  if (!accountId) return { response: NextResponse.json({ error: "Sign in again before managing your post." }, { status: 401 }) };
  if (!kind || !Number.isSafeInteger(id) || id < 1) {
    return { response: NextResponse.json({ error: "Invalid submission details." }, { status: 400 }) };
  }
  return { accountId, kind, id, values };
}

async function manageMarketplacePost(
  accountId: string,
  kind: "seller" | "buyer",
  id: number,
  action: "delete" | "update_price",
  price: number | null,
  currency: string | null,
  location: ListingLocation | null,
) {
  const admin = createSupabaseAdminClient();
  let galleryPaths: string[] = [];
  if (kind === "seller" && action === "delete") {
    const { data: listing, error: listingError } = await admin.from("listings")
      .select("image_gallery_paths")
      .eq("id", id)
      .eq("website_user_id", accountId)
      .maybeSingle();
    if (listingError) {
      console.error("Could not load produce gallery paths before post deletion.", listingError);
      return NextResponse.json({ error: "The post could not be changed. Please try again." }, { status: 503 });
    }
    galleryPaths = Array.isArray(listing?.image_gallery_paths) ? listing.image_gallery_paths : [];
  }
  const { data, error } = await admin.rpc("manage_marketplace_user_post", {
    p_website_user_id: accountId,
    p_kind: kind,
    p_post_id: id,
    p_action: action,
    p_price: price,
    p_currency: currency,
    p_country: location?.country ?? null,
    p_region: location?.region ?? null,
    p_district: location?.district ?? null,
    p_street: location?.street ?? null,
  });
  if (error) {
    if (error.code === "P0002") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error.code === "22023") return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("Could not manage marketplace post.", error);
    return NextResponse.json({ error: "The post could not be changed. Please try again." }, { status: 503 });
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    console.error("Marketplace post management returned an invalid response.", { kind, id, action });
    return NextResponse.json({ error: "The post could not be changed. Please try again." }, { status: 503 });
  }
  const result = data as Record<string, unknown>;
  if (action === "delete") {
    if (result.deleted !== true) {
      console.error("Marketplace post deletion did not confirm deletion.", { kind, id });
      return NextResponse.json({ error: "The post could not be deleted. Please try again." }, { status: 503 });
    }
    const cleanupFailures: string[] = [];
    if (kind === "seller" && typeof result.image_path === "string" && result.image_path) {
      try {
        const { error: imageError } = await admin.storage.from("produce-images").remove([result.image_path]);
        if (imageError) throw imageError;
      } catch (error) {
        console.error("Could not remove deleted produce image.", error);
        cleanupFailures.push("produce photo");
      }
    }
    if (kind === "seller" && galleryPaths.length) {
      try {
        const { error: galleryError } = await admin.storage.from("produce-images").remove(galleryPaths);
        if (galleryError) throw galleryError;
      } catch (error) {
        console.error("Could not remove deleted produce gallery images.", error);
        cleanupFailures.push("additional produce photos");
      }
    }
    return NextResponse.json({
      deleted: true,
      warning: cleanupFailures.length
        ? `The post was deleted, but its ${cleanupFailures.join(" and ")} could not be removed from storage.`
        : null,
    });
  }
  const isNumericValue = (value: unknown) => typeof value === "number" || typeof value === "string";
  const hasUpdatedPrice = kind === "seller"
    ? isNumericValue(result.seller_price) && isNumericValue(result.platform_fee_rate)
      && isNumericValue(result.platform_fee_amount) && isNumericValue(result.price)
      && (result.currency === "TZS" || result.currency === "USD")
      && typeof result.country === "string" && typeof result.region === "string"
      && typeof result.district === "string" && typeof result.street === "string"
    : isNumericValue(result.offer);
  if (result.deleted !== false || !hasUpdatedPrice) {
    console.error("Marketplace post price update returned an invalid response.", { kind, id });
    return NextResponse.json({ error: "The price could not be updated. Please try again." }, { status: 503 });
  }
  return NextResponse.json({ updated: true, post: result });
}

async function updateMarketplaceListing(accountId: string, id: number, values: Record<string, unknown>) {
  const updateListingDetails = values.action === "update_listing";
  let listingDetails: {
    produceName: string;
    weight: number;
    minimumPurchaseWeight: number;
    minimumPurchaseUnit: "kg" | "tons";
    estimatedDeliveryDays: number;
    unit: "kg" | "tons";
    color: string;
    comment: string;
    otherDetails: string;
    price: number;
    currency: "TZS" | "USD";
    country: string;
    region: string;
    district: string;
    street: string;
  } | null = null;
  if (updateListingDetails) {
    const produceName = text(values, "produce_name", 120);
    const weightInput = positiveNumber(values, "weight");
    const minimumPurchaseWeightInput = positiveNumber(values, "minimum_purchase_weight");
    const unitInput = values.unit;
    const minimumPurchaseUnitInput = values.minimum_purchase_unit == null ? unitInput : values.minimum_purchase_unit;
    const estimatedDeliveryDays = parseEstimatedDeliveryDaysChoice(values.estimated_delivery_days);
    const normalizedWeight = weightInput !== null && isWeightUnit(unitInput) ? normalizeWeight(weightInput, unitInput) : null;
    const normalizedMinimumPurchase = minimumPurchaseWeightInput !== null && isWeightUnit(minimumPurchaseUnitInput)
      ? normalizeWeight(minimumPurchaseWeightInput, minimumPurchaseUnitInput)
      : null;
    const weight = normalizedWeight?.value ?? null;
    const minimumPurchaseWeight = normalizedMinimumPurchase?.value ?? null;
    const unit = normalizedWeight?.unit ?? unitInput;
    const minimumPurchaseUnit = normalizedMinimumPurchase?.unit ?? minimumPurchaseUnitInput;
    const minimumPurchaseInStockUnit = normalizedWeight && normalizedMinimumPurchase
      ? convertWeight(normalizedMinimumPurchase.value, normalizedMinimumPurchase.unit, normalizedWeight.unit)
      : null;
    const colorValue = values.color;
    const commentValue = values.comment;
    const otherDetailsValue = values.other_details;
    const price = positiveNumber(values, "price");
    const currency = values.currency;
    const country = text(values, "country", 100);
    const region = text(values, "region", 100);
    const district = text(values, "district", 100);
    const street = text(values, "street", 300);
    if (typeof colorValue !== "string" || typeof commentValue !== "string" ||
      (otherDetailsValue !== undefined && typeof otherDetailsValue !== "string")) {
      return NextResponse.json({ error: "Enter valid produce variety, Grade, and Other details." }, { status: 400 });
    }
    const color = colorValue.trim();
    const comment = commentValue.trim();
    const otherDetails = typeof otherDetailsValue === "string" ? otherDetailsValue.trim() : "";
    if (!produceName || weight === null || weight > 999999999999.99 ||
      minimumPurchaseWeight === null || minimumPurchaseInStockUnit === null || minimumPurchaseInStockUnit > weight ||
      !isWeightUnit(unit) || !isWeightUnit(minimumPurchaseUnit) ||
      (estimatedDeliveryDays !== 1 && estimatedDeliveryDays !== 2 && estimatedDeliveryDays !== 3) ||
      color.length > 60 || comment.length > 100 || /[\r\n]/.test(comment) || otherDetails.length > 500 ||
      price === null || price > 999999999999.99 ||
      (currency !== "TZS" && currency !== "USD") ||
      !country || !region || !district || !street) {
      return NextResponse.json({ error: "Enter valid product details, stock, price, currency, and location." }, { status: 400 });
    }
    listingDetails = {
      produceName,
      weight,
      minimumPurchaseWeight,
      minimumPurchaseUnit,
      estimatedDeliveryDays,
      unit,
      color,
      comment,
      otherDetails,
      price,
      currency,
      country,
      region,
      district,
      street,
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: listing, error: listingError } = await admin.from("listings")
    .select("image_path, image_gallery_paths")
    .eq("id", id)
    .eq("website_user_id", accountId)
    .maybeSingle();
  if (listingError) {
    console.error("Could not load produce listing photos before editing.", listingError);
    return NextResponse.json({ error: "The listing photos could not be changed. Please try again." }, { status: 503 });
  }
  if (!listing) return NextResponse.json({ error: "This produce listing no longer exists or does not belong to your account." }, { status: 404 });

  const existingGalleryPaths = Array.isArray(listing.image_gallery_paths) ? listing.image_gallery_paths : [];
  const retainedGalleryPaths = values.retainedGalleryPaths;
  const galleryImageData = values.galleryImageData;
  if (!Array.isArray(retainedGalleryPaths) || retainedGalleryPaths.length > 2
    || !retainedGalleryPaths.every((path) => typeof path === "string" && existingGalleryPaths.includes(path))
    || new Set(retainedGalleryPaths).size !== retainedGalleryPaths.length
    || !Array.isArray(galleryImageData) || !galleryImageData.every((image) => typeof image === "string")
    || retainedGalleryPaths.length + galleryImageData.length > 2) {
    return NextResponse.json({ error: "Choose up to two valid additional product photos." }, { status: 400 });
  }
  if (values.primaryImageData !== undefined && values.primaryImageData !== null && typeof values.primaryImageData !== "string") {
    return NextResponse.json({ error: "The primary photo data is invalid." }, { status: 400 });
  }

  const readPhoto = (value: string) => {
    const match = /^data:image\/jpeg;base64,([A-Za-z\d+/=]+)$/.exec(value);
    if (!match || match[1].length > 7_000_000) return null;
    const image = Buffer.from(match[1], "base64");
    return image.length > 0 && image.length <= 5 * 1024 * 1024 ? image : null;
  };
  const primaryImage = typeof values.primaryImageData === "string" && values.primaryImageData
    ? readPhoto(values.primaryImageData)
    : null;
  const galleryImages = galleryImageData.map((value) => readPhoto(value as string));
  if ((typeof values.primaryImageData === "string" && values.primaryImageData && !primaryImage)
    || galleryImages.some((image) => !image)) {
    return NextResponse.json({ error: "Choose PNG or JPG photos under 5 MB each." }, { status: 400 });
  }
  if (!listing.image_path && !primaryImage) {
    return NextResponse.json({ error: "Choose a primary product photo before saving." }, { status: 400 });
  }

  const uploadedPaths: string[] = [];
  const removeUploadedPhotos = async () => {
    if (!uploadedPaths.length) return;
    try {
      const { error } = await admin.storage.from("produce-images").remove(uploadedPaths);
      if (error) throw error;
    } catch (error) {
      console.error("Could not remove temporary produce photos after an unsuccessful edit.", error);
    }
  };
  const uploadPhoto = async (image: Buffer) => {
    const path = `${accountId}/${id}/${randomUUID()}.jpg`;
    try {
      const { error } = await admin.storage.from("produce-images").upload(path, image, { contentType: "image/jpeg" });
      if (error) return { path: null, error };
      uploadedPaths.push(path);
      return { path, error: null };
    } catch (error) {
      return { path: null, error };
    }
  };

  let imagePath = listing.image_path;
  if (primaryImage) {
    const uploadResult = await uploadPhoto(primaryImage);
    if (uploadResult.error || !uploadResult.path) {
      await removeUploadedPhotos();
      console.error("Could not upload the replacement primary produce photo.", uploadResult.error);
      return NextResponse.json({ error: "The primary photo could not be uploaded." }, { status: 503 });
    }
    imagePath = uploadResult.path;
  }
  const galleryPaths = [...retainedGalleryPaths];
  for (const image of galleryImages) {
    if (!image) continue;
    const uploadResult = await uploadPhoto(image);
    if (uploadResult.error || !uploadResult.path) {
      await removeUploadedPhotos();
      console.error("Could not upload an additional produce photo.", uploadResult.error);
      return NextResponse.json({ error: "An additional photo could not be uploaded." }, { status: 503 });
    }
    galleryPaths.push(uploadResult.path);
  }

  let updateResult: Awaited<ReturnType<typeof admin.rpc>>;
  try {
    if (listingDetails) {
      updateResult = await admin.rpc("update_marketplace_seller_listing_with_details", {
        p_website_user_id: accountId,
        p_listing_id: id,
        p_produce_name: listingDetails.produceName,
        p_weight: listingDetails.weight,
        p_minimum_purchase_weight: listingDetails.minimumPurchaseWeight,
        p_minimum_purchase_unit: listingDetails.minimumPurchaseUnit,
        p_estimated_delivery_days: listingDetails.estimatedDeliveryDays,
        p_unit: listingDetails.unit,
        p_color: listingDetails.color || null,
        p_comment: listingDetails.comment || null,
        p_other_details: listingDetails.otherDetails || null,
        p_seller_price: listingDetails.price,
        p_currency: listingDetails.currency,
        p_country: listingDetails.country,
        p_region: listingDetails.region,
        p_district: listingDetails.district,
        p_street: listingDetails.street,
        p_image_path: imagePath,
        p_image_gallery_paths: galleryPaths,
      });
    } else {
      updateResult = await admin.rpc("update_marketplace_listing_photos", {
        p_website_user_id: accountId,
        p_listing_id: id,
        p_image_path: imagePath,
        p_image_gallery_paths: galleryPaths,
      });
    }
  } catch (error) {
    await removeUploadedPhotos();
    console.error("Could not update marketplace listing.", error);
    return NextResponse.json({ error: "The listing could not be changed. Please try again." }, { status: 503 });
  }
  const { data, error } = updateResult;
  if (error) {
    await removeUploadedPhotos();
    if (error.code === "P0002") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error.code === "22023" || error.code === "23514") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Could not update marketplace listing.", error);
    if (error.code === "42883" || error.code === "PGRST202") {
      return NextResponse.json({
        error: updateListingDetails
          ? "Full listing editing is not enabled yet. Apply the marketplace-listing-other-details SQL before trying again."
          : "Photo editing is not enabled yet. Apply the marketplace listing photo update SQL before trying again.",
      }, { status: 503 });
    }
    return NextResponse.json({ error: "The listing could not be changed. Please try again." }, { status: 503 });
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)
    || data.updated !== true || !Array.isArray(data.previous_image_gallery_paths)) {
    console.error("Marketplace listing update returned an invalid response.", { id });
    return NextResponse.json({ error: "The listing could not be changed. Please try again." }, { status: 503 });
  }

  const newPaths = new Set([imagePath, ...galleryPaths]);
  const previousPaths = [
    ...(typeof data.previous_image_path === "string" ? [data.previous_image_path] : []),
    ...(data.previous_image_gallery_paths.filter((path: unknown): path is string => typeof path === "string")),
  ].filter((path) => !newPaths.has(path));
  let warning: string | null = null;
  if (previousPaths.length) {
    try {
      const { error: cleanupError } = await admin.storage.from("produce-images").remove(previousPaths);
      if (cleanupError) throw cleanupError;
    } catch (cleanupError) {
      console.error("Listing was updated, but replaced photos could not be removed from storage.", cleanupError);
      warning = "The listing was updated, but replaced photos could not be removed from storage.";
    }
  }
  return NextResponse.json({ updated: true, warning });
}

export async function PATCH(request: Request) {
  const parsed = await readManagementRequest(request);
  if ("response" in parsed) return parsed.response;
  if (parsed.values.action === "update_listing") {
    if (parsed.kind !== "seller") return NextResponse.json({ error: "Only a produce listing can be fully edited here." }, { status: 400 });
    return updateMarketplaceListing(parsed.accountId, parsed.id, parsed.values);
  }
  if (parsed.values.action === "update_details") {
    if (parsed.kind !== "buyer") return NextResponse.json({ error: "Only a buyer request can have its details updated here." }, { status: 400 });
    const produceName = text(parsed.values, "produce_name", 120);
    const weightInput = text(parsed.values, "weight", 80);
    const unitInput = parsed.values.unit;
    const numericWeight = weightInput === null ? Number.NaN : Number(weightInput);
    const normalizedWeight = Number.isFinite(numericWeight) && numericWeight > 0 && isWeightUnit(unitInput)
      ? normalizeWeight(numericWeight, unitInput)
      : null;
    const weight = normalizedWeight ? String(normalizedWeight.value) : weightInput;
    const unit = normalizedWeight?.unit ?? unitInput;
    const colorValue = parsed.values.color;
    const shapeValue = parsed.values.shape;
    const qualityValue = parsed.values.quality;
    const offer = positiveNumber(parsed.values, "offer");
    const currency = parsed.values.currency;
    const location = text(parsed.values, "location", 200);
    if (typeof colorValue !== "string" || typeof shapeValue !== "string" || typeof qualityValue !== "string") {
      return NextResponse.json({ error: "Enter valid request details, quantity, offer, currency, and location." }, { status: 400 });
    }
    const color = colorValue.trim();
    const shape = shapeValue.trim();
    const quality = qualityValue.trim();
    if (!produceName || !weight || !isWeightUnit(unit) || color.length > 100 || shape.length > 200 ||
      quality.length > 200 || offer === null || (currency !== "TZS" && currency !== "USD") || !location) {
      return NextResponse.json({ error: "Enter valid request details, quantity, offer, currency, and location." }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.rpc("update_marketplace_buyer_request_details", {
      p_website_user_id: parsed.accountId,
      p_request_id: parsed.id,
      p_produce_name: produceName,
      p_weight: weight,
      p_unit: unit,
      p_color: color,
      p_shape: shape,
      p_quality: quality || "Not specified",
      p_offer: offer,
      p_currency: currency,
      p_location: location,
    });
    if (error) {
      if (error.code === "P0002") return NextResponse.json({ error: error.message }, { status: 404 });
      if (error.code === "22023") return NextResponse.json({ error: error.message }, { status: 409 });
      console.error("Could not update buyer request details.", error);
      return NextResponse.json({ error: "The request could not be updated. Please try again." }, { status: 503 });
    }
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      console.error("Buyer request update returned an invalid response.", { id: parsed.id });
      return NextResponse.json({ error: "The request could not be updated. Please try again." }, { status: 503 });
    }
    const updated = data as Record<string, unknown>;
    if (Number(updated.id) !== parsed.id || typeof updated.produce_name !== "string" || typeof updated.weight !== "string" ||
      !isWeightUnit(updated.unit) || typeof updated.color !== "string" || typeof updated.shape !== "string" ||
      typeof updated.quality !== "string" || (typeof updated.offer !== "number" && typeof updated.offer !== "string") ||
      !Number.isFinite(Number(updated.offer)) || Number(updated.offer) <= 0 ||
      (updated.currency !== "TZS" && updated.currency !== "USD") || typeof updated.location !== "string") {
      console.error("Buyer request update returned incomplete details.", { id: parsed.id });
      return NextResponse.json({ error: "The request was updated, but its details could not be displayed." }, { status: 503 });
    }
    return NextResponse.json({ updated: true, post: updated });
  }
  if (parsed.values.action === "update_photos") {
    if (parsed.kind !== "seller") return NextResponse.json({ error: "Only a produce listing has photos to update." }, { status: 400 });
    return updateMarketplaceListing(parsed.accountId, parsed.id, parsed.values);
  }
  if (parsed.values.action === "update_inventory") {
    if (parsed.kind !== "seller") return NextResponse.json({ error: "Only a produce listing has stock to update." }, { status: 400 });
    const totalWeight = positiveNumber(parsed.values, "totalWeight");
    const minimumPurchaseWeight = positiveNumber(parsed.values, "minimumPurchaseWeight");
    if (totalWeight === null || minimumPurchaseWeight === null || minimumPurchaseWeight > totalWeight) {
      return NextResponse.json({ error: "Enter a valid total stock and minimum purchase quantity." }, { status: 400 });
    }
    const { data, error } = await createSupabaseAdminClient().rpc("update_marketplace_listing_inventory", {
      p_website_user_id: parsed.accountId,
      p_listing_id: parsed.id,
      p_total_weight: totalWeight,
      p_minimum_purchase_weight: minimumPurchaseWeight,
    });
    if (error) {
      if (error.code === "P0002" || error.code === "22023") return NextResponse.json({ error: error.message }, { status: 409 });
      console.error("Could not update marketplace listing stock.", error);
      return NextResponse.json({ error: "The stock could not be updated. Please try again." }, { status: 503 });
    }
    return NextResponse.json({ updated: true, post: data });
  }
  const price = positiveNumber(parsed.values, "price");
  if (price === null) return NextResponse.json({ error: "Enter a price greater than zero." }, { status: 400 });
  let currency: string | null = null;
  let location: ListingLocation | null = null;
  if (parsed.kind === "seller") {
    if (Object.prototype.hasOwnProperty.call(parsed.values, "currency")) {
      const requestedCurrency = text(parsed.values, "currency", 3);
      if (requestedCurrency !== "TZS" && requestedCurrency !== "USD") {
        return NextResponse.json({ error: "Select a valid currency for the listing price." }, { status: 400 });
      }
      if (requestedCurrency === "USD") {
        const { data: currencySettings, error } = await createSupabaseAdminClient().from("marketplace_settings")
          .select("usd_enabled")
          .eq("id", true)
          .single();
        if (error) return NextResponse.json({ error: "Could not verify marketplace currency settings." }, { status: 503 });
        if (!currencySettings.usd_enabled) {
          return NextResponse.json({ error: "USD is disabled. Select TSh to update this listing." }, { status: 400 });
        }
      }
      currency = requestedCurrency;
    }
    const country = text(parsed.values, "country", 100);
    const region = text(parsed.values, "region", 100);
    const district = text(parsed.values, "district", 100);
    const street = text(parsed.values, "street", 300);
    if (!country || !region || !district || !street) {
      return NextResponse.json({ error: "Enter the listing's country, region, district, and street address." }, { status: 400 });
    }
    location = { country, region, district, street };
  }
  return manageMarketplacePost(parsed.accountId, parsed.kind, parsed.id, "update_price", price, currency, location);
}

export async function DELETE(request: Request) {
  const parsed = await readManagementRequest(request);
  if ("response" in parsed) return parsed.response;
  return manageMarketplacePost(parsed.accountId, parsed.kind, parsed.id, "delete", null, null, null);
}
