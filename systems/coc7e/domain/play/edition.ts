import type { SkillItemData } from "../types";
import { playSkillValue } from "./skill-value";
import { isMythosSkill } from "./san-loss";

/** Kept apart so the sheet adapter can read the edition without the play rules. */
export { editionOf } from "./edition-of";

/** The Cthulhu Mythos skill's value: the skill row's, else the formula context's, else 0. */
export function mythosValue(data: Readonly<Record<string, unknown>>, context: Record<string, number>): number {
  const skills = Array.isArray(data.skills) ? data.skills : [];
  const mythos = skills.find((row): row is Pick<SkillItemData, "id" | "value" | "baseValue"> =>
    !!row && typeof row === "object" && typeof (row as { id?: unknown }).id === "string" && isMythosSkill((row as { id: string }).id));
  return mythos ? playSkillValue(mythos) : context.cthulhuMythos ?? 0;
}
