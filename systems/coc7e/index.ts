// Constants
export {
  ERAS,
  ERA_TO_SKILL_MASTER_ID,
  isOccupationOfEra,
  baseEraOf,
  ERA_SPECIAL_CONFIG,
  SCHEMA_TO_MASTER_SKILL_ID,
  eraUsesOccupation,
  getEraSpecialConfig,
} from "./domain/constants";

export { normalizeCoc7eSkillId, normalizeCoc7eSkillIds } from "./data-access/skill-id-normalization";

// Helpers
export {
  calculateOccupationSkillPoints,
  calculateInterestSkillPoints,
  getParsedOccupation,
  calculateAssets,
  buildFormulaContext,
  setValueByPath,
} from "./data-access/helpers";

// Age Adjustment Helpers
export {
  getAgeBracket,
  calculateMovModifier,
  validatePhysicalReduction,
  rollEduImprovement,
  createInitialAgeAdjustmentState,
  getAgeBracketDescription,
  needsAgeAdjustment,
} from "./domain/age-adjustment";
export type { PhysicalReductionValidation } from "./domain/age-adjustment";

// Life Events Helpers
export {
  applyLifeEventEffects,
  applyLifeEventSelection,
  clearLifeEventEffects,
} from "./domain/life-events";
