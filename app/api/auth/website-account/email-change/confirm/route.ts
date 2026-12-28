import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

import { getPublicAppUrl } from "@/lib/public-app-url";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

function redirectToResult(status: "success" | "invalid" | "used" | "error", language: string) {
  const destination = new URL("/verify-email-change", getPublicAppUrl());
  destination.searchParams.set("status", status);
  destination.searchParams.set("lang", language);
  return NextResponse.redirect(destination, 303);
}

export async function POST(request: Request) {
  let token = "";
  let language = "en";
  try {
    const values = await request.formData();
    token = typeof values.get("token") === "string" ? String(values.get("token")) : "";
    language = values.get("lang") === "sw" ? "sw" : "en";
  } catch {
    return redirectToResult("invalid", language);
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return redirectToResult("invalid", language);
  }

  try {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const { data, error } = await createSupabaseAdminClient().rpc("complete_website_account_email_change", {
      p_token_hash: tokenHash,
    });
    if (error) {
      if (error.message.includes("EMAIL_ALREADY_IN_USE") || error.message.includes("EMAIL_ALREADY_CURRENT")) {
        return redirectToResult("used", language);
      }
      throw error;
    }
    return redirectToResult(data === true ? "success" : "invalid", language);
  } catch (error) {
    if (error instanceof Error && error.message.includes("website_accounts_email_case_insensitive_unique")) {
      return redirectToResult("used", language);
    }
    console.error("Could not confirm website account email change.", error);
    return redirectToResult("error", language);
  }
}
