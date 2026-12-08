import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";

export async function GET(request: Request) {
  try {
    const id = await getWebsiteAccountId(request);
    if (!id) return NextResponse.json({ account: null }, { headers: { "Cache-Control": "no-store" } });
    const { data, error } = await createSupabaseAdminClient().from("website_accounts")
      .select("id, username, display_name, nin, account_type, company_name, email, phone, delivery_country, delivery_region, delivery_district, delivery_address")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return NextResponse.json({ account: null }, { headers: { "Cache-Control": "no-store" } });
    const { nin, account_type, ...account } = data;
    return NextResponse.json({ account, ninRequired: account_type !== "company" && !nin }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Session lookup is temporarily unavailable." }, { status: 503 });
  }
}

export async function DELETE() {
  return NextResponse.json({ signedOut: true });
}
