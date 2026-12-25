import coc7eZhTW from "@skald/system-coc7e/data/coc7e/messages/zh-TW.json";
import coc7eEn from "@skald/system-coc7e/data/coc7e/messages/en.json";
import {
  COC7E_CLASSIC_SLUG,
  isCoc7eFamilySlug,
  type Coc7eFamilySlug,
} from "@skald/types/system";
import { HOST_EDITION_MESSAGES, ORGANIZATION_MESSAGES } from "./host-edition/messages";

export type Coc7eFamilyMessages = Record<string, unknown>;

const CLASSIC_MESSAGES: Record<"zh-TW" | "en", Coc7eFamilyMessages> = {
  "zh-TW": { ...coc7eZhTW, ...ORGANIZATION_MESSAGES["zh-TW"] },
  en: { ...coc7eEn, ...ORGANIZATION_MESSAGES.en },
};

/** Bundled messages of every CoC 7e family System. Kept apart from the game data so chat and i18n code does not pull occupations into its bundle. */
const MESSAGES: Partial<Record<Coc7eFamilySlug, Record<"zh-TW" | "en", Coc7eFamilyMessages>>> = {
  coc7e: CLASSIC_MESSAGES,
  ...HOST_EDITION_MESSAGES,
};

/** The bundled messages of a family System; any locale but `zh-TW` reads English, as the per-system loaders do. */
export function getCoc7eFamilyMessages(
  slug: Coc7eFamilySlug,
  locale: string,
): Coc7eFamilyMessages {
  return (MESSAGES[slug] ?? CLASSIC_MESSAGES)[locale === "zh-TW" ? "zh-TW" : "en"];
}

/** A family slug as given, the classic System for anything else. */
export function coc7eFamilySlugOrClassic(
  slug: string | null | undefined,
): Coc7eFamilySlug {
  return isCoc7eFamilySlug(slug) ? slug : COC7E_CLASSIC_SLUG;
}

/** Skill ids that have a name (`skill.<id>` of the English messages). */
export function namedSkillIds(slug: Coc7eFamilySlug): ReadonlySet<string> {
  const messages = getCoc7eFamilyMessages(slug, "en") as {
    skill?: Record<string, string>;
  };
  return new Set(Object.keys(messages.skill || {}));
}
