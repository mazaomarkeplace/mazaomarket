import { NextResponse } from "next/server";

import { getWebsiteAccountId } from "@/lib/website-session";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

const noStore = { "Cache-Control": "no-store" };
const methodTypes = ["bank", "mobile_money", "lipa_number"] as const;
type PayoutMethodType = typeof methodTypes[number];

function payoutMigrationMissing(code: string | undefined) {
  return ["42P01", "PGRST205"].includes(code ?? "");
}

function payoutRpcMissing(code: string | undefined) {
  return ["42883", "PGRST202"].includes(code ?? "");
}

type PayoutMethodInput = {
  methodType: PayoutMethodType;
  provider: string;
  accountName: string;
  accountNumber: string;
  referenceNumber: string | null;
  isPrimary: boolean;
};

function readText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function sixMonthsAfter(value: string) {
  const date = new Date(value);
  const originalDay = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 6);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(originalDay, lastDay));
  return date;
}

function readPayoutMethods(value: unknown): PayoutMethodInput[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) return null;
  const methods: PayoutMethodInput[] = [];
  for (const candidate of value) {
    if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) return null;
    const method = candidate as Record<string, unknown>;
    const methodType = method.methodType;
    const provider = readText(method.provider);
    const accountName = readText(method.accountName);
    const accountNumber = readText(method.accountNumber);
    const referenceNumber = readText(method.referenceNumber);
    if (
      typeof methodType !== "string" || !methodTypes.includes(methodType as PayoutMethodType) ||
      provider.length < 1 || provider.length > 120 ||
      accountName.length < 1 || accountName.length > 120 ||
      accountNumber.length < 4 || accountNumber.length > 64 ||
      !/^[A-Za-z0-9 +()/.*#-]+$/.test(accountNumber) ||
      referenceNumber.length > 120 ||
      typeof method.isPrimary !== "boolean"
    ) return null;
    methods.push({
      methodType: methodType as PayoutMethodType,
      provider,
      accountName,
      accountNumber,
      referenceNumber: referenceNumber || null,
      isPrimary: method.isPrimary,
    });
  }
  return methods.filter((method) => method.isPrimary).length === 1 ? methods : null;
}

export async function GET(request: Request) {
  try {
    const accountId = await getWebsiteAccountId(request);
    if (!accountId) return NextResponse.json({ error: "Sign in to manage your payout information." }, { status: 401 });

    const admin = createSupabaseAdminClient();
    const [accountResult, methodsResult] = await Promise.all([
      admin.from("website_accounts")
        .select("bank_info_added_at, bank_info_updated_at, bank_info_edit_unlocked")
        .eq("id", accountId)
        .maybeSingle(),
      admin.from("website_account_payout_methods")
        .select("id, method_type, provider, account_name, account_number, reference_number, is_primary")
        .eq("website_user_id", accountId)
        .order("created_at", { ascending: true }),
    ]);
    if (accountResult.error) throw accountResult.error;
    if (methodsResult.error) {
      if (payoutMigrationMissing(methodsResult.error.code)) {
        return NextResponse.json({ error: "Payout methods are not configured. Apply supabase/payout-methods.sql in Supabase, then retry." }, { status: 503, headers: noStore });
      }
      throw methodsResult.error;
    }
    if (!accountResult.data) return NextResponse.json({ error: "Account not found." }, { status: 404 });

    const editableDate = accountResult.data.bank_info_updated_at ? sixMonthsAfter(accountResult.data.bank_info_updated_at) : null;
    const editableAt = editableDate?.toISOString() ?? null;
    const canEdit = !accountResult.data.bank_info_added_at || accountResult.data.bank_info_edit_unlocked ||
      Boolean(editableDate && editableDate.getTime() <= Date.now());
    return NextResponse.json({
      payoutMethods: (methodsResult.data ?? []).map((method) => ({
        id: method.id,
        methodType: method.method_type,
        provider: method.provider,
        accountName: method.account_name,
        accountNumber: method.account_number,
        referenceNumber: method.reference_number ?? "",
        isPrimary: method.is_primary,
      })),
      addedAt: accountResult.data.bank_info_added_at,
      updatedAt: accountResult.data.bank_info_updated_at,
      canEdit,
      editUnlocked: accountResult.data.bank_info_edit_unlocked,
      editableAt,
    }, { headers: noStore });
  } catch (error) {
    console.error("Could not load user payout information.", error);
    return NextResponse.json({ error: "Could not load your payout information." }, { status: 503, headers: noStore });
  }
}

