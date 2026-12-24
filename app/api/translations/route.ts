import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const revalidate = 0;

export async function GET() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);
  try {
    const admin = createSupabaseAdminClient();
    const pageSize = 500;
    const translations: { id: string; english_phrase: string; swahili_phrase: string }[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await admin.from("translation_pairs")
        .select("id, english_phrase, swahili_phrase")
        .order("english_phrase", { ascending: true })
        .range(offset, offset + pageSize - 1)
        .abortSignal(controller.signal);
      if (error) throw error;
      translations.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }
    return NextResponse.json({ translations }, {
      headers: { "Cache-Control": "no-store" },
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
