/**
 * CoC7e Character Sheet Types
 */

// Re-export types from hooks

// Skill choice definition (used in occupation and experience packages)
export interface SkillChoice {
  type: "group" | "list" | "any";
  group?: string;
  options?: string[];
  count: number;
}

export interface OccupationSkillsDef {
  fixed?: string[];
  choices?: SkillChoice[];
  personal?: number;
}

// Modal context types
export interface OccupationModalContext {
  occupation: string;
  /** The card's era: a few occupation names list different skills by era. */
  era?: string;
  customOccupationName?: string;
  occupationalSkills: string[];
  skills: Array<{
    id: string;
    name: string;
    baseValue: number | string;
    value?: number;
    isSpecialization?: boolean;
    specializationName?: string;
    isUserAdded?: boolean;
  }>;
  setData: (
    updater:
      | Record<string, unknown>
      | ((prev: Record<string, unknown>) => Record<string, unknown>),
  ) => void;
}

export interface TalentsModalContext {
  selectedTalents: string[];
  talentLimit: number;
  setData: (
    updater:
      | Record<string, unknown>
      | ((prev: Record<string, unknown>) => Record<string, unknown>),
  ) => void;
}

export interface ArchetypeSkillsModalContext {
  archetypeName: string;
  /** 原型技能定義（使用結構化格式） */
  skillsDef: OccupationSkillsDef;
  /** 已選擇的技能 ID（從 choices 中選擇的） */
  selectedSkills: string[];
  setData: (
    updater:
      | Record<string, unknown>
      | ((prev: Record<string, unknown>) => Record<string, unknown>),
  ) => void;
}

export interface PackageSkillsModalContext {
  packageId: string;
  packageName: string;
  selectedSkills: string[];
  skillsDef: OccupationSkillsDef | null;
  setData: (
    updater:
      | Record<string, unknown>
      | ((prev: Record<string, unknown>) => Record<string, unknown>),
  ) => void;
}
