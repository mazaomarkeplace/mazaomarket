import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

function isEmail(value: string) {
  return /^\S+@\S+\.\S+$/.test(value);
}

export async function GET() {
  try {
    const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
      .select("footer_contact_phone, footer_contact_email, footer_contact_updated_at")
      .eq("id", true)
      .single();
    if (error) throw error;
    return NextResponse.json({
      phone: data.footer_contact_phone,
      email: data.footer_contact_email,
      updatedAt: data.footer_contact_updated_at,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load footer contact details.", error);
    return NextResponse.json({
      error: "Could not load footer contact details. Apply supabase/footer-contact-settings.sql.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function PATCH(request: Request) {
  const authorized = await getAdminClient(request);
  if (!authorized) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const { data: { user }, error: userError } = await authorized.auth.getUser(token);
  if (userError || !user) return NextResponse.json({ error: "Admin session expired." }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid footer contact details." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Enter valid footer contact details." }, { status: 400 });
  }
  const values = body as Record<string, unknown>;
  if (typeof values.phone !== "string" || typeof values.email !== "string") {
    return NextResponse.json({ error: "Enter a phone number and email address." }, { status: 400 });
  }
  const phone = values.phone.trim();
  const email = values.email.trim();
  if (phone.length > 40 || (phone && !/^[0-9+().\-\s]+$/.test(phone))) {
    return NextResponse.json({ error: "Enter a valid phone number of 40 characters or fewer." }, { status: 400 });
  }
  if (email.length > 254 || (email && !isEmail(email))) {
    return NextResponse.json({ error: "Enter a valid email address of 254 characters or fewer." }, { status: 400 });
  }

  try {
    const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
      .update({
        footer_contact_phone: phone,
        footer_contact_email: email,
        footer_contact_updated_at: new Date().toISOString(),
        footer_contact_updated_by: user.id,
      })
      .eq("id", true)
      .select("footer_contact_phone, footer_contact_email, footer_contact_updated_at")
      .single();
    if (error) throw error;
    return NextResponse.json({
      phone: data.footer_contact_phone,
      email: data.footer_contact_email,
      updatedAt: data.footer_contact_updated_at,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not save footer contact details.", error);
    return NextResponse.json({
      error: "Could not save footer contact details. Confirm supabase/footer-contact-settings.sql has been applied.",
    }, { status: 503 });
  }
}
