import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { sendLocalizedEmail } from "@/lib/email-localization";
import { getPublicAppUrl } from "@/lib/public-app-url";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getEmailChangeErrorResponse(message: string) {
  if (message.includes("EMAIL_ALREADY_IN_USE") || message.includes("website_accounts_email_case_insensitive_unique")) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }
  if (message.includes("EMAIL_ALREADY_CURRENT")) {
    return NextResponse.json({ error: "That is already your current email address." }, { status: 400 });
  }
  if (message.includes("EMAIL_CHANGE_RATE_LIMITED")) {
    return NextResponse.json({ error: "Wait one minute before requesting another verification link." }, { status: 429 });
  }
  return null;
}

export async function PATCH(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) {
    return NextResponse.json({ error: "Sign in to update your account details." }, { status: 401 });
  }

  let values: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error("Invalid request");
    values = body as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Enter the account detail you want to update." }, { status: 400 });
  }

  const field = values.field;
  const value = typeof values.value === "string" ? values.value.trim() : "";
  if (field === "phone") {
    if (!value || value.length > 40) {
      return NextResponse.json({ error: "Enter a phone number of 40 characters or fewer." }, { status: 400 });
    }
    try {
      const { data, error } = await createSupabaseAdminClient().rpc("save_website_account_phone_change", {
        p_account_id: accountId,
        p_phone: value,
      });
      if (error) {
        if (error.message.includes("PHONE_ALREADY_CURRENT")) {
          return NextResponse.json({ error: "That is already your current phone number." }, { status: 400 });
        }
        if (error.message.includes("INVALID_PHONE_NUMBER")) {
          return NextResponse.json({ error: "Enter a valid phone number of 40 characters or fewer." }, { status: 400 });
        }
        throw error;
      }
      const updated = Array.isArray(data) ? data[0] : null;
      if (typeof updated !== "object" || updated === null || updated.phone !== value || updated.phone_edit_unlocked !== false) {
        return NextResponse.json({ error: "Phone number editing is not enabled for this account." }, { status: 403 });
      }
      return NextResponse.json({ saved: true, phone: updated.phone }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      console.error("Could not update website account phone number.", error);
      return NextResponse.json({ error: "Could not update your phone number. Please try again." }, { status: 503 });
    }
  }

  if (field !== "email") {
    return NextResponse.json({ error: "Choose a valid account detail to update." }, { status: 400 });
  }
  const email = value.toLowerCase();
  if (!emailPattern.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: account, error: accountError } = await admin.from("website_accounts")
      .select("display_name, email, email_edit_unlocked, preferred_language")
      .eq("id", accountId)
      .maybeSingle();
    if (accountError) throw accountError;
    if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    if (!account.email_edit_unlocked) {
      return NextResponse.json({ error: "Email address editing is not enabled for this account." }, { status: 403 });
    }
    if (account.email.trim().toLowerCase() === email) {
      return NextResponse.json({ error: "That is already your current email address." }, { status: 400 });
    }

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const language = account.preferred_language === "sw" ? "sw" : "en";
    const confirmationUrl = new URL("/verify-email-change", getPublicAppUrl());
    confirmationUrl.searchParams.set("token", token);
    confirmationUrl.searchParams.set("lang", language);
    const { data: issued, error: issueError } = await admin.rpc("issue_website_account_email_change", {
      p_account_id: accountId,
      p_new_email: email,
      p_token_hash: tokenHash,
      p_expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    });
    if (issueError) {
      const response = getEmailChangeErrorResponse(issueError.message);
      if (response) return response;
      throw issueError;
    }
    if (issued !== true) {
      return NextResponse.json({ error: "Email address editing is no longer enabled for this account." }, { status: 403 });
    }

    try {
      await sendLocalizedEmail(admin, {
        to: email,
        templateKey: "website_account_email_change",
        values: { displayName: account.display_name, confirmationUrl: confirmationUrl.toString() },
        language,
      });
    } catch (error) {
      const { error: cleanupError } = await admin.from("website_account_email_change_requests")
        .delete()
        .eq("account_id", accountId)
        .eq("token_hash", tokenHash);
      if (cleanupError) console.error("Could not remove an unsent account email change token.", cleanupError);
      console.error("Could not send website account email verification.", error);
      return NextResponse.json({ error: "The verification email could not be sent. Please try again later." }, { status: 503 });
    }

    return NextResponse.json({ verificationSent: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error) {
      const response = getEmailChangeErrorResponse(error.message);
      if (response) return response;
    }
    console.error("Could not request website account email change.", error);
    return NextResponse.json({ error: "Could not request an email address change. Please try again." }, { status: 503 });
  }
}
