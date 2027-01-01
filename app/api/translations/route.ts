import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

import { createApiRequestDiagnostics } from "@/lib/api-request-diagnostics";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const maxDuration = 15;

export async function GET(request: Request) {
  const diagnostics = createApiRequestDiagnostics("/api/translations");
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10_000);
  try {
    const admin = createSupabaseAdminClient();
    const pageSize = 500;
    const translations: { id: string; english_phrase: string; swahili_phrase: string }[] = [];
    const fetchPage = async (offset: number) => {
      const { data, error } = await admin.from("translation_pairs")
        .select("id, english_phrase, swahili_phrase")
        .order("english_phrase", { ascending: true })
        .range(offset, offset + pageSize - 1)
        .abortSignal(controller.signal);
      if (error) throw error;
      return data ?? [];
    };
    let page = await fetchPage(0);
    translations.push(...page);
    let offset = pageSize;
    while (page.length === pageSize) {
      const nextPages = await Promise.all([
        fetchPage(offset),
        fetchPage(offset + pageSize),
      ]);
      nextPages.forEach((nextPage) => translations.push(...nextPage));
      offset += pageSize * nextPages.length;
      page = nextPages[nextPages.length - 1];
    }
    const body = JSON.stringify({ translations });
    const etag = `"${createHash("sha256").update(body).digest("hex")}"`;
    const forceRefresh = new URL(request.url).searchParams.has("refresh");
    const cacheControl = forceRefresh
      ? "private, no-store"
      : "public, max-age=0, s-maxage=300, stale-while-revalidate=600";
    const headers = { "Cache-Control": cacheControl, ETag: etag };
    const ifNoneMatch = request.headers.get("if-none-match");
    const etagMatches = !forceRefresh && ifNoneMatch?.split(",").some((tag) => {
      const normalizedTag = tag.trim();
      return normalizedTag === "*" || normalizedTag === etag || normalizedTag === `W/${etag}`;
    });
    if (etagMatches) {
      return diagnostics.attach(new NextResponse(null, { status: 304, headers }));
    }
    return diagnostics.attach(new NextResponse(body, {
      headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
    }));
  } catch (error) {
    diagnostics.logFailure(controller.signal.aborted ? "translations_timeout" : "load_translations", error);
    return diagnostics.attach(NextResponse.json({
      error: controller.signal.aborted
        ? "Language translations are taking too long to load. Please try again."
        : "Could not load language translations.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } }));
  } finally {
    clearTimeout(timeoutId);
  }
}
