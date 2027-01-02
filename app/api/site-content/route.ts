import { NextResponse } from "next/server";

import { createApiRequestDiagnostics } from "@/lib/api-request-diagnostics";
import { parseMarketplaceCardAppearanceSettings } from "@/lib/marketplace-card-settings";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { addWelcomeHeroImageUrls, parseWelcomeHeroSettings, WELCOME_HERO_BUCKET } from "@/lib/welcome-hero";

export const dynamic = "force-dynamic";

export async function GET() {
  const diagnostics = createApiRequestDiagnostics("/api/site-content");
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);
  try {
    const admin = createSupabaseAdminClient();
    const [{ data: settings, error: settingsError }, { data: headlines, error: headlinesError }] = await Promise.all([
      admin.from("marketplace_settings").select("swahili_enabled, homepage_headline_font_size, homepage_headline_speed_seconds, seller_cards_per_column, buyer_cards_per_column, marketplace_card_appearance, account_creation_disabled, non_admin_sign_in_disabled, marketplace_transactions_disabled, marketplace_contact_details_enabled, homepage_announcement, welcome_hero_hidden, welcome_hero_settings").eq("id", true).abortSignal(controller.signal).single(),
      admin.from("homepage_headlines").select("id, main_phrase, accent_phrase").order("created_at", { ascending: true }).order("id", { ascending: true }).abortSignal(controller.signal),
    ]);
    if (settingsError) throw settingsError;
    if (headlinesError) throw headlinesError;
    const welcomeHeroSettings = parseWelcomeHeroSettings(settings.welcome_hero_settings, true);
    if (!welcomeHeroSettings) throw new Error("Saved welcome hero settings are invalid.");
    const marketplaceCardAppearance = parseMarketplaceCardAppearanceSettings(settings.marketplace_card_appearance);
    if (!marketplaceCardAppearance) throw new Error("Saved marketplace card settings are invalid.");
    const heroStorage = admin.storage.from(WELCOME_HERO_BUCKET);
    return diagnostics.attach(NextResponse.json({
      swahiliEnabled: settings.swahili_enabled,
      headlineFontSize: settings.homepage_headline_font_size,
      headlineSpeedSeconds: settings.homepage_headline_speed_seconds,
      sellerCardsPerColumn: settings.seller_cards_per_column,
      buyerCardsPerColumn: settings.buyer_cards_per_column,
      marketplaceCardAppearance,
      accountCreationDisabled: settings.account_creation_disabled,
      nonAdminSignInDisabled: settings.non_admin_sign_in_disabled ?? false,
      marketplaceTransactionsDisabled: settings.marketplace_transactions_disabled,
      marketplaceContactDetailsEnabled: settings.marketplace_contact_details_enabled,
      homepageAnnouncement: settings.homepage_announcement ?? "",
      headlines: headlines ?? [],
      welcomeHeroHidden: settings.welcome_hero_hidden,
      welcomeHeroSettings: addWelcomeHeroImageUrls(welcomeHeroSettings, (path) => heroStorage.getPublicUrl(path).data.publicUrl),
    }, { headers: { "Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "no-store" } }));
  } catch (error) {
    diagnostics.logFailure(controller.signal.aborted ? "site_content_timeout" : "load_site_content", error);
    return diagnostics.attach(NextResponse.json({
      error: controller.signal.aborted
        ? "Homepage settings are taking too long to load. Please try again."
        : "Could not load homepage and language settings.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } }));
  } finally {
    clearTimeout(timeoutId);
  }
}
