import { NextResponse } from "next/server";

import { getAdminClient } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getStaffAccess } from "@/lib/staff-auth";
import { ownsStaffTaskClaim } from "@/lib/staff-task-claims";
import { recordStaffTaskCompletion } from "@/lib/staff-task-completions";
import { parseMarketplaceCardAppearanceSettings } from "@/lib/marketplace-card-settings";
import { syncDynamicTranslationSources } from "@/lib/translation-catalog";
import { addWelcomeHeroImageUrls, parseWelcomeHeroSettings, WELCOME_HERO_BUCKET } from "@/lib/welcome-hero";

function readObject(body: unknown): Record<string, unknown> | null {
  return typeof body === "object" && body !== null && !Array.isArray(body)
    ? body as Record<string, unknown>
    : null;
}

async function readBody(request: Request) {
  try {
    return readObject(await request.json());
  } catch {
    return null;
  }
}

function parseHeadline(values: Record<string, unknown>) {
  const mainPhrase = typeof values.mainPhrase === "string" ? values.mainPhrase.trim() : "";
  const accentPhrase = typeof values.accentPhrase === "string" ? values.accentPhrase.trim() : "";
  if ((!mainPhrase && !accentPhrase) || mainPhrase.length > 120 || accentPhrase.length > 120) return null;
  return { main_phrase: mainPhrase, accent_phrase: accentPhrase };
}

function parseId(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null;
}

