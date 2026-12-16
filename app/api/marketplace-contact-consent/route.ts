import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";

export async function GET(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in to manage contact sharing." }, { status: 401 });

  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("website_accounts")
      .select("marketplace_contact_sharing_consent")
      .eq("id", accountId)
      .single();
    if (error) throw error;
    return NextResponse.json(
      { consent: data.marketplace_contact_sharing_consent === true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not load marketplace contact-sharing consent.", error);
    return NextResponse.json({ error: "Could not load your contact-sharing preference." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in to manage contact sharing." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid contact-sharing preference." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body) ||
    typeof (body as Record<string, unknown>).consent !== "boolean") {
    return NextResponse.json({ error: "Choose whether to allow contact sharing." }, { status: 400 });
  }

  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("website_accounts")
      .update({ marketplace_contact_sharing_consent: (body as { consent: boolean }).consent })
      .eq("id", accountId)
      .select("marketplace_contact_sharing_consent")
      .single();
    if (error) throw error;
    return NextResponse.json(
      { consent: data.marketplace_contact_sharing_consent === true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not save marketplace contact-sharing consent.", error);
    return NextResponse.json({ error: "Could not save your contact-sharing preference." }, { status: 503 });
  }
}
