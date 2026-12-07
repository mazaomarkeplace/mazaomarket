import { createHash } from "node:crypto";

import { publicTranslationPhrases } from "@/lib/public-translation-catalog";
import { normalizeTranslationPhrase } from "@/lib/translation-phrase-normalization";
import type { WelcomeHeroSettings } from "@/lib/welcome-hero";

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
