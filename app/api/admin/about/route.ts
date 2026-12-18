import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

const MAX_CONTENT_LENGTH = 30000;
const selectedColumns = "english_content, swahili_content, updated_at";

function contentResponse(data: {
  english_content: string;
  swahili_content: string;
  updated_at: string;
}) {
  return {
    englishContent: data.english_content,
    swahiliContent: data.swahili_content,
    updatedAt: data.updated_at,
  };
}

export async function GET(request: Request) {
  const authorized = await getAdminClient(request);
  if (!authorized) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("about_page_content")
      .select(selectedColumns)
      .eq("id", 1)
      .single();
    if (error) throw error;
    return NextResponse.json(contentResponse(data), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load admin About page content.", error);
    return NextResponse.json({
      error: "Could not load the About page. Confirm supabase/about-page-content.sql has been run.",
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
    return NextResponse.json({ error: "Enter valid About page content." }, { status: 400 });
  }
  if (typeof values !== "object" || values === null || Array.isArray(values)) {
    return NextResponse.json({ error: "Enter valid About page content." }, { status: 400 });
  }

  const body = values as Record<string, unknown>;
  if (Object.keys(body).some((key) => !["englishContent", "swahiliContent"].includes(key))) {
    return NextResponse.json({ error: "Save only About page content." }, { status: 400 });
  }
  const englishContent = body.englishContent;
  const swahiliContent = body.swahiliContent;
  if (typeof englishContent !== "string" || typeof swahiliContent !== "string" ||
    !englishContent.trim() || !swahiliContent.trim() ||
    englishContent.length > MAX_CONTENT_LENGTH || swahiliContent.length > MAX_CONTENT_LENGTH) {
    return NextResponse.json({
      error: `Enter both language versions. Each version must be ${MAX_CONTENT_LENGTH.toLocaleString()} characters or fewer.`,
    }, { status: 400 });
  }

  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const { data: { user }, error: userError } = await authorized.auth.getUser(token);
  if (userError || !user) return NextResponse.json({ error: "Admin session expired." }, { status: 403 });

  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("about_page_content")
      .update({
        english_content: englishContent,
        swahili_content: swahiliContent,
        updated_at: new Date().toISOString(),
        updated_by: user.id,
      })
      .eq("id", 1)
      .select(selectedColumns)
      .single();
    if (error) throw error;
    return NextResponse.json(contentResponse(data), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not save admin About page content.", error);
    return NextResponse.json({
      error: "Could not save the About page. Confirm supabase/about-page-content.sql has been run.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
