import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("legal_document_content")
      .select("english_terms_content, swahili_terms_content, terms_updated_at, english_privacy_security_content, swahili_privacy_security_content, privacy_security_updated_at")
      .eq("id", 1)
      .single();
    if (error) throw error;

    return NextResponse.json({
      terms: {
        englishContent: data.english_terms_content,
        swahiliContent: data.swahili_terms_content,
        updatedAt: data.terms_updated_at,
      },
      privacySecurity: {
        englishContent: data.english_privacy_security_content,
        swahiliContent: data.swahili_privacy_security_content,
        updatedAt: data.privacy_security_updated_at,
      },
    }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" } });
  } catch (error) {
    console.error("Could not load public legal documents.", error);
    return NextResponse.json({
      error: "Could not load the legal documents. Confirm supabase/legal-documents.sql has been run.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
