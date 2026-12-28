import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { emailTemplateCatalog, type EmailTemplateKey } from "@/lib/email-template-catalog";
import { sendGmailEmail } from "@/lib/gmail";

type EmailValues = Record<string, string>;

function getPlaceholders(value: string) {
  return (value.match(/\{\{[a-zA-Z][a-zA-Z0-9_]*\}\}/g) ?? []).sort();
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function renderTemplate(template: string, values: EmailValues) {
  const expected = getPlaceholders(template);
  const available = Object.keys(values).map((key) => `{{${key}}}`).sort();
  if (expected.some((placeholder) => !available.includes(placeholder))) {
    throw new Error("An email template is missing a required dynamic value.");
  }
  return template.replace(/\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}/g, (_match, key: string) => values[key]);
}

function renderHtml(text: string) {
  const escapedText = escapeHtml(text);
  const linkedText = escapedText.replace(/https?:\/\/[^\s<]+/g, (match) => {
    const url = match.replace(/[),.;!?]+$/, "");
    if (!url) return match;
    return `<a href="${url}">${url}</a>${match.slice(url.length)}`;
  });
  return linkedText.split(/\n{2,}/).filter(Boolean)
    .map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br>")}</p>`)
    .join("");
}

async function getRecipientLanguage(admin: SupabaseClient, recipient: string) {
  const email = recipient.trim().toLowerCase();
  const [{ data: account, error: accountError }, { data: profile, error: profileError }] = await Promise.all([
    admin.from("website_accounts").select("preferred_language").eq("email", email).maybeSingle(),
    admin.from("profiles").select("preferred_language").eq("email", email).maybeSingle(),
  ]);
  if (accountError) throw accountError;
  if (profileError) throw profileError;
  const language = account?.preferred_language ?? profile?.preferred_language;
  if (language === "en" || language === "sw") return language;
  if (language == null) return "en";
  throw new Error("The recipient has an unsupported email language preference.");
}

export async function sendLocalizedEmail(
  admin: SupabaseClient,
  options: { to: string; templateKey: EmailTemplateKey; values: EmailValues; language?: "en" | "sw" },
) {
  const definition = emailTemplateCatalog[options.templateKey];
  if (!definition) throw new Error(`Unknown email template: ${options.templateKey}`);

  let subjectTemplate = definition.subject;
  let bodyTemplate = definition.body;
  if ((options.language ?? await getRecipientLanguage(admin, options.to)) === "sw") {
    const { data: translation, error } = await admin.from("email_template_translations")
      .select("swahili_subject, swahili_body")
      .eq("template_key", options.templateKey)
      .maybeSingle();
    if (error) throw error;
    if (translation) {
      if (
        getPlaceholders(definition.subject).join("\n") !== getPlaceholders(translation.swahili_subject).join("\n") ||
        getPlaceholders(definition.body).join("\n") !== getPlaceholders(translation.swahili_body).join("\n")
      ) {
        throw new Error(`The Swahili translation for ${options.templateKey} does not preserve its placeholders.`);
      }
      subjectTemplate = translation.swahili_subject;
      bodyTemplate = translation.swahili_body;
    }
  }

  const subject = renderTemplate(subjectTemplate, options.values);
  const text = renderTemplate(bodyTemplate, options.values);
  await sendGmailEmail({ to: options.to, subject, text, html: renderHtml(text) });
}
