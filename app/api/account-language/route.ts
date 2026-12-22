import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";

export async function PATCH(request: Request) {
  try {
    let values: unknown;
    try {
      values = await request.json();
    } catch {
      return NextResponse.json({ error: "Choose a valid language." }, { status: 400 });
    }
    if (typeof values !== "object" || values === null || Array.isArray(values)) {
      return NextResponse.json({ error: "Choose a valid language." }, { status: 400 });
    }
    const language = (values as Record<string, unknown>).language;
    if (language !== "en" && language !== "sw") {
      return NextResponse.json({ error: "Choose English or Swahili." }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const websiteAccountId = await getWebsiteAccountId(request);
    if (websiteAccountId) {
      const { error } = await admin.from("website_accounts")
        .update({ preferred_language: language })
        .eq("id", websiteAccountId);
      if (error) throw error;
      return NextResponse.json({ language });
    }

    const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return NextResponse.json({ error: "Sign in to save your email language." }, { status: 401 });
    const { data: { user }, error: userError } = await admin.auth.getUser(token);
    if (userError || !user) return NextResponse.json({ error: "Your session has ended. Please sign in again." }, { status: 401 });
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile?.role !== "admin" && profile?.role !== "staff") {
      return NextResponse.json({ error: "Sign in to an account to save your email language." }, { status: 403 });
    }
    const { error: updateError } = await admin.from("profiles")
      .update({ preferred_language: language })
      .eq("id", user.id);
    if (updateError) throw updateError;
    return NextResponse.json({ language });
  } catch (error) {
    console.error("Could not save the account language preference.", error);
    return NextResponse.json({ error: "Could not save your email language preference." }, { status: 503 });
  }
}
