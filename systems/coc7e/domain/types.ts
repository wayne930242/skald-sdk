// ============================================================================
// CoC7e Types
// ============================================================================

export interface Occupation {
  name: string;
  creditMin: number;
  creditMax: number;
  skillPoints: string;
  attributes: string[];
  skills: string;
}

export interface CreditRatingEraValues {
  spendingLevel: number | string | null;
  cash?: number | string | null;
  assets?: number | string | null;
  /** 現金乘數：cash = creditRating × cashMultiplier */
  cashMultiplier?: number;
  /** 資產乘數：assets = creditRating × assetsMultiplier */
  assetsMultiplier?: number;
}

export interface CreditRatingRange {
  range: string;
  descriptionKey: string;
  eras: Record<string, CreditRatingEraValues>;
}

export interface CalculatedAssets {
  spendingLevel: number | string | null;
  cash: number | string | null;
  assets: number | string | null;
  descriptionKey: string;
  /** 直接描述（當使用描述模式時） */
  descriptionText?: string;
  hasFormula: boolean;
  /** Currency symbol (e.g., "$", "NT$", "£") */
  currency?: string;
  /** Currency position relative to value */
  currencyPosition?: "prefix" | "suffix";
}

export interface ParsedOccupation {
  id: string;
  name: string;
  creditMin: number;
  creditMax: number;
  class?: string;
  skillPointFormula: string;
  skills: SkillsDef;
  originalSkillText: string;
}

export interface SkillPointAllocation {
  occupationTotal: number;
  occupationUsed: number;
  interestTotal: number;
  interestUsed: number;
  bonusTotal: number;
  bonusUsed: number;
}

// 技能選擇項結構（共用）
export interface SkillChoice {
  type: "group" | "list" | "any";
  group?: string;
  options?: string[];
  count: number;
}

// 技能定義結構（共用）
export interface SkillsDef {
  fixed?: string[];
  choices?: SkillChoice[];
  personal?: number;
}

// 原型資料結構
export interface Archetype {
  id: string;
  name: string;
  coreCharacteristic: string;
  skills: SkillsDef;
  suggestedOccupations: string[];
  recommendedTalent?: string;
  traits: string[];
}

// 異才資料結構 (name/description 透過 i18n 取得)
export interface Talent {
  id: string;
  category: string;
}

export interface TalentsData {
  categories: string[];
  talents: Talent[];
}

// 經驗包資料結構
export interface ExperiencePackage {
  id: string;
  name: string;
  minAge?: number;
  warning?: string;
  skillPoints: number;
  skills: SkillsDef;
  sanReduction?: string | null;
  trauma?: string | null;
  notes?: string | null;
  originalSkillText: string;
}

export interface ExperiencePackagesData {
  generalPackages: ExperiencePackage[];
  agentTypes: ExperiencePackage[];
}

// 特殊時代配置
export interface EraSpecialConfig {
  /** 是否使用職業系統 */
  useOccupation: boolean;
  /** What stands in for occupations; see `ERA_ALTERNATIVE_FLAGS`. */
  alternativeSystem?: string;
  /** 自由技能點計算公式（當不使用職業時） */
  freeSkillPointsFormula?: string;
  /** 說明文字的 i18n key */
  descriptionKey?: string;
}

export interface LifeEventEffect {
  type: "attribute" | "skill";
  target: string;
  delta: number;
}

export interface LifeEvent {
  id: string;
  roll: number;
  effects: LifeEventEffect[];
}

export interface LifeEventState {
  applied: boolean;
  eventId: string;
  roll: number | null;
}

// Modal handler type
export type ModalHandler = (
  data: Record<string, unknown>,
  setData: (
    updater:
      | Record<string, unknown>
      | ((prev: Record<string, unknown>) => Record<string, unknown>),
  ) => void,
) => void;

// Dice roll dialog handler type
export type DiceRollDialogHandler = (
  type: "dice" | "check" | "attribute",
  result: unknown,
  onAccept: (result: unknown) => void,
  onReroll: () => void,
) => void;

// Age adjustment modal handler type
export type AgeAdjustmentModalHandler = (
  bracket: AgeBracket,
  currentAttributes: {
    str: number;
    con: number;
    dex: number;
    siz: number;
    app: number;
    edu: number;
  },
  onApply: (state: AgeAdjustmentState) => void,
) => void;

// Hook options
export interface UseCoC7eHandlersOptions {
  /**
   * The CoC 7e family System the sheet belongs to (such as `coc7e`); its
   * bundled game data drives the handlers. Classic coc7e when omitted.
   */
  systemId?: string;
  initialEra?: string;
  onOpenOccupationSkillsModal?: ModalHandler;
  onOpenLifeEventModal?: ModalHandler;
  onOpenTalentsModal?: ModalHandler;
  onOpenArchetypeSkillsModal?: ModalHandler;
  onOpenGeneralPackageSkillsModal?: ModalHandler;
  onOpenAgentTypeSkillsModal?: ModalHandler;
  onOpenDiceRollDialog?: DiceRollDialogHandler;
  onOpenAgeAdjustmentModal?: AgeAdjustmentModalHandler;
  ageBrackets?: AgeAdjustmentConfig;
}

