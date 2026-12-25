import type { useTranslations } from "next-intl";
import { normalizeCoc7eSkillId } from "@skald/system-coc7e/public/skill-id-normalization";
import { type SkillChoice } from "../occupation-skill-selection";

// Keys of `occupationSkillsModal.group` in the coc7e system messages.
const KNOWN_CHOICE_GROUPS = new Set([
  "interpersonal",
  "combat",
  "firearms",
  "fighting",
  "science",
  "art_craft",
  "language",
  "pilot",
  "survival",
]);

export type ModalTranslator = ReturnType<typeof useTranslations>;

/**
 * 取得選擇項的顯示標籤
 */
export function getChoiceLabel(
  choice: SkillChoice,
  t: (key: string) => string,
  tModal: ModalTranslator,
  systemId: string,
): string {
  if (choice.type === "group" && choice.group) {
    return KNOWN_CHOICE_GROUPS.has(choice.group)
      ? tModal(`group.${choice.group}`)
      : choice.group;
  }

  if (choice.type === "list" && choice.options) {
    const names = choice.options.map((id) => {
      const normalizedId = normalizeCoc7eSkillId(id, systemId);
      try {
        return normalizedId ? t(normalizedId) : id;
      } catch {
        return id;
      }
    });
    if (names.length <= 3) {
      return names.join(" / ");
    }
    return tModal("choiceMore", {
      names: names.slice(0, 2).join(" / "),
      more: names.length - 2,
      count: names.length,
    });
  }

  if (choice.type === "any") {
    if (choice.options && choice.options[0]) {
      const baseId = choice.options[0];
      try {
        return tModal("anyOf", { skill: t(baseId) });
      } catch {
        return tModal("anyOf", { skill: baseId });
      }
    }
    return tModal("anySkill");
  }

  return tModal("genericSkill");
}
