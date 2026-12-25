import {
  COC7E_FAMILY_SLUGS,
  isCoc7eFamilySlug,
  type Coc7eFamilySlug,
} from "@skald/types/system";
import { getCoc7eFamilyMessages } from "@skald/system-coc7e/public/family-messages";

type SkillMessages = {
  skill?: Record<string, unknown>;
  attr?: Record<string, unknown>;
};

// 更早的 Discord 擲骰把屬性存成小寫鍵（`str`），訊息檔的屬性名是大寫（`attr.STR`）
const CHARACTERISTICS = new Set(["str", "con", "siz", "dex", "app", "int", "pow", "edu"]);

function nameIn(
  system: Coc7eFamilySlug,
  locale: string,
  label: string,
): string | undefined {
  const messages = getCoc7eFamilyMessages(system, locale) as SkillMessages;
  const skills = messages.skill;
  const attrs = messages.attr;
  const name =
    skills && Object.hasOwn(skills, label)
      ? skills[label]
      : attrs && CHARACTERISTICS.has(label)
        ? attrs[label.toUpperCase()]
        : undefined;
  return typeof name === "string" ? name : undefined;
}

/**
 * Old Discord rolls store the raw skill id (`first_aid`, `fighting:brawl`) as the label.
 * Show the system's name for a known skill id; anything else is returned unchanged.
 *
 * Only CoC 7e family Systems have skill ids to name. The table's own System is
 * asked first, then the rest of the family.
 */
export function localizeSkillKey(
  system: string | undefined,
  locale: string,
  label: string,
): string {
  if (!isCoc7eFamilySlug(system)) return label;
  for (const member of [system, ...COC7E_FAMILY_SLUGS.filter((slug) => slug !== system)]) {
    const name = nameIn(member, locale, label);
    if (name !== undefined) return name;
  }
  return label;
}
