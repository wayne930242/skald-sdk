import type { SkillItemData } from "../types";

/**
 * A skill's value in play: its points, else its base value. Its own module, so the play view's
 * first load reads it without the improvement rolls (`improvement.ts` loads with its sheet).
 */
export function playSkillValue(skill: Pick<SkillItemData, "value" | "baseValue">): number {
  return skill.value ?? (typeof skill.baseValue === "number" ? skill.baseValue : 1);
}
