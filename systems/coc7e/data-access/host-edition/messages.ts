import type { Coc7eFamilySlug } from "@skald/types/system";

type LocaleMessages = Record<"zh-TW" | "en", Record<string, unknown>>;

/** Labels of an organization sheet, merged into the system's messages; this package has none. */
export const ORGANIZATION_MESSAGES: LocaleMessages = { "zh-TW": {}, en: {} };

/** Messages of a second system in the family; this package has one system. */
export const HOST_EDITION_MESSAGES: Partial<Record<Coc7eFamilySlug, LocaleMessages>> = {};