export async function POST(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in again before saving payout information." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter your payout methods." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Enter valid payout information." }, { status: 400 });
  }
  const payoutMethods = (body as Record<string, unknown>).payoutMethods;
  if (Array.isArray(payoutMethods) && payoutMethods.length > 3) {
    return NextResponse.json({ error: "You can save a maximum of 3 payout methods." }, { status: 400 });
  }
  const methods = readPayoutMethods(payoutMethods);
  if (!methods) {
    return NextResponse.json({ error: "Add 1–3 valid payout methods and choose exactly one primary method." }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.rpc("save_website_account_payout_methods", {
      p_account_id: accountId,
      p_methods: methods.map((method) => ({
        method_type: method.methodType,
        provider: method.provider,
        account_name: method.accountName,
        account_number: method.accountNumber,
        reference_number: method.referenceNumber,
        is_primary: method.isPrimary,
      })),
    });
    if (error) {
      if (payoutRpcMissing(error.code) || payoutMigrationMissing(error.code)) {
        return NextResponse.json({ error: "Payout methods are not configured. Apply supabase/payout-methods.sql in Supabase, then retry." }, { status: 503, headers: noStore });
      }
      if (error.code === "P0001" && error.message === "PAYOUT_INFORMATION_LOCKED") {
        return NextResponse.json({ error: "Your payout information is locked. Contact an administrator to request a one-time edit, or wait until the six-month lock expires." }, { status: 409, headers: noStore });
      }
      if (error.code === "P0002" && error.message === "ACCOUNT_NOT_FOUND") {
        return NextResponse.json({ error: "Account not found." }, { status: 404, headers: noStore });
      }
      if (error.code === "22023") {
        return NextResponse.json({ error: "Enter valid payout methods and choose exactly one primary method." }, { status: 400, headers: noStore });
      }
      throw error;
    }
    const saved = Array.isArray(data) ? data[0] : data;
    if (!saved) throw new Error("Saving payout information returned no account data.");

    const { data: savedMethods, error: methodsError } = await admin.from("website_account_payout_methods")
      .select("id, method_type, provider, account_name, account_number, reference_number, is_primary")
      .eq("website_user_id", accountId)
      .order("created_at", { ascending: true });
    if (methodsError) {
      if (payoutMigrationMissing(methodsError.code)) {
        return NextResponse.json({ error: "Payout methods are not configured. Apply supabase/payout-methods.sql in Supabase, then retry." }, { status: 503, headers: noStore });
      }
      throw methodsError;
    }
    return NextResponse.json({
      payoutMethods: (savedMethods ?? []).map((method) => ({
        id: method.id,
        methodType: method.method_type,
        provider: method.provider,
        accountName: method.account_name,
        accountNumber: method.account_number,
        referenceNumber: method.reference_number ?? "",
        isPrimary: method.is_primary,
      })),
      addedAt: saved.bank_info_added_at,
      updatedAt: saved.bank_info_updated_at,
      canEdit: false,
      editUnlocked: false,
      editableAt: sixMonthsAfter(saved.bank_info_updated_at).toISOString(),
    }, { headers: noStore });
  } catch (error) {
    console.error("Could not save user payout information.", error);
    return NextResponse.json({ error: "Could not save your payout information." }, { status: 503, headers: noStore });
  }
}
