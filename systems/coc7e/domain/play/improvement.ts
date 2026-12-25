import type { Coc7eFamilySlug } from "@skald/types/system";
import { parseSkillId } from "../skill-utils";
import type { SkillItemData } from "../types";
import { dieFace, type RollDie } from "@skald/dice";
import { hostRulesOf } from "./edition-rules";
import { COC_PLAY_PATHS as paths } from "./paths";
import { playSkillValue } from "./skill-value";

export interface DevelopmentSkill extends SkillItemData {
  /** Keep the mastery award consumed even if the skill later drops below 90. */
  sanMasteryAwarded?: boolean;
}

export interface ImprovementResult {
  index: number;
  id: string;
  before: number;
  check: number;
  success: boolean;
  gain: number;
  after: number;
  sanAward: number;
}

export { playSkillValue };

function canRollImprovement(skill: DevelopmentSkill): boolean {
  return skill.improved === true && skill.canImprove !== false && !skill.hiddenByEra &&
    (!parseSkillId(skill.id).isBlankSlot || !!skill.specializationName?.trim());
}

/** The input skills are the effective rows (resolved base values, including era defaults). */
export function rollImprovement(
  system: Coc7eFamilySlug,
  skills: readonly DevelopmentSkill[],
  /** Take the edition's fixed gain, where it has one, instead of the die. */
  fixedGain: boolean,
  rollDie: RollDie,
): ImprovementResult[] {
  const fixed = fixedGain ? hostRulesOf(system)?.fixedImprovement : undefined;
  const results: ImprovementResult[] = [];
  skills.forEach((skill, index) => {
    if (!canRollImprovement(skill)) return;
    const before = playSkillValue(skill);
    const check = dieFace(rollDie, 100);
    const success = check > before || check >= 96;
    const gain = !success ? 0 : fixed ?? dieFace(rollDie, 10);
    const after = before + gain;
    const firstMastery = before < 90 && after >= 90 && !skill.sanMasteryAwarded;
    const sanAward = firstMastery ? dieFace(rollDie, 6) + dieFace(rollDie, 6) : 0;
    results.push({ index, id: skill.id, before, check, success, gain, after, sanAward });
  });
  return results;
}

export interface ImprovementWrites {
  [paths.skills]: DevelopmentSkill[];
  [paths.sanCurrent]?: number;
}

/** Apply the preview, not a second roll. Reject stale rows rather than overwrite newer edits. */
export function applyImprovement(
  skills: readonly DevelopmentSkill[],
  results: readonly ImprovementResult[],
  san: { current: number; max: number },
): ImprovementWrites {
  const updated = [...skills];
  let award = 0;
  for (const result of results) {
    const skill = updated[result.index];
    if (!skill || skill.id !== result.id || !canRollImprovement(skill) || playSkillValue(skill) !== result.before ||
        (result.sanAward > 0 && skill.sanMasteryAwarded)) {
      throw new Error(`Improvement preview is stale for ${result.id}`);
    }
    updated[result.index] = {
      ...skill,
      improved: false,
      ...(result.success && { value: result.after }),
      ...(result.sanAward > 0 && { sanMasteryAwarded: true }),
    };
    award += result.sanAward;
  }
  const current = Math.min(san.max, san.current + award);
  return {
    [paths.skills]: updated,
    // Zero SAN is terminal under the standard rules.
    ...(san.current > 0 && current > san.current && { [paths.sanCurrent]: current }),
  };
}
