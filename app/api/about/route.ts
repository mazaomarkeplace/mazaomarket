import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("about_page_content")
      .select("english_content, swahili_content, updated_at")
      .eq("id", 1)
      .single();
    if (error) throw error;

    return NextResponse.json({
      englishContent: data.english_content,
      swahiliContent: data.swahili_content,
      updatedAt: data.updated_at,
    }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" } });
  } catch (error) {
    console.error("Could not load public About page content.", error);
    return NextResponse.json({
      error: "Could not load the About page. Confirm supabase/about-page-content.sql has been run.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
