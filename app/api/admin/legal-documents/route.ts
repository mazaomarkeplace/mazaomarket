import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

const MAX_DOCUMENT_LENGTH = 30000;
const selectedColumns = "english_terms_content, swahili_terms_content, terms_updated_at, english_privacy_security_content, swahili_privacy_security_content, privacy_security_updated_at";

function documentResponse(data: {
  english_terms_content: string;
  swahili_terms_content: string;
  terms_updated_at: string;
  english_privacy_security_content: string;
  swahili_privacy_security_content: string;
  privacy_security_updated_at: string;
}) {
  return {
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
  };
}

export async function GET(request: Request) {
  const authorized = await getAdminClient(request);
  if (!authorized) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("legal_document_content")
      .select(selectedColumns)
      .eq("id", 1)
      .single();
    if (error) throw error;
    return NextResponse.json(documentResponse(data), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load admin legal documents.", error);
    return NextResponse.json({
      error: "Could not load the legal documents. Confirm supabase/legal-documents.sql has been run.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function PATCH(request: Request) {
  const authorized = await getAdminClient(request);
  if (!authorized) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  let values: unknown;
  try {
    values = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid legal document content." }, { status: 400 });
  }
  if (typeof values !== "object" || values === null || Array.isArray(values)) {
    return NextResponse.json({ error: "Enter valid legal document content." }, { status: 400 });
  }

  const body = values as Record<string, unknown>;
  if (Object.keys(body).some((key) => !["section", "englishContent", "swahiliContent"].includes(key))) {
    return NextResponse.json({ error: "Save only one legal document at a time." }, { status: 400 });
  }
  const section = body.section;
  if (section !== "terms" && section !== "privacySecurity") {
    return NextResponse.json({ error: "Choose Terms and Conditions or Privacy and Security." }, { status: 400 });
  }
  const englishContent = body.englishContent;
  const swahiliContent = body.swahiliContent;
  if (typeof englishContent !== "string" || typeof swahiliContent !== "string" ||
    !englishContent.trim() || !swahiliContent.trim() ||
    englishContent.length > MAX_DOCUMENT_LENGTH || swahiliContent.length > MAX_DOCUMENT_LENGTH) {
    return NextResponse.json({
      error: `Enter both language versions. Each version must be ${MAX_DOCUMENT_LENGTH.toLocaleString()} characters or fewer.`,
    }, { status: 400 });
  }

  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const { data: { user }, error: userError } = await authorized.auth.getUser(token);
  if (userError || !user) return NextResponse.json({ error: "Admin session expired." }, { status: 403 });

  const updatedAt = new Date().toISOString();
  const updatedContent = section === "terms"
    ? {
      english_terms_content: englishContent,
      swahili_terms_content: swahiliContent,
      terms_updated_at: updatedAt,
    }
    : {
      english_privacy_security_content: englishContent,
      swahili_privacy_security_content: swahiliContent,
      privacy_security_updated_at: updatedAt,
    };
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("legal_document_content")
      .update({ ...updatedContent, updated_at: updatedAt, updated_by: user.id })
      .eq("id", 1)
      .select(selectedColumns)
      .single();
    if (error) throw error;
    return NextResponse.json(documentResponse(data), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not save admin legal documents.", error);
    return NextResponse.json({
      error: "Could not save the legal document. Confirm supabase/legal-documents.sql has been run.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
