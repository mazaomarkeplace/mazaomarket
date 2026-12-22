import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { emailTemplateCatalog, type EmailTemplateKey } from "@/lib/email-template-catalog";
import { getStaffAccess } from "@/lib/staff-auth";
import { ownsStaffTaskClaim } from "@/lib/staff-task-claims";
import { recordStaffTaskCompletion } from "@/lib/staff-task-completions";

function isEmailTemplateKey(value: unknown): value is EmailTemplateKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(emailTemplateCatalog, value);
}

function getPlaceholders(value: string) {
  return (value.match(/\{\{[a-zA-Z][a-zA-Z0-9_]*\}\}/g) ?? []).sort();
}

function validTranslation(templateKey: EmailTemplateKey, subject: unknown, body: unknown) {
  if (typeof subject !== "string" || typeof body !== "string") return false;
  const definition = emailTemplateCatalog[templateKey];
  return subject.trim().length > 0 &&
    subject.length <= 2000 &&
    body.trim().length > 0 &&
    body.length <= 30000 &&
    getPlaceholders(subject).join("\n") === getPlaceholders(definition.subject).join("\n") &&
    getPlaceholders(body).join("\n") === getPlaceholders(definition.body).join("\n");
}

async function readValues(request: Request) {
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null && !Array.isArray(body)
      ? body as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const admin = await getAdminClient(request, "translations");
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const { data, error } = await admin.from("email_template_translations")
      .select("template_key, swahili_subject, swahili_body, updated_at")
      .order("template_key");
    if (error) throw error;
    return NextResponse.json({
      templates: emailTemplateCatalog,
      translations: data ?? [],
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load email template translations.", error);
    return NextResponse.json({ error: "Could not load email template translations." }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  try {
    const admin = await getAdminClient(request, "translations");
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const values = await readValues(request);
    const templateKey = values && isEmailTemplateKey(values.template_key) ? values.template_key : null;
    const swahiliSubject = typeof values?.swahili_subject === "string" ? values.swahili_subject : null;
    const swahiliBody = typeof values?.swahili_body === "string" ? values.swahili_body : null;
    if (!templateKey || !swahiliSubject || !swahiliBody || !validTranslation(templateKey, swahiliSubject, swahiliBody)) {
      return NextResponse.json({
        error: "Enter a subject and full email body, and preserve every {{placeholder}} exactly.",
      }, { status: 400 });
    }

    const staff = await getStaffAccess(request, "translations");
    if (staff && (
      values?.catalogTaskId !== templateKey ||
      !await ownsStaffTaskClaim(admin, staff.staffId, "email_template", templateKey)
    )) {
      return NextResponse.json({ error: "Claim this email template before saving its translation." }, { status: 409 });
    }

    const { data, error } = await admin.from("email_template_translations").upsert({
      template_key: templateKey,
      swahili_subject: swahiliSubject.trim(),
      swahili_body: swahiliBody.trim(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "template_key" })
      .select("template_key, swahili_subject, swahili_body, updated_at")
      .single();
    if (error) throw error;
    await recordStaffTaskCompletion(admin, staff, "email_template", data.template_key, "save_email_translation");
    return NextResponse.json({ translation: data });
  } catch (error) {
    console.error("Could not save an email template translation.", error);
    return NextResponse.json({ error: "Could not save the email template translation." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await getAdminClient(request, "translations");
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const values = await readValues(request);
    if (!values || !isEmailTemplateKey(values.template_key)) {
      return NextResponse.json({ error: "Choose a valid email template." }, { status: 400 });
    }

    const staff = await getStaffAccess(request, "translations");
    if (staff && !await ownsStaffTaskClaim(admin, staff.staffId, "email_template", values.template_key)) {
      return NextResponse.json({ error: "Claim this email template before removing its translation." }, { status: 409 });
    }

    const { data, error } = await admin.from("email_template_translations")
      .delete()
      .eq("template_key", values.template_key)
      .select("template_key")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Email translation not found." }, { status: 404 });
    await recordStaffTaskCompletion(admin, staff, "email_template", data.template_key, "remove_email_translation");
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Could not remove an email template translation.", error);
    return NextResponse.json({ error: "Could not remove the email template translation." }, { status: 503 });
  }
}
