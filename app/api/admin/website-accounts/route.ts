import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { createSupabaseAdminClient, createTypedSupabaseAdminClient } from "@/lib/supabase-admin";
import { getStaffAccess } from "@/lib/staff-auth";
import { ownsStaffTaskClaim } from "@/lib/staff-task-claims";
import { recordStaffTaskCompletion } from "@/lib/staff-task-completions";

type SubmissionCounts = { total: number; pending: number; approved: number; rejected: number };
type WebsiteAccountRow = {
  id: string;
  display_name: string;
  username: string;
  account_type: "individual_trader" | "farmer_producer" | "company";
  middle_name?: string | null;
  sex?: "male" | "female" | "prefer_not_to_say" | null;
  company_name?: string | null;
  company_registration_number?: string | null;
  company_representative_name?: string | null;
  delivery_country?: string | null;
  delivery_region?: string | null;
  delivery_district?: string | null;
  delivery_address?: string | null;
  email: string;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_holder_name: string | null;
  bank_info_added_at: string | null;
  bank_info_edit_unlocked: boolean;
  email_edit_unlocked: boolean;
  phone_edit_unlocked: boolean;
  account_type_change_request_unlocked?: boolean;
  primary_payout_method?: {
    method_type: "bank" | "mobile_money" | "lipa_number";
    provider: string;
    account_name: string;
    account_number: string;
    reference_number: string | null;
  } | null;
  nin?: string | null;
};
type WebsiteAccountNinDatabase = {
  public: {
    Tables: {
      website_accounts: {
        Row: WebsiteAccountRow & { nin: string | null };
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};

function countSubmissions(rows: { website_user_id: string | null; status: string }[]) {
  const counts = new Map<string, SubmissionCounts>();
  for (const row of rows) {
    if (!row.website_user_id) continue;
    const accountCounts = counts.get(row.website_user_id) ?? { total: 0, pending: 0, approved: 0, rejected: 0 };
    accountCounts.total += 1;
    if (row.status in accountCounts && row.status !== "total") accountCounts[row.status as "pending" | "approved" | "rejected"] += 1;
    counts.set(row.website_user_id, accountCounts);
  }
  return counts;
}

async function parseAccountId(request: Request) {
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
    const id = (body as Record<string, unknown>).id;
    return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const admin = await getAdminClient(request, "accounts");
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const staff = await getStaffAccess(request, "accounts");
    const accountColumns = "id, display_name, username, account_type, email, phone, is_active, created_at, bank_name, bank_account_number, bank_account_holder_name, bank_info_added_at, bank_info_edit_unlocked, email_edit_unlocked, phone_edit_unlocked";
    const adminAccountColumns = "id, display_name, username, account_type, middle_name, sex, company_name, company_registration_number, company_representative_name, delivery_country, delivery_region, delivery_district, delivery_address, email, phone, is_active, created_at, bank_name, bank_account_number, bank_account_holder_name, bank_info_added_at, bank_info_edit_unlocked, email_edit_unlocked, phone_edit_unlocked, account_type_change_request_unlocked, nin";
    const accountClient = createTypedSupabaseAdminClient<WebsiteAccountNinDatabase>();
    const accountsQuery = staff
      ? accountClient.from("website_accounts").select(accountColumns).order("created_at", { ascending: false }).returns<WebsiteAccountRow[]>()
      : accountClient.from("website_accounts").select(adminAccountColumns).order("created_at", { ascending: false }).returns<WebsiteAccountRow[]>();
    const [accountsResult, listingsResult, requestsResult] = await Promise.all([
      accountsQuery,
      admin.from("listings").select("website_user_id, status").not("website_user_id", "is", null),
      admin.from("buy_requests").select("website_user_id, status").not("website_user_id", "is", null),
    ]);
    if (accountsResult.error || listingsResult.error || requestsResult.error) throw new Error("Could not load account data.");

    const accounts = accountsResult.data ?? [];
    const accountIds = accounts.map((account) => account.id);
    const now = new Date().toISOString();
    const service = createSupabaseAdminClient();
    const { data: typeChangeRequests, error: typeChangeRequestsError } = !staff && accountIds.length
      ? await service.from("website_account_type_change_requests")
        .select("id, website_user_id, current_account_type, requested_account_type, reason, requested_display_name, requested_middle_name, requested_sex, requested_nin, requested_company_name, requested_company_registration_number, requested_company_representative_name, status, review_message, created_at, reviewed_at, cancelled_at")
        .in("website_user_id", accountIds)
        .order("created_at", { ascending: false })
      : { data: [], error: null };
    if (typeChangeRequestsError) throw typeChangeRequestsError;
    const { error: expiryError } = await service.from("account_subscriptions")
      .update({ status: "expired" })
      .eq("status", "active")
      .lte("expires_at", now);
    if (expiryError) throw expiryError;

    const [
      { data: activeSubscriptions, error: subscriptionsError },
      { data: primaryPayoutMethods, error: payoutMethodsError },
    ] = await Promise.all([
      accountIds.length
        ? service.from("account_subscriptions")
          .select("website_user_id, months, starts_at, expires_at")
          .in("website_user_id", accountIds)
          .eq("status", "active")
          .lte("starts_at", now)
          .gt("expires_at", now)
          .order("expires_at", { ascending: false })
        : { data: [], error: null },
      accountIds.length
        ? service.from("website_account_payout_methods")
          .select("website_user_id, method_type, provider, account_name, account_number, reference_number")
          .in("website_user_id", accountIds)
          .eq("is_primary", true)
        : { data: [], error: null },
    ]);
    if (subscriptionsError) throw subscriptionsError;
    if (payoutMethodsError) {
      if (["42P01", "PGRST205"].includes(payoutMethodsError.code ?? "")) {
        return NextResponse.json({ error: "Payout methods are not configured. Apply supabase/payout-methods.sql in Supabase, then retry." }, { status: 503 });
      }
      throw payoutMethodsError;
    }

    const listingCounts = countSubmissions(listingsResult.data ?? []);
    const buyingCounts = countSubmissions(requestsResult.data ?? []);
    const subscriptionsByAccount = new Map<string, NonNullable<typeof activeSubscriptions>[number]>();
    for (const subscription of activeSubscriptions ?? []) {
      if (!subscriptionsByAccount.has(subscription.website_user_id)) {
        subscriptionsByAccount.set(subscription.website_user_id, subscription);
      }
    }
    const primaryPayoutMethodsByAccount = new Map((primaryPayoutMethods ?? []).map((method) => [method.website_user_id, method]));
    const typeChangeRequestByAccount = new Map<string, NonNullable<typeof typeChangeRequests>[number]>();
    for (const changeRequest of typeChangeRequests ?? []) {
      if (!typeChangeRequestByAccount.has(changeRequest.website_user_id)) {
        typeChangeRequestByAccount.set(changeRequest.website_user_id, changeRequest);
      }
    }
    const resultAccounts = accounts.map((account) => {
      const { email, phone, nin, ...safeAccount } = account;
      return {
        ...safeAccount,
        ...(staff ? {} : { email, phone, nin }),
        account_type_change_request: staff ? null : typeChangeRequestByAccount.get(account.id) ?? null,
        primary_payout_method: primaryPayoutMethodsByAccount.get(account.id) ?? null,
        listings: listingCounts.get(account.id) ?? { total: 0, pending: 0, approved: 0, rejected: 0 },
        buying_requests: buyingCounts.get(account.id) ?? { total: 0, pending: 0, approved: 0, rejected: 0 },
        subscription: subscriptionsByAccount.get(account.id) ?? null,
      };
    });
    return NextResponse.json({ accounts: resultAccounts }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load website accounts for admin.", error);
    return NextResponse.json({ error: "Could not load website accounts." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await getAdminClient(request, "accounts");
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const staff = await getStaffAccess(request, "accounts");
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid account details." }, { status: 400 });
    }
    const values = body as Record<string, unknown>;
    const id = typeof values.id === "string" ? values.id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: "Invalid account details." }, { status: 400 });
    }
    if (staff && Object.prototype.hasOwnProperty.call(values, "account_type_change_request_unlocked")) {
      return NextResponse.json({ error: "Only an admin can manage account type change request access." }, { status: 403 });
    }
    if (staff && !await ownsStaffTaskClaim(admin, staff.staffId, "website_account", id)) {
      return NextResponse.json({ error: "Claim this account before handling it." }, { status: 409 });
    }
    const permissionFields = ["bank_info_edit_unlocked", "email_edit_unlocked", "phone_edit_unlocked", "account_type_change_request_unlocked"] as const;
    const requestedPermissionFields = permissionFields.filter((field) => Object.prototype.hasOwnProperty.call(values, field));
    if (requestedPermissionFields.length > 1) {
      return NextResponse.json({ error: "Choose one valid account edit permission." }, { status: 400 });
    }
    if (requestedPermissionFields.length === 1) {
      const field = requestedPermissionFields[0];
      const permissionValue = values[field];
      if (typeof permissionValue !== "boolean") {
        return NextResponse.json({ error: "Choose one valid account edit permission." }, { status: 400 });
      }
      const unlocked = permissionValue;
      if (typeof values.is_active === "boolean") {
        return NextResponse.json({ error: "Update one account setting at a time." }, { status: 400 });
      }
      if (field === "bank_info_edit_unlocked") {
        const { data, error } = await admin.from("website_accounts")
          .update({ bank_info_edit_unlocked: unlocked })
          .eq("id", id)
          .select("id, bank_info_edit_unlocked")
          .maybeSingle();
        if (error) throw error;
        if (!data) return NextResponse.json({ error: "Account not found." }, { status: 404 });
        return NextResponse.json({ account: data });
      }
      if (field === "email_edit_unlocked") {
        const { data, error } = await admin.from("website_accounts")
          .update({ email_edit_unlocked: unlocked })
          .eq("id", id)
          .select("id, email_edit_unlocked")
          .maybeSingle();
        if (error) throw error;
        if (!data) return NextResponse.json({ error: "Account not found." }, { status: 404 });
        return NextResponse.json({ account: data });
      }
      if (field === "account_type_change_request_unlocked") {
        const { data, error } = await admin.from("website_accounts")
          .update({ account_type_change_request_unlocked: unlocked })
          .eq("id", id)
          .select("id, account_type_change_request_unlocked")
          .maybeSingle();
        if (error?.code === "22023") {
          return NextResponse.json({ error: "A pending account type change request already exists." }, { status: 409 });
        }
        if (error) throw error;
        if (!data) return NextResponse.json({ error: "Account not found." }, { status: 404 });
        return NextResponse.json({ account: data });
      }
      const { data, error } = await admin.from("website_accounts")
        .update({ phone_edit_unlocked: unlocked })
        .eq("id", id)
        .select("id, phone_edit_unlocked")
        .maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: "Account not found." }, { status: 404 });
      return NextResponse.json({ account: data });
    }
    if (typeof values.is_active !== "boolean") {
      return NextResponse.json({ error: "Invalid account details." }, { status: 400 });
    }
    if (staff && !staff.permissions.includes("account_status_management")) {
      return NextResponse.json({ error: "Your staff role does not allow activating or deactivating buyer/seller accounts." }, { status: 403 });
    }
    const { data, error } = await admin.from("website_accounts").update({ is_active: values.is_active })
      .eq("id", id).select("id, is_active").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    return NextResponse.json({ account: data });
  } catch (error) {
    console.error("Could not update website account.", error);
    return NextResponse.json({ error: "Could not update that account." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await getAdminClient(request, "accounts");
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const staff = await getStaffAccess(request, "accounts");
    const id = await parseAccountId(request);
    if (!id) return NextResponse.json({ error: "Invalid account details." }, { status: 400 });
    if (staff && !staff.permissions.includes("account_deletion")) {
      return NextResponse.json({ error: "Your staff role does not allow deleting buyer/seller accounts." }, { status: 403 });
    }
    if (staff && !await ownsStaffTaskClaim(admin, staff.staffId, "website_account", id)) {
      return NextResponse.json({ error: "Claim this account before handling it." }, { status: 409 });
    }

    const [accountResult, listingsResult, draftsResult] = await Promise.all([
      admin.from("website_accounts").select("id").eq("id", id).maybeSingle(),
      admin.from("listings").select("image_path").eq("website_user_id", id),
      admin.from("website_account_drafts").select("image_path").eq("website_user_id", id),
    ]);
    if (accountResult.error || listingsResult.error || draftsResult.error) throw new Error("Could not load account data.");
    if (!accountResult.data) return NextResponse.json({ error: "Account not found." }, { status: 404 });

    const imagePaths = [...new Set([
      ...(listingsResult.data ?? []).map((row) => row.image_path),
      ...(draftsResult.data ?? []).map((row) => row.image_path),
    ].filter((path): path is string => Boolean(path)))];
    const { data: certificateRows, error: certificateError } = await admin.from("website_account_certificates")
      .select("file_path").eq("website_user_id", id);
    if (certificateError) throw certificateError;
    const { error } = await admin.from("website_accounts").delete().eq("id", id);
    if (error) throw error;
    await recordStaffTaskCompletion(admin, staff, "website_account", id, "delete_account");
    if (imagePaths.length) await admin.storage.from("produce-images").remove(imagePaths);
    const certificatePaths = (certificateRows ?? []).map((row) => row.file_path);
    if (certificatePaths.length) await admin.storage.from("account-certificates").remove(certificatePaths);
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Could not delete that account." }, { status: 503 });
  }
}