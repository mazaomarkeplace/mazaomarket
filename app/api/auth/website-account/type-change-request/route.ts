import { NextResponse } from "next/server";

import { isTanzaniaNinFormat } from "@/lib/tanzania-nin";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";

const accountTypes = new Set(["individual_trader", "farmer_producer", "company"]);
const sexValues = new Set(["male", "female", "prefer_not_to_say"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in to view your account type change request." }, { status: 401 });

  try {
    const admin = createSupabaseAdminClient();
    const [requestResult, accountResult] = await Promise.all([
      admin.from("website_account_type_change_requests")
        .select("id, current_account_type, requested_account_type, reason, status, review_message, created_at, reviewed_at, cancelled_at, user_dismissed_at")
        .eq("website_user_id", accountId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin.from("website_accounts")
        .select("account_type_change_request_unlocked")
        .eq("id", accountId)
        .maybeSingle(),
    ]);
    if (requestResult.error) throw requestResult.error;
    if (accountResult.error) throw accountResult.error;
    if (!accountResult.data) return NextResponse.json({ error: "Your account could not be found." }, { status: 404 });
    const requestRow = requestResult.data;
    const latestRequest = requestRow && !requestRow.user_dismissed_at ? {
      id: requestRow.id,
      current_account_type: requestRow.current_account_type,
      requested_account_type: requestRow.requested_account_type,
      reason: requestRow.reason,
      status: requestRow.status,
      review_message: requestRow.review_message,
      created_at: requestRow.created_at,
      reviewed_at: requestRow.reviewed_at,
      cancelled_at: requestRow.cancelled_at,
    } : null;
    return NextResponse.json({
      request: latestRequest,
      permissionEnabled: accountResult.data.account_type_change_request_unlocked,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load website account type change request.", error);
    return NextResponse.json({ error: "Could not load your account type change request." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in again before submitting your request." }, { status: 401 });

  let values: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) throw new Error("Invalid request");
    values = body;
  } catch {
    return NextResponse.json({ error: "Enter valid account type change details." }, { status: 400 });
  }

  const requestedAccountType = values.requestedAccountType;
  const reason = readText(values.reason);
  if (typeof requestedAccountType !== "string" || !accountTypes.has(requestedAccountType)) {
    return NextResponse.json({ error: "Choose a valid account type." }, { status: 400 });
  }
  if (!reason || reason.length > 1000) {
    return NextResponse.json({ error: "Enter a reason for changing your account type, up to 1000 characters." }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: account, error: accountError } = await admin.from("website_accounts")
      .select("account_type, display_name, middle_name, sex, nin, is_active, account_type_change_request_unlocked")
      .eq("id", accountId)
      .maybeSingle();
    if (accountError) throw accountError;
    if (!account) return NextResponse.json({ error: "Your account could not be found." }, { status: 404 });
    if (!account.is_active) return NextResponse.json({ error: "An active account is required to request an account type change." }, { status: 403 });
    if (!account.account_type_change_request_unlocked) {
      return NextResponse.json({ error: "Account type change requests are not currently enabled for your account." }, { status: 403 });
    }
    if (!accountTypes.has(account.account_type)) {
      return NextResponse.json({ error: "Your current account type is unavailable." }, { status: 409 });
    }
    if (requestedAccountType === account.account_type) {
      return NextResponse.json({ error: "Choose an account type different from your current type." }, { status: 400 });
    }

    let requestedDisplayName: string | null = null;
    let requestedMiddleName: string | null = null;
    let requestedSex: string | null = null;
    let requestedNin: string | null = null;
    let requestedCompanyName: string | null = null;
    let requestedCompanyRegistrationNumber: string | null = null;
    let requestedCompanyRepresentativeName: string | null = null;

    if (requestedAccountType === "company") {
      requestedCompanyName = readText(values.companyName);
      requestedCompanyRegistrationNumber = readText(values.companyRegistrationNumber);
      requestedCompanyRepresentativeName = readText(values.companyRepresentativeName);
      if (!requestedCompanyName || !requestedCompanyRegistrationNumber || !requestedCompanyRepresentativeName) {
        return NextResponse.json({ error: "Enter your company name, registration number, and representative name." }, { status: 400 });
      }
      if (requestedCompanyName.length > 160 || requestedCompanyRegistrationNumber.length > 100 ||
        requestedCompanyRepresentativeName.length > 120) {
        return NextResponse.json({ error: "Check the company details and try again." }, { status: 400 });
      }
    } else if (account.account_type === "company") {
      const firstName = readText(values.firstName);
      const middleName = readText(values.middleName);
      const surname = readText(values.surname);
      const sex = values.sex;
      const nin = readText(values.nin);
      if (!firstName || !surname || typeof sex !== "string" || !sexValues.has(sex) || !isTanzaniaNinFormat(nin)) {
        return NextResponse.json({ error: "Enter your first name, surname, sex, and 20-digit Tanzania NIN." }, { status: 400 });
      }
      requestedDisplayName = [firstName, middleName, surname].filter(Boolean).join(" ");
      if (firstName.length > 100 || middleName.length > 100 || surname.length > 100 || requestedDisplayName.length > 300) {
        return NextResponse.json({ error: "Check your personal details and try again." }, { status: 400 });
      }
      requestedMiddleName = middleName || null;
      requestedSex = sex;
      requestedNin = nin;
    } else {
      requestedDisplayName = account.display_name.trim();
      requestedMiddleName = account.middle_name?.trim() || null;
      requestedSex = account.sex;
      requestedNin = account.nin;
      if (!requestedDisplayName || requestedDisplayName.length > 300 ||
        typeof requestedSex !== "string" || !sexValues.has(requestedSex) ||
        !isTanzaniaNinFormat(requestedNin)) {
        return NextResponse.json({ error: "Complete your personal account details before requesting this change." }, { status: 400 });
      }
    }

    const { data, error } = await admin.from("website_account_type_change_requests")
      .insert({
        website_user_id: accountId,
        current_account_type: account.account_type,
        requested_account_type: requestedAccountType,
        reason,
        requested_display_name: requestedDisplayName,
        requested_middle_name: requestedMiddleName,
        requested_sex: requestedSex,
        requested_nin: requestedNin,
        requested_company_name: requestedCompanyName,
        requested_company_registration_number: requestedCompanyRegistrationNumber,
        requested_company_representative_name: requestedCompanyRepresentativeName,
      })
      .select("id, current_account_type, requested_account_type, reason, status, review_message, created_at, reviewed_at, cancelled_at")
      .single();
    if (error) {
      if (error.code === "23505" && error.message.includes("website_account_type_change_requests_one_pending_per_user_idx")) {
        return NextResponse.json({ error: "An account type change request is already pending." }, { status: 409 });
      }
      if (error.code === "42501" && error.message.includes("not currently enabled")) {
        const { data: pendingRequest, error: pendingRequestError } = await admin.from("website_account_type_change_requests")
          .select("id")
          .eq("website_user_id", accountId)
          .eq("status", "pending")
          .maybeSingle();
        if (pendingRequestError) throw pendingRequestError;
        if (pendingRequest) {
          return NextResponse.json({ error: "An account type change request is already pending." }, { status: 409 });
        }
        return NextResponse.json({ error: "Account type change requests are not currently enabled for your account." }, { status: 403 });
      }
      throw error;
    }
    return NextResponse.json({ request: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not submit website account type change request.", error);
    return NextResponse.json({ error: "Could not submit your account type change request." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in again before dismissing this result." }, { status: 401 });

  let values: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) throw new Error("Invalid request");
    values = body;
  } catch {
    return NextResponse.json({ error: "Enter a valid account type change request." }, { status: 400 });
  }
  const requestId = values.requestId;
  if (typeof requestId !== "string" || !uuidPattern.test(requestId)) {
    return NextResponse.json({ error: "Enter a valid account type change request." }, { status: 400 });
  }

  try {
    const { data, error } = await createSupabaseAdminClient().from("website_account_type_change_requests")
      .update({ user_dismissed_at: new Date().toISOString() })
      .eq("id", requestId)
      .eq("website_user_id", accountId)
      .in("status", ["approved", "rejected", "cancelled"])
      .is("user_dismissed_at", null)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "This account type change result is not available to dismiss." }, { status: 404 });
    }
    return NextResponse.json({ dismissed: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not dismiss website account type change request.", error);
    return NextResponse.json({ error: "Could not dismiss this account type change request." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in again before cancelling your request." }, { status: 401 });

  try {
    const { data, error } = await createSupabaseAdminClient().from("website_account_type_change_requests")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("website_user_id", accountId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "There is no pending account type change request to cancel." }, { status: 404 });
    return NextResponse.json({ cancelled: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not cancel website account type change request.", error);
    return NextResponse.json({ error: "Could not cancel your account type change request." }, { status: 503 });
  }
}
