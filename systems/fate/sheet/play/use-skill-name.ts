"use client";

import { useTranslations } from "next-intl";
import { useFatePlay } from "./play-context";
import type { FatePlaySkill } from "./play-model";

/**
 * Player name, then the list's label (a table's custom list may rename a book skill, ADR 0031;
 * preset labels and System translations name different skills), the System translation, then
 * schema name or ID.
 */
export function useSkillName() {
  const t = useTranslations("skill");
  const { schema, skillLabels } = useFatePlay();
  const field = schema.fields.skills;
  const stock = field?.type === "fate-skill-pyramid" ? field.defaultSkills ?? [] : [];
  return ({ id, customName }: Pick<FatePlaySkill, "id" | "customName">) =>
    customName ?? skillLabels?.[id] ?? (t.has(id) ? t(id) : stock.find((entry) => entry.id === id)?.name ?? id);
}
