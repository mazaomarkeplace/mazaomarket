import { NextResponse } from "next/server";

import { sendLocalizedEmail } from "@/lib/email-localization";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { isTanzaniaNinFormat } from "@/lib/tanzania-nin";
import { generateWebsiteAccountUsername } from "@/lib/website-account-username";
import { hashWebsitePassword } from "@/lib/website-session";

export async function POST(request: Request) {
  let values: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) throw new Error("Invalid request");
    values = body as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid account details." }, { status: 400 });
  }

  const requestedAccountType = values.accountType === undefined ? "individual_trader" : values.accountType;
  const accountType = requestedAccountType === "individual" ? "individual_trader" : requestedAccountType;
  if (accountType !== "individual_trader" && accountType !== "farmer_producer" && accountType !== "company") {
    return NextResponse.json({ error: "Choose a Farmer/Producer, Individual Trader, or Company account." }, { status: 400 });
  }
  const firstName = typeof values.firstName === "string" ? values.firstName.trim() : "";
  const middleName = typeof values.middleName === "string" ? values.middleName.trim() : "";
  const surname = typeof values.surname === "string" ? values.surname.trim() : "";
  const sex = typeof values.sex === "string" ? values.sex : "";
  const companyName = typeof values.companyName === "string" ? values.companyName.trim() : "";
  const companyRegistrationNumber = typeof values.companyRegistrationNumber === "string" ? values.companyRegistrationNumber.trim() : "";
  const companyRepresentativeName = typeof values.companyRepresentativeName === "string" ? values.companyRepresentativeName.trim() : "";
  const email = typeof values.email === "string" ? values.email.trim().toLowerCase() : "";
  const phone = typeof values.phone === "string" ? values.phone.trim() : "";
  const nin = typeof values.nin === "string" ? values.nin.trim() : "";
  const deliveryCountry = typeof values.country === "string" ? values.country.trim() : "";
  const deliveryRegion = typeof values.region === "string" ? values.region.trim() : "";
  const deliveryDistrict = typeof values.district === "string" ? values.district.trim() : "";
  const deliveryAddress = typeof values.address === "string" ? values.address.trim() : "";
  const password = typeof values.password === "string" ? values.password : "";
  const preferredLanguage = values.preferredLanguage === "sw" ? "sw" : values.preferredLanguage === "en" || values.preferredLanguage === undefined ? "en" : null;
  if (!preferredLanguage) return NextResponse.json({ error: "Choose English or Swahili." }, { status: 400 });
  if (values.termsAccepted !== true || values.privacySecurityAccepted !== true) {
    return NextResponse.json({ error: "Accept the Terms and Conditions and Privacy and Security Policy before creating an account." }, { status: 400 });
  }
  const validIdentity = accountType === "company"
    ? Boolean(companyName && companyName.length <= 160 && companyRegistrationNumber && companyRegistrationNumber.length <= 100
      && companyRepresentativeName && companyRepresentativeName.length <= 120)
    : Boolean(firstName && surname && firstName.length <= 100 && middleName.length <= 100 && surname.length <= 100 &&
      ["male", "female", "prefer_not_to_say"].includes(sex) && isTanzaniaNinFormat(nin));
  if (!validIdentity || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254 || !phone || phone.length > 40 ||
    !deliveryCountry || deliveryCountry.length > 100 || !deliveryRegion || deliveryRegion.length > 100 ||
    !deliveryDistrict || deliveryDistrict.length > 100 || !deliveryAddress || deliveryAddress.length > 300 ||
    password.length < 8 || password.length > 256) {
    return NextResponse.json({ error: "Check the account details and try again." }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: settings, error: settingsError } = await admin.from("marketplace_settings")
      .select("account_creation_disabled").eq("id", true).maybeSingle();
    if (settingsError) throw settingsError;
    if (settings?.account_creation_disabled) {
      return NextResponse.json({ error: "Account creation is suspended for now. Please try again later." }, { status: 403 });
    }
    const { data: legalDocuments, error: legalDocumentsError } = await admin.from("legal_document_content")
      .select("english_terms_content, swahili_terms_content, terms_updated_at, english_privacy_security_content, swahili_privacy_security_content, privacy_security_updated_at")
      .eq("id", 1)
      .maybeSingle();
    if (legalDocumentsError || !legalDocuments ||
      !legalDocuments.english_terms_content.trim() || !legalDocuments.swahili_terms_content.trim() ||
      !legalDocuments.english_privacy_security_content.trim() || !legalDocuments.swahili_privacy_security_content.trim()) {
      console.error("Could not verify the current legal documents for account creation.", legalDocumentsError);
      return NextResponse.json({
        error: "Account creation is temporarily unavailable because the current legal documents could not be verified.",
      }, { status: 503 });
    }
    const acceptedAt = new Date().toISOString();
    const passwordHash = await hashWebsitePassword(password);
    const displayName = accountType === "company" ? companyName : [firstName, middleName, surname].filter(Boolean).join(" ");
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const username = generateWebsiteAccountUsername();
      const { data, error } = await admin.from("website_accounts").insert({
        display_name: displayName,
        username,
        email,
        phone,
        account_type: accountType,
        company_name: accountType === "company" ? companyName : null,
        company_registration_number: accountType === "company" ? companyRegistrationNumber : null,
        company_representative_name: accountType === "company" ? companyRepresentativeName : null,
        nin: accountType !== "company" ? nin : null,
        middle_name: accountType !== "company" && middleName ? middleName : null,
        sex: accountType !== "company" ? sex : null,
        delivery_country: deliveryCountry,
        delivery_region: deliveryRegion,
        delivery_district: deliveryDistrict,
        delivery_address: deliveryAddress,
        preferred_language: preferredLanguage,
        terms_accepted_at: acceptedAt,
        terms_accepted_version: legalDocuments.terms_updated_at,
        privacy_security_accepted_at: acceptedAt,
        privacy_security_accepted_version: legalDocuments.privacy_security_updated_at,
        password_hash: passwordHash,
      }).select("id, username").maybeSingle();
      if (data) {
        try {
          const greetingName = accountType === "company" ? companyRepresentativeName : firstName;
          await sendLocalizedEmail(admin, {
            to: email,
            templateKey: "website_account_username",
            values: { greetingName, username: data.username },
          });
        } catch {
          const { error: cleanupError } = await admin.from("website_accounts").delete().eq("id", data.id);
          return NextResponse.json(
            {
              error: cleanupError
                ? "We could not email your username. Please contact support before trying again."
                : "We could not email your username, so your account was not completed. Please try again shortly.",
            },
            { status: 503 },
          );
        }

        return NextResponse.json({ email }, { status: 201 });
      }
      if (error?.code !== "23505") {
        return NextResponse.json({ error: "Account creation is temporarily unavailable." }, { status: 503 });
      }
      if (error.message.includes("website_accounts_email_case_insensitive_unique")) {
        return NextResponse.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 });
      }
      if (error.message.includes("website_accounts_company_registration_number_unique")) {
        return NextResponse.json({ error: "A company account with this registration number already exists." }, { status: 409 });
      }
      const { data: existingEmail, error: lookupError } = await admin.from("website_accounts")
        .select("id")
        .eq("email", email)
        .maybeSingle();
      if (lookupError) return NextResponse.json({ error: "Account creation is temporarily unavailable." }, { status: 503 });
      if (existingEmail) {
        return NextResponse.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 });
      }
    }
    return NextResponse.json({ error: "Could not generate a username. Please try again." }, { status: 503 });
  } catch (error) {
    console.error("Could not create website account.", error);
    return NextResponse.json({ error: "Account creation is temporarily unavailable." }, { status: 503 });
  }
}
