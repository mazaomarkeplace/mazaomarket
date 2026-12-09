import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const revalidate = 30;

export async function GET() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);
  try {
    const { data, error } = await createSupabaseAdminClient().from("translation_pairs")
      .select("id, english_phrase, swahili_phrase")
      .order("english_phrase", { ascending: true })
      .abortSignal(controller.signal);
    if (error) throw error;
    return NextResponse.json({ translations: data ?? [] }, {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" },
    });
  } catch (error) {
    console.error("Could not load language translations.", error);
    return NextResponse.json({
      error: controller.signal.aborted
        ? "Language translations are taking too long to load. Please try again."
        : "Could not load language translations.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    clearTimeout(timeoutId);
  }
}
