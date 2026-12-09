import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const revalidate = 30;

export async function GET() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("marketplace_settings")
      .select("auto_publish_submissions")
      .eq("id", true)
      .abortSignal(controller.signal)
      .single();
    if (error) throw error;
    return NextResponse.json(
      { autoPublishSubmissions: data.auto_publish_submissions },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" } },
    );
  } catch (error) {
    if (!controller.signal.aborted) console.error("Could not load automatic marketplace posting setting.", error);
    return NextResponse.json({
      error: controller.signal.aborted
        ? "The automatic posting setting is taking too long to load. Please try again."
        : "Could not load the posting setting. Run supabase/automatic-submission-publishing.sql.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function PATCH(request: Request) {
  const authorized = await getAdminClient(request);
  if (!authorized) return NextResponse.json({ error: "Owner administrator access required." }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Choose whether eligible submissions should publish automatically." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body) ||
    typeof (body as Record<string, unknown>).autoPublishSubmissions !== "boolean") {
    return NextResponse.json({ error: "Choose whether eligible submissions should publish automatically." }, { status: 400 });
  }

  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("marketplace_settings")
      .update({ auto_publish_submissions: (body as { autoPublishSubmissions: boolean }).autoPublishSubmissions })
      .eq("id", true)
      .select("auto_publish_submissions")
      .single();
    if (error) throw error;
    return NextResponse.json(
      { autoPublishSubmissions: data.auto_publish_submissions },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not update automatic marketplace posting setting.", error);
    return NextResponse.json({ error: "Could not save the posting setting. Run supabase/automatic-submission-publishing.sql." }, { status: 503 });
  }
}