// ============================================================================
// Age Adjustment Types
// ============================================================================

/**
 * Special reduction targets for youth age bracket
 */
export type YouthReductionTarget = "str" | "siz";

/**
 * Luck bonus types
 */
export type LuckBonusType = "roll_twice_take_higher" | "none";

/**
 * Age bracket configuration
 */
export interface AgeBracket {
  id: string;
  minAge: number;
  maxAge: number;
  /** Total points to reduce from STR/CON/DEX (player distributes) */
  physicalReduction: number;
  /** Special case for youth: reduce from STR or SIZ only */
  physicalReductionTarget?: "str_or_siz" | "str_con_dex";
  /** Points to reduce from APP */
  appReduction: number;
  /** Number of EDU improvement checks */
  eduImprovementChecks: number;
  /** MOV modifier (negative) */
  movModifier: number;
  /** Special LUCK bonus */
  luckBonus?: LuckBonusType;
  /** Reduce EDU by this amount (youth only) */
  eduReduction?: number;
}

/**
 * Result of a single EDU improvement check
 */
export interface EduImprovementResult {
  /** The d100 roll */
  roll: number;
  /** Whether the roll exceeded current EDU */
  improved: boolean;
  /** The d10 gain (0 if not improved) */
  gain: number;
}

/**
 * Player's age adjustment state (choices and results)
 */
export interface AgeAdjustmentState {
  /** The age bracket id */
  ageBracket: string;
  /** STR reduction allocated by player */
  strReduction: number;
  /** CON reduction allocated by player */
  conReduction: number;
  /** DEX reduction allocated by player */
  dexReduction: number;
  /** SIZ reduction (youth only) */
  sizReduction?: number;
  /** APP reduction (automatic) */
  appReduction: number;
  /** EDU reduction (youth only) */
  eduReduction?: number;
  /** Results of EDU improvement checks */
  eduImprovementResults: EduImprovementResult[];
  /** Calculated MOV modifier */
  movModifier: number;
  /** Whether youth chose STR or SIZ for reduction */
  youthReductionChoice?: YouthReductionTarget;
  /** Whether adjustments have been applied to character */
  applied: boolean;
}

/**
 * Full age adjustment configuration
 */
export interface AgeAdjustmentConfig {
  brackets: AgeBracket[];
}

/**
 * 年齡調整需要的六項屬性現值。
 *
 * 這六個欄位原本在 hook 呼叫端、modal props 與測試各寫一次字面量，
 * 改一個欄位要三個地方一起改，漏一個不會報錯。
 */
export interface AgeAdjustmentAttributes {
  str: number;
  con: number;
  dex: number;
  siz: number;
  app: number;
  edu: number;
}

export interface SkillItemData {
  id: string;
  name: string;
  /** 基礎值（數字或公式字串如 "{{@pow /floor 5}}"） */
  baseValue: number | string;
  /** 當前值（含點數分配），undefined 表示未分配，顯示時用 baseValue */
  value?: number;
  category?: string;
  improved?: boolean;
  isSpecialization?: boolean;
  specializationName?: string;
  /** 是否允許成長標記（預設 true） */
  canImprove?: boolean;
  /** 因時代不相容而隱藏 */
  hiddenByEra?: boolean;
  /** 點數來源 */
  pointSource?: "occupation" | "interest" | "bonus";
  /** 幻夢境專屬技能 */
  isDreamlandsOnly?: boolean;
  /** 是否為用戶新增的技能（非預設技能，可刪除） */
  isUserAdded?: boolean;
  /** 職業技能標記；沒有此旗標的列照 occupationalSkills 判斷 */
  occupational?: boolean;
  /** 原型技能標記；沒有此旗標的列照 archetypeSkills 判斷（經典卡的列不帶此旗標） */
  archetypal?: boolean;
  /** 精靈改寫過基礎值的列：基礎值照列內儲存的值，不重算時代標準基礎值 */
  baseDerived?: boolean;
}

export interface WeaponOption {
  id: string;
  category: string;
  skill: string;
  damage: string;
  damageEffect?: string;
  range: string;
  rangeUnit?: string;
  attacks: string;
  ammo: string;
  malfunction?: string;
  /**
   * What `malfunction` held before it carried the malfunction number (another column's text). Only matches rows the legacy picker saved; never displayed.
   */
  legacyMalfunction?: string;
}

// ============================================================================
// Types
// ============================================================================

export interface CreditRange {
  range: string;
  spendingLevel: number | string | null;
  cashMultiplier?: number;
  cash?: number | string;
  assetsMultiplier?: number;
  assets?: number | string;
  description?: string;
}

export type CreditCalculationMode = "formula" | "description";

export interface CreditPreset {
  id: string;
  nameKey: string;
  currency: string;
  currencyPosition: "prefix" | "suffix";
  mode?: CreditCalculationMode;
  ranges: CreditRange[];
}

export interface CreditSettings {
  presetId: string;
  customPreset?: CreditPreset;
}
