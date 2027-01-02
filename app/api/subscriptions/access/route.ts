import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";
import { hasWebsiteSubscriptionAccess } from "@/lib/website-subscription-access";

export async function GET(request: Request) {
  try {
    const accountId = await getWebsiteAccountId(request);
    if (!accountId) return NextResponse.json({ error: "Sign in to verify subscription access." }, { status: 401 });

    const hasAccess = await hasWebsiteSubscriptionAccess(createSupabaseAdminClient(), accountId);
    return NextResponse.json({ hasAccess }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not verify subscription access.", error);
    return NextResponse.json({ error: "Could not verify subscription access." }, { status: 503 });
  }
}