export async function GET(request: Request) {
  try {
    const scope = new URL(request.url).searchParams.get("scope");
    const authorized = scope === "homepage"
      ? await getAdminClient(request, "homepage_headlines")
      : await getAdminClient(request);
    if (!authorized) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

    const admin = createSupabaseAdminClient();
    if (scope === "accounts") {
      const { data: settings, error } = await admin.from("marketplace_settings")
        .select("account_creation_disabled, non_admin_sign_in_disabled").eq("id", true).single();
      if (error) throw error;
      return NextResponse.json({
        accountCreationDisabled: settings.account_creation_disabled,
        nonAdminSignInDisabled: settings.non_admin_sign_in_disabled ?? false,
      }, { headers: { "Cache-Control": "no-store" } });
    }
    const headlinesQuery = admin.from("homepage_headlines")
      .select("id, main_phrase, accent_phrase")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    const heroStorage = admin.storage.from(WELCOME_HERO_BUCKET);
    if (scope === "homepage") {
      const [{ data: settings, error: settingsError }, { data: headlines, error: headlinesError }] = await Promise.all([
        admin.from("marketplace_settings")
          .select("homepage_headline_font_size, homepage_headline_speed_seconds, seller_cards_per_column, buyer_cards_per_column, marketplace_card_appearance, homepage_announcement, welcome_hero_hidden, welcome_hero_settings")
          .eq("id", true)
          .single(),
        headlinesQuery,
      ]);
      if (settingsError) throw settingsError;
      if (headlinesError) throw headlinesError;
      const welcomeHeroSettings = parseWelcomeHeroSettings(settings.welcome_hero_settings, true);
      if (!welcomeHeroSettings) throw new Error("Saved welcome hero settings are invalid.");
      const marketplaceCardAppearance = parseMarketplaceCardAppearanceSettings(settings.marketplace_card_appearance);
      if (!marketplaceCardAppearance) throw new Error("Saved marketplace card settings are invalid.");
      return NextResponse.json({
        headlineFontSize: settings.homepage_headline_font_size,
        headlineSpeedSeconds: settings.homepage_headline_speed_seconds,
        sellerCardsPerColumn: settings.seller_cards_per_column,
        buyerCardsPerColumn: settings.buyer_cards_per_column,
        marketplaceCardAppearance,
        homepageAnnouncement: settings.homepage_announcement ?? "",
        headlines: headlines ?? [],
        welcomeHeroHidden: settings.welcome_hero_hidden,
        welcomeHeroSettings: addWelcomeHeroImageUrls(welcomeHeroSettings, (path) => heroStorage.getPublicUrl(path).data.publicUrl),
      }, { headers: { "Cache-Control": "no-store" } });
    }

    const [{ data: settings, error: settingsError }, { data: headlines, error: headlinesError }] = await Promise.all([
      admin.from("marketplace_settings")
        .select("swahili_enabled, homepage_headline_font_size, homepage_headline_speed_seconds, seller_cards_per_column, buyer_cards_per_column, marketplace_card_appearance, account_creation_disabled, non_admin_sign_in_disabled, marketplace_transactions_disabled, marketplace_contact_details_enabled, homepage_announcement, welcome_hero_hidden, welcome_hero_settings")
        .eq("id", true)
        .single(),
      headlinesQuery,
    ]);
    if (settingsError) throw settingsError;
    if (headlinesError) throw headlinesError;
    const welcomeHeroSettings = parseWelcomeHeroSettings(settings.welcome_hero_settings, true);
    if (!welcomeHeroSettings) throw new Error("Saved welcome hero settings are invalid.");
    const marketplaceCardAppearance = parseMarketplaceCardAppearanceSettings(settings.marketplace_card_appearance);
    if (!marketplaceCardAppearance) throw new Error("Saved marketplace card settings are invalid.");
    return NextResponse.json({
      swahiliEnabled: settings.swahili_enabled,
      accountCreationDisabled: settings.account_creation_disabled,
      nonAdminSignInDisabled: settings.non_admin_sign_in_disabled ?? false,
      marketplaceTransactionsDisabled: settings.marketplace_transactions_disabled,
      marketplaceContactDetailsEnabled: settings.marketplace_contact_details_enabled,
      headlineFontSize: settings.homepage_headline_font_size,
      headlineSpeedSeconds: settings.homepage_headline_speed_seconds,
      sellerCardsPerColumn: settings.seller_cards_per_column,
      buyerCardsPerColumn: settings.buyer_cards_per_column,
      marketplaceCardAppearance,
      homepageAnnouncement: settings.homepage_announcement ?? "",
      headlines: headlines ?? [],
      welcomeHeroHidden: settings.welcome_hero_hidden,
      welcomeHeroSettings: addWelcomeHeroImageUrls(welcomeHeroSettings, (path) => heroStorage.getPublicUrl(path).data.publicUrl),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not load homepage and language settings." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  try {
    const values = await readBody(request);
    const accountSettingKeys = new Set(["accountCreationDisabled", "nonAdminSignInDisabled"]);
    const staffEditableKeys = new Set(["homepageAnnouncement", "headlineFontSize", "headlineSpeedSeconds", "sellerCardsPerColumn", "buyerCardsPerColumn"]);
    const accountSettingsRequested = values !== null && Object.keys(values).some((key) => accountSettingKeys.has(key));
    const marketplaceLayoutRequested = values !== null &&
      Object.keys(values).some((key) => key === "sellerCardsPerColumn" || key === "buyerCardsPerColumn");
    const staffPermission = accountSettingsRequested ? "accounts" : "homepage_headlines";
    const allowedStaffKeys = new Set([...accountSettingKeys, ...staffEditableKeys]);
    const hasOwnerOnlyChange = values !== null && Object.keys(values).some((key) => !allowedStaffKeys.has(key));
    const authorized = hasOwnerOnlyChange || accountSettingsRequested
      ? await getAdminClient(request)
      : await getAdminClient(request, staffPermission);
    if (!authorized) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const staff = accountSettingsRequested ? null : await getStaffAccess(request, staffPermission);
    if (staff && marketplaceLayoutRequested) {
      return NextResponse.json({ error: "Staff cannot change the marketplace layout." }, { status: 403 });
    }
    const taskType = accountSettingsRequested ? "account_setting" : "homepage_setting";
    if (staff && !await ownsStaffTaskClaim(authorized, staff.staffId, taskType, "homepage")) {
      return NextResponse.json({ error: `Claim ${accountSettingsRequested ? "account" : "homepage"} settings before editing them.` }, { status: 409 });
    }
    if (values && "marketplaceCardAppearance" in values) {
      if (Object.keys(values).length !== 1) {
        return NextResponse.json({ error: "Save marketplace card settings separately from other site settings." }, { status: 400 });
      }
      const appearance = parseMarketplaceCardAppearanceSettings(values.marketplaceCardAppearance);
      if (!appearance) return NextResponse.json({ error: "Marketplace card appearance settings are invalid." }, { status: 400 });
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ marketplace_card_appearance: appearance })
        .eq("id", true)
        .select("marketplace_card_appearance")
        .single();
      if (error) throw error;
      const savedAppearance = parseMarketplaceCardAppearanceSettings(data.marketplace_card_appearance);
      if (!savedAppearance) throw new Error("Saved marketplace card settings are invalid.");
      return NextResponse.json({ marketplaceCardAppearance: savedAppearance }, { headers: { "Cache-Control": "no-store" } });
    }
    if (typeof values?.accountCreationDisabled === "boolean") {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ account_creation_disabled: values.accountCreationDisabled })
        .eq("id", true)
        .select("account_creation_disabled")
        .single();
      if (error) throw error;
      await recordStaffTaskCompletion(authorized, staff, taskType, "homepage", "suspend_account_creation");
      return NextResponse.json({ accountCreationDisabled: data.account_creation_disabled }, { headers: { "Cache-Control": "no-store" } });
    }
    if (typeof values?.nonAdminSignInDisabled === "boolean") {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ non_admin_sign_in_disabled: values.nonAdminSignInDisabled })
        .eq("id", true)
        .select("non_admin_sign_in_disabled")
        .single();
      if (error) throw error;
      await recordStaffTaskCompletion(authorized, staff, taskType, "homepage", "suspend_user_sign_in");
      return NextResponse.json({ nonAdminSignInDisabled: data.non_admin_sign_in_disabled }, { headers: { "Cache-Control": "no-store" } });
    }
    if (typeof values?.marketplaceTransactionsDisabled === "boolean") {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ marketplace_transactions_disabled: values.marketplaceTransactionsDisabled })
        .eq("id", true)
        .select("marketplace_transactions_disabled")
        .single();
      if (error) throw error;
      return NextResponse.json(
        { marketplaceTransactionsDisabled: data.marketplace_transactions_disabled },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (typeof values?.marketplaceContactDetailsEnabled === "boolean") {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ marketplace_contact_details_enabled: values.marketplaceContactDetailsEnabled })
        .eq("id", true)
        .select("marketplace_contact_details_enabled")
        .single();
      if (error) throw error;
      return NextResponse.json(
        { marketplaceContactDetailsEnabled: data.marketplace_contact_details_enabled },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (typeof values?.welcomeHeroHidden === "boolean") {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ welcome_hero_hidden: values.welcomeHeroHidden })
        .eq("id", true)
        .select("welcome_hero_hidden")
        .single();
      if (error) throw error;
      await recordStaffTaskCompletion(authorized, staff, taskType, "homepage", "update_welcome_hero_visibility");
      return NextResponse.json({ welcomeHeroHidden: data.welcome_hero_hidden }, { headers: { "Cache-Control": "no-store" } });
    }
    if (values?.signOutAllUsers === true) {
      const admin = createSupabaseAdminClient();
      const { data: accounts, error: accountsError } = await admin.from("website_accounts")
        .select("id, session_version")
        .eq("is_active", true);
      if (accountsError) throw accountsError;

      const updates = (accounts ?? []).map((account) => {
        const nextVersion = Number.isSafeInteger(account.session_version) ? account.session_version + 1 : 1;
        return admin.from("website_accounts")
          .update({ session_version: nextVersion })
          .eq("id", account.id);
      });
      const results = await Promise.all(updates);
      const failed = results.find((result) => result.error);
      if (failed?.error) throw failed.error;
      return NextResponse.json({ signedOutUsers: (accounts ?? []).length }, { headers: { "Cache-Control": "no-store" } });
    }
    if (typeof values?.homepageAnnouncement === "string") {
      const announcement = values.homepageAnnouncement.trim().slice(0, 500);
      const admin = createSupabaseAdminClient();
      const { data, error } = await admin.from("marketplace_settings")
        .update({ homepage_announcement: announcement })
        .eq("id", true)
        .select("homepage_announcement")
        .single();
      if (error) throw error;
      await recordStaffTaskCompletion(authorized, staff, taskType, "homepage", "update_announcement");
      await syncDynamicTranslationSources(admin);
      return NextResponse.json({ homepageAnnouncement: data.homepage_announcement ?? "" }, { headers: { "Cache-Control": "no-store" } });
    }
    if (typeof values?.swahiliEnabled === "boolean") {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ swahili_enabled: values.swahiliEnabled })
        .eq("id", true)
        .select("swahili_enabled")
        .single();
      if (error) throw error;
      return NextResponse.json({ swahiliEnabled: data.swahili_enabled }, { headers: { "Cache-Control": "no-store" } });
    }
    if (values &&
      Number.isInteger(values.headlineFontSize) &&
      typeof values.headlineFontSize === "number" &&
      values.headlineFontSize >= 24 &&
      values.headlineFontSize <= 72) {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ homepage_headline_font_size: values.headlineFontSize })
        .eq("id", true)
        .select("homepage_headline_font_size")
        .single();
      if (error) throw error;
      await recordStaffTaskCompletion(authorized, staff, taskType, "homepage", "update_headline_font_size");
      return NextResponse.json({ headlineFontSize: data.homepage_headline_font_size }, { headers: { "Cache-Control": "no-store" } });
    }
    if (values && "headlineFontSize" in values) {
      return NextResponse.json({ error: "Choose a font size between 24 and 72 pixels." }, { status: 400 });
    }
    if (values && Number.isInteger(values.headlineSpeedSeconds) && typeof values.headlineSpeedSeconds === "number" && values.headlineSpeedSeconds >= 10 && values.headlineSpeedSeconds <= 120) {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ homepage_headline_speed_seconds: values.headlineSpeedSeconds })
        .eq("id", true)
        .select("homepage_headline_speed_seconds")
        .single();
      if (error) throw error;
      await recordStaffTaskCompletion(authorized, staff, taskType, "homepage", "update_headline_speed");
      return NextResponse.json({ headlineSpeedSeconds: data.homepage_headline_speed_seconds }, { headers: { "Cache-Control": "no-store" } });
    }
    if (values && "headlineSpeedSeconds" in values) {
      return NextResponse.json({ error: "Choose a phrase scroll duration between 10 and 120 seconds." }, { status: 400 });
    }
    if (values && Number.isSafeInteger(values.sellerCardsPerColumn) && typeof values.sellerCardsPerColumn === "number" && values.sellerCardsPerColumn >= 1) {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ seller_cards_per_column: values.sellerCardsPerColumn })
        .eq("id", true)
        .select("seller_cards_per_column")
        .single();
      if (error) throw error;
      await recordStaffTaskCompletion(authorized, staff, taskType, "homepage", "update_seller_card_layout");
      return NextResponse.json({ sellerCardsPerColumn: data.seller_cards_per_column }, { headers: { "Cache-Control": "no-store" } });
    }
    if (values && Number.isSafeInteger(values.buyerCardsPerColumn) && typeof values.buyerCardsPerColumn === "number" && values.buyerCardsPerColumn >= 1) {
      const { data, error } = await createSupabaseAdminClient().from("marketplace_settings")
        .update({ buyer_cards_per_column: values.buyerCardsPerColumn })
        .eq("id", true)
        .select("buyer_cards_per_column")
        .single();
      if (error) throw error;
      await recordStaffTaskCompletion(authorized, staff, taskType, "homepage", "update_buyer_card_layout");
      return NextResponse.json({ buyerCardsPerColumn: data.buyer_cards_per_column }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Choose a valid site setting." }, { status: 400 });
  } catch (error) {
    console.error("Could not update the site setting.", error);
    return NextResponse.json({ error: "Could not update the site setting." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const authorized = await getAdminClient(request, "homepage_headlines");
    if (!authorized) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const staff = await getStaffAccess(request, "homepage_headlines");
    if (staff && !await ownsStaffTaskClaim(authorized, staff.staffId, "homepage_setting", "homepage")) {
      return NextResponse.json({ error: "Claim homepage settings before editing them." }, { status: 409 });
    }
    const values = await readBody(request);
    if (!values) return NextResponse.json({ error: "Enter a valid homepage phrase." }, { status: 400 });
    const headline = parseHeadline(values);
    if (!headline) {
      return NextResponse.json({ error: "Add at least one phrase part and keep each part to 120 characters or fewer." }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.from("homepage_headlines").insert(headline)
      .select("id, main_phrase, accent_phrase").single();
    if (error) throw error;
    await recordStaffTaskCompletion(authorized, staff, "homepage_setting", data.id, "add_headline");
    await syncDynamicTranslationSources(admin);
    return NextResponse.json({ headline: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not save the homepage phrase.", error);
    return NextResponse.json({ error: "Could not save the homepage phrase." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  try {
    const authorized = await getAdminClient(request, "homepage_headlines");
    if (!authorized) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    const staff = await getStaffAccess(request, "homepage_headlines");
    if (staff && !await ownsStaffTaskClaim(authorized, staff.staffId, "homepage_setting", "homepage")) {
      return NextResponse.json({ error: "Claim homepage settings before editing them." }, { status: 409 });
    }
    const values = await readBody(request);
    const id = parseId(values?.id);
    if (!id) return NextResponse.json({ error: "Choose a valid homepage phrase." }, { status: 400 });

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.from("homepage_headlines")
      .delete().eq("id", id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Homepage phrase not found." }, { status: 404 });
    await recordStaffTaskCompletion(authorized, staff, "homepage_setting", id, "delete_headline");
    await syncDynamicTranslationSources(admin);
    return NextResponse.json({ deleted: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not delete the homepage phrase.", error);
    return NextResponse.json({ error: "Could not delete the homepage phrase." }, { status: 503 });
  }
}
