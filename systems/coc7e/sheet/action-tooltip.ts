import {
  coc7eFamilySlugOrClassic,
  getCoc7eFamilyMessages,
} from "../data-access/family-messages";
import { COC7E_FAMILY_SLUGS, type Coc7eFamilySlug } from "@skald/types/system";

type NestedMessages = Record<string, unknown>;

function flattenMessages(
  obj: NestedMessages,
  prefix = "",
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const newKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      result[newKey] = value;
    } else if (typeof value === "object" && value !== null) {
      Object.assign(result, flattenMessages(value as NestedMessages, newKey));
    }
  }
  return result;
}

// Tooltip texts of each CoC 7e family System (zh-TW, as before the family existed).
const tooltipTranslations = Object.fromEntries(
  COC7E_FAMILY_SLUGS.map((slug) => [
    slug,
    flattenMessages(getCoc7eFamilyMessages(slug, "zh-TW")),
  ]),
) as Record<Coc7eFamilySlug, Record<string, string>>;

export function resolveActionTooltip(text: string, system: string | undefined): string {
  if (!text) return "";
  const translations = tooltipTranslations[coc7eFamilySlugOrClassic(system)];
  return text.replace(/\{\{i18n:(.+?)\}\}/g, (_, key) => {
    return translations[key] || key;
  });
}
