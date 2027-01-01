import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

import { publicTranslationPhrases } from "@/lib/public-translation-catalog";
import { normalizeTranslationPhrase } from "@/lib/translation-phrase-normalization";
import { parseWelcomeHeroSettings, type WelcomeHeroSettings } from "@/lib/welcome-hero";

export type PendingTranslationPhrase = {
  english_phrase: string;
  taskId: string;
};

export function getWelcomeHeroTranslationPhrases(settings: WelcomeHeroSettings) {
  const slidePhrases = settings.slides.length
    ? settings.slides.flatMap((slide) => [
      slide.headline.trim() ? slide.headline : settings.headline,
      slide.description.trim() ? slide.description : settings.description,
    ])
    : [settings.headline, settings.description];
  return [
    settings.eyebrow,
    ...slidePhrases,
    settings.sellLabel,
    settings.requestLabel,
    settings.exploreLinkLabel,
    settings.buyerBrowseLinkLabel,
  ].filter((phrase) => phrase.trim());
}

async function getDynamicTranslationSources(admin: SupabaseClient) {
  const [{ data: headlines, error: headlinesError }, { data: settings, error: settingsError }] = await Promise.all([
    admin.from("homepage_headlines").select("id, main_phrase, accent_phrase"),
    admin.from("marketplace_settings").select("homepage_announcement, welcome_hero_settings").eq("id", true).single(),
  ]);
  if (headlinesError) throw headlinesError;
  if (settingsError) throw settingsError;
  const welcomeHeroSettings = parseWelcomeHeroSettings(settings.welcome_hero_settings, true);
  if (!welcomeHeroSettings) throw new Error("Saved welcome hero settings are invalid.");

  const sources = new Map<string, string>();
  const addSource = (key: string, value: string) => {
    const phrase = value.replace(/\s+/g, " ").trim();
    if (phrase) sources.set(key, phrase);
  };
  for (const headline of headlines ?? []) {
    addSource(`homepage_headline:${headline.id}:main`, headline.main_phrase);
    addSource(`homepage_headline:${headline.id}:accent`, headline.accent_phrase);
  }
  addSource("homepage:announcement", settings.homepage_announcement ?? "");
  addSource("welcome_hero:eyebrow", welcomeHeroSettings.eyebrow);
  addSource("welcome_hero:headline", welcomeHeroSettings.headline);
  addSource("welcome_hero:description", welcomeHeroSettings.description);
  addSource("welcome_hero:sell_label", welcomeHeroSettings.sellLabel);
  addSource("welcome_hero:request_label", welcomeHeroSettings.requestLabel);
  addSource("welcome_hero:explore_link_label", welcomeHeroSettings.exploreLinkLabel);
  addSource("welcome_hero:buyer_browse_link_label", welcomeHeroSettings.buyerBrowseLinkLabel);
  for (const slide of welcomeHeroSettings.slides) {
    const slideId = createHash("sha256").update(slide.path).digest("hex");
    addSource(`welcome_hero:slide:${slideId}:headline`, slide.headline || welcomeHeroSettings.headline);
    addSource(`welcome_hero:slide:${slideId}:description`, slide.description || welcomeHeroSettings.description);
  }

  return sources;
}

export async function getDynamicTranslationPhrases(admin: SupabaseClient) {
  return [...(await getDynamicTranslationSources(admin)).values()];
}

export async function syncDynamicTranslationSources(admin: SupabaseClient) {
  const sources = await getDynamicTranslationSources(admin);
  const { data: existingSources, error: sourceError } = await admin.from("translation_phrase_sources")
    .select("source_key, english_phrase");
  if (sourceError) throw sourceError;

  const activePhraseKeys = new Set([...sources.values()].map(normalizeTranslationPhrase));
  const staticPhraseKeys = new Set(publicTranslationPhrases.map(normalizeTranslationPhrase));
  const stalePhraseKeys = new Set((existingSources ?? [])
    .map((source) => normalizeTranslationPhrase(source.english_phrase))
    .filter((phrase) => !activePhraseKeys.has(phrase) && !staticPhraseKeys.has(phrase)));
  const obsoleteSourceKeys = (existingSources ?? [])
    .map((source) => source.source_key)
    .filter((key) => !sources.has(key));
  const existingPhrasesByKey = new Map((existingSources ?? [])
    .map((source) => [source.source_key, source.english_phrase]));
  const changedSources = [...sources]
    .filter(([sourceKey, englishPhrase]) => existingPhrasesByKey.get(sourceKey) !== englishPhrase)
    .map(([source_key, english_phrase]) => ({ source_key, english_phrase }));

  if (stalePhraseKeys.size) {
    const { data: translations, error: translationError } = await admin.from("translation_pairs")
      .select("id, english_phrase");
    if (translationError) throw translationError;
    const staleTranslationIds = (translations ?? [])
      .filter((translation) => stalePhraseKeys.has(normalizeTranslationPhrase(translation.english_phrase)))
      .map((translation) => translation.id);
    if (staleTranslationIds.length) {
      const { error } = await admin.from("translation_pairs").delete().in("id", staleTranslationIds);
      if (error) throw error;
    }
  }
  if (changedSources.length) {
    const { error } = await admin.from("translation_phrase_sources")
      .upsert(changedSources, { onConflict: "source_key" });
    if (error) throw error;
  }
  if (obsoleteSourceKeys.length) {
    const { error } = await admin.from("translation_phrase_sources").delete().in("source_key", obsoleteSourceKeys);
    if (error) throw error;
  }

  return [...sources.values()];
}

type ExistingTranslation = {
  english_phrase: string;
  swahili_phrase: string;
};

export function getPendingTranslationPhrases(
  translations: readonly ExistingTranslation[],
  dynamicPhrases: readonly string[] = [],
): PendingTranslationPhrase[] {
  const completedPhrases = new Set(translations.map((translation) =>
    normalizeTranslationPhrase(translation.english_phrase)));
  const pendingPhrases = new Map<string, string>();

  for (const candidate of [...publicTranslationPhrases, ...dynamicPhrases]) {
    const phrase = candidate.replace(/\s+/g, " ").trim();
    const staticText = phrase.replace(/\{\{value\d+\}\}/g, "").trim();
    if (!staticText || phrase.length > 1000 || !/\p{L}/u.test(staticText)) continue;
    const normalizedPhrase = normalizeTranslationPhrase(phrase);
    if (!completedPhrases.has(normalizedPhrase) && !pendingPhrases.has(normalizedPhrase)) {
      pendingPhrases.set(normalizedPhrase, phrase);
    }
  }

  return [...pendingPhrases.values()]
    .sort((left, right) => left.localeCompare(right))
    .map((english_phrase) => ({
      english_phrase,
      taskId: getTranslationPhraseTaskId(english_phrase),
    }));
}

export function getTranslationPhraseTaskId(phrase: string) {
  const normalizedPhrase = normalizeTranslationPhrase(phrase);
  return `phrase-${createHash("sha256").update(normalizedPhrase).digest("hex")}`;
}
