import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export async function GET() {
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("marketplace_settings")
      .select("auto_publish_submissions")
      .eq("id", true)
      .single();
    if (error) throw error;
    return NextResponse.json(
      { autoPublishSubmissions: data.auto_publish_submissions },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not load automatic marketplace posting setting.", error);
    return NextResponse.json({ error: "Could not load the posting setting. Run supabase/automatic-submission-publishing.sql." }, { status: 503 });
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
