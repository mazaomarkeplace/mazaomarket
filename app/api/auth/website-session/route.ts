import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";

export async function GET(request: Request) {
  try {
    const id = await getWebsiteAccountId(request);
    if (!id) return NextResponse.json({ account: null }, { headers: { "Cache-Control": "no-store" } });
    const { data, error } = await createSupabaseAdminClient().from("website_accounts")
      .select("id, username, display_name, nin, sex, account_type, company_name, email, phone, email_edit_unlocked, phone_edit_unlocked, preferred_language, delivery_country, delivery_region, delivery_district, delivery_address")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return NextResponse.json({ account: null }, { headers: { "Cache-Control": "no-store" } });
    const { nin, sex, ...account } = data;
    const ninRequired = data.account_type !== "company" && !nin;
    const personalDetailsRequired = data.account_type !== "company" && !sex;
    return NextResponse.json({
      account,
      ninRequired,
      personalDetailsRequired,
      accountDetailsRequired: ninRequired || personalDetailsRequired,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Session lookup is temporarily unavailable." }, { status: 503 });
  }
}

export async function DELETE() {
  return NextResponse.json({ signedOut: true });
}
