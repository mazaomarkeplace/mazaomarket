import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request) {
  try {
    const admin = await getAdminClient(request, "accounts");
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

    const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const { data: { user }, error: userError } = await admin.auth.getUser(token);
    if (userError || !user) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile?.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 403 });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid account type change review." }, { status: 400 });
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid account type change review." }, { status: 400 });
    }
    const values = body as Record<string, unknown>;
    const id = typeof values.id === "string" ? values.id : "";
    const approved = values.approved;
    const message = typeof values.message === "string" ? values.message.trim() : "";
    if (!uuidPattern.test(id) || typeof approved !== "boolean" ||
      (!approved && (!message || message.length > 1000)) || message.length > 1000) {
      return NextResponse.json({ error: "Enter valid account type change review details." }, { status: 400 });
    }

    const { error } = await admin.rpc("review_website_account_type_change_request", {
      p_request_id: id,
      p_reviewer_id: user.id,
      p_approved: approved,
      p_review_message: approved ? null : message,
    });
    if (error) {
      if (error.code === "P0002") return NextResponse.json({ error: error.message }, { status: 409 });
      if (error.code === "23505" && error.message.includes("website_accounts_company_registration_number_unique")) {
        return NextResponse.json({ error: "That company registration number is already assigned to another company account." }, { status: 409 });
      }
      if (error.code === "22023" || error.code === "23514") {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
      console.error("Could not review website account type change request.", error);
      return NextResponse.json({ error: "Could not review the account type change request." }, { status: 503 });
    }
    return NextResponse.json({ reviewed: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not review website account type change request.", error);
    return NextResponse.json({ error: "Could not review the account type change request." }, { status: 503 });
  }
}
