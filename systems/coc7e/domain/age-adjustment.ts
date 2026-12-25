import type {
  AgeBracket,
  AgeAdjustmentConfig,
  AgeAdjustmentState,
  EduImprovementResult,
} from "@skald/system-coc7e/domain/types";

/**
 * Get the age bracket for a given age
 */
export function getAgeBracket(
  age: number,
  config: AgeAdjustmentConfig,
): AgeBracket | undefined {
  return config.brackets.find(
    (bracket) => age >= bracket.minAge && age <= bracket.maxAge,
  );
}

/**
 * Calculate MOV modifier for an age bracket
 */
export function calculateMovModifier(bracket: AgeBracket): number {
  return bracket.movModifier;
}

/**
 * Validation result for physical reduction allocation
 */
export interface PhysicalReductionValidation {
  valid: boolean;
  remaining?: number;
  excess?: number;
  /** Message key under `coc7e.ageAdjustment.error` */
  errorCode?: "youthSingleAttribute" | "youthNotBoth";
}

/**
 * Validate player's physical reduction allocation
 */
export function validatePhysicalReduction(
  bracket: AgeBracket,
  allocation: { str: number; con: number; dex: number; siz?: number },
): PhysicalReductionValidation {
  const required = bracket.physicalReduction;

  // Youth special case: must choose STR or SIZ only
  if (bracket.physicalReductionTarget === "str_or_siz") {
    const strTotal = allocation.str;
    const sizTotal = allocation.siz ?? 0;
    const conTotal = allocation.con;
    const dexTotal = allocation.dex;

    // Must use exactly one of STR or SIZ, not both, not others
    if (conTotal > 0 || dexTotal > 0) {
      return {
        valid: false,
        errorCode: "youthSingleAttribute",
      };
    }

    if (strTotal > 0 && sizTotal > 0) {
      return {
        valid: false,
        errorCode: "youthNotBoth",
      };
    }

    const total = strTotal + sizTotal;
    if (total < required) {
      return { valid: false, remaining: required - total };
    }
    if (total > required) {
      return { valid: false, excess: total - required };
    }

    return { valid: true };
  }

  // Normal case: distribute among STR, CON, DEX
  const total = allocation.str + allocation.con + allocation.dex;

  if (total < required) {
    return { valid: false, remaining: required - total };
  }
  if (total > required) {
    return { valid: false, excess: total - required };
  }

  return { valid: true };
}

/**
 * Roll for EDU improvement
 * @param currentEdu - Current EDU value
 * @param d100Random - Random function for d100 (0-1)
 * @param d10Random - Random function for d10 (0-1)
 */
export function rollEduImprovement(
  currentEdu: number,
  d100Random: () => number = Math.random,
  d10Random: () => number = Math.random,
): EduImprovementResult {
  const roll = Math.floor(d100Random() * 100) + 1;
  const improved = roll > currentEdu;

  if (!improved) {
    return { roll, improved: false, gain: 0 };
  }

  // Roll d10 for gain
  let gain = Math.floor(d10Random() * 10) + 1;

  // Cap at 99
  if (currentEdu + gain > 99) {
    gain = 99 - currentEdu;
  }

  return { roll, improved: true, gain };
}

/**
 * Create initial age adjustment state for a bracket
 */
export function createInitialAgeAdjustmentState(
  bracket: AgeBracket,
): AgeAdjustmentState {
  return {
    ageBracket: bracket.id,
    strReduction: 0,
    conReduction: 0,
    dexReduction: 0,
    sizReduction:
      bracket.physicalReductionTarget === "str_or_siz" ? 0 : undefined,
    appReduction: bracket.appReduction,
    eduReduction: bracket.eduReduction,
    eduImprovementResults: [],
    movModifier: bracket.movModifier,
    youthReductionChoice: undefined,
    applied: false,
  };
}

/**
 * Translator for `coc7e.ageAdjustment.bracketSummary`
 */
export type BracketSummaryTranslator = (
  key: string,
  values?: Record<string, string | number>,
) => string;

/**
 * Get the description text for an age bracket
 */
export function getAgeBracketDescription(
  bracket: AgeBracket,
  t: BracketSummaryTranslator,
): string {
  const parts: string[] = [];

  if (bracket.physicalReduction > 0) {
    if (bracket.physicalReductionTarget === "str_or_siz") {
      parts.push(t("strOrSiz", { points: bracket.physicalReduction }));
    } else {
      parts.push(t("physicalSpread", { points: bracket.physicalReduction }));
    }
  }

  if (bracket.eduReduction && bracket.eduReduction > 0) {
    parts.push(t("eduReduction", { points: bracket.eduReduction }));
  }

  if (bracket.appReduction > 0) {
    parts.push(t("appReduction", { points: bracket.appReduction }));
  }

  if (bracket.eduImprovementChecks > 0) {
    parts.push(t("eduChecks", { count: bracket.eduImprovementChecks }));
  }

  if (bracket.movModifier !== 0) {
    parts.push(t("mov", { value: bracket.movModifier }));
  }

  if (bracket.luckBonus === "roll_twice_take_higher") {
    parts.push(t("luck"));
  }

  return parts.join(t("separator"));
}

/**
 * Check if age adjustment is needed for this age
 */
export function needsAgeAdjustment(bracket: AgeBracket | undefined): boolean {
  if (!bracket) return false;

  return (
    bracket.physicalReduction > 0 ||
    bracket.appReduction > 0 ||
    (bracket.eduReduction ?? 0) > 0 ||
    bracket.eduImprovementChecks > 0 ||
    bracket.movModifier !== 0 ||
    bracket.luckBonus === "roll_twice_take_higher"
  );
}
