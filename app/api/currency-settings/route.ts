import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const revalidate = 30;

export async function GET() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.from("marketplace_settings")
      .select("usd_enabled")
      .eq("id", true)
      .abortSignal(controller.signal)
      .single();
    if (error) throw error;
    return NextResponse.json({ usdEnabled: data.usd_enabled }, {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" },
    });
  } catch (error) {
    if (!controller.signal.aborted) console.error("Could not load marketplace currency settings.", error);
    return NextResponse.json({
      error: controller.signal.aborted
        ? "Marketplace currency settings are taking too long to load. Please try again."
        : "Could not load marketplace currency settings.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await getAdminClient(request);
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid currency setting." }, { status: 400 });
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid currency setting." }, { status: 400 });
    }
    const usdEnabled = (body as Record<string, unknown>).usdEnabled;
    if (typeof usdEnabled !== "boolean") {
      return NextResponse.json({ error: "Invalid currency setting." }, { status: 400 });
    }

    const { data, error } = await admin.from("marketplace_settings")
      .update({ usd_enabled: usdEnabled, updated_at: new Date().toISOString() })
      .eq("id", true)
      .select("usd_enabled")
      .single();
    if (error) throw error;
    return NextResponse.json({ usdEnabled: data.usd_enabled }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not update marketplace currency settings." }, { status: 503 });
  }
}
