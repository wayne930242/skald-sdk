import type { MasterSkillDef, SpecializationGroup } from "@skald/types/schema";
import { translateSkillId } from "@skald/sheet-sdk/lib/i18n/schema-key-helpers";
import { type RollControlPayload } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import type { SkillItemData } from "@skald/system-coc7e/public/types";

/**
 * 技能列上顯示、也是擲骰訊息 `skillName` 的名稱。擲骰與聊天欄的常用技能 chip 都靠這個
 * 名稱把一則歷史紀錄對回卡上的那一列，所以只有這一個定義。
 */
export function skillDisplayName(
  t: (key: string, values?: Record<string, string | number>) => string,
  skill: Pick<SkillItemData, "id" | "name">,
): string {
  const i18nKey = skill.name || skill.id;
  const translated = translateSkillId(t, i18nKey);
  if (translated !== i18nKey) return translated;
  // Fallback to name
  const name = skill.name || skill.id;
  if (name.startsWith("unknown_")) {
    return name.substring(8);
  }
  return name;
}

/** 擲這個技能的目標值：目前值，沒填就用基礎值 */
export function skillTargetValue(skill: Pick<SkillItemData, "value" | "baseValue">): number {
  const baseValueNum = typeof skill.baseValue === "number" ? skill.baseValue : 1;
  return skill.value ?? baseValueNum;
}

// 解析技能 ID 格式
// 格式：
// - "charm" → 一般技能
// - "fighting:brawl" → 特定專門技能
// - "fighting[1]" → 空白專門技能欄位
interface ParsedSkillId {
  masterId: string; // i18n 翻譯用的 ID（如 "charm", "fighting:brawl"）
  isBlankSlot: boolean; // 是否為空白欄位
  parentSkillId?: string; // 專門技能的父技能 ID
  specializationId?: string; // 專門技能的專門 ID（如 "brawl"）
}

export function parseSkillId(skillId: string): ParsedSkillId {
  // 檢查是否為空白欄位格式：parent[n]
  const blankMatch = skillId.match(/^(.+)\[(\d+)\]$/);
  if (blankMatch) {
    return {
      masterId: blankMatch[1], // 父技能 ID
      isBlankSlot: true,
      parentSkillId: blankMatch[1],
    };
  }

  // 檢查是否為專門技能格式：parent:spec
  const specMatch = skillId.match(/^(.+):(.+)$/);
  if (specMatch) {
    return {
      masterId: skillId,
      isBlankSlot: false,
      parentSkillId: specMatch[1],
      specializationId: specMatch[2],
    };
  }

  // 一般技能
  return {
    masterId: skillId,
    isBlankSlot: false,
  };
}

/** 技能點數追蹤 */
export interface SkillPointsState {
  occupationTotal: number;
  occupationUsed: number;
  interestTotal: number;
  interestUsed: number;
  bonusTotal: number;
  bonusUsed: number;
}

export interface SkillCategory {
  id: string;
  label: string;
}

export interface SkillListInputProps {
  /** 技能列表 */
  skills: SkillItemData[];
  /** 技能變更回調 */
  onSkillsChange?: (skills: SkillItemData[]) => void;
  /** 分類定義（順序決定顯示順序） */
  categories?: SkillCategory[];
  /** 是否顯示基礎值 */
  showBase?: boolean;
  /** 是否顯示半值 */
  showHalf?: boolean;
  /** 是否顯示五分之一值 */
  showFifth?: boolean;
  /** 是否顯示成長標記 */
  showImproved?: boolean;
  /** 是否允許新增 */
  allowAdd?: boolean;
  /** 是否允許刪除 */
  allowRemove?: boolean;
  /** 最大項目數 */
  maxItems?: number;
  /** 新增時的預設基礎值 */
  defaultBaseValue?: number;
  /** 是否可編輯 */
  editable?: boolean;
  /** 佈局 */
  layout?: {
    maxRows?: number;
    flow?: "row" | "column";
  };
  /** 自訂 className */
  className?: string;
  /** 職業技能 ID 列表（用於標示哪些是職業技能） */
  occupationalSkills?: string[];
  /** 原型技能 ID 列表（用於標示哪些是原型技能，可用獎勵點） */
  archetypeSkills?: string[];
  /** 技能點數狀態 */
  skillPoints?: SkillPointsState;
  /** 技能點數變更回調 */
  onSkillPointsChange?: (skillPoints: SkillPointsState) => void;
  /** 技能最大值（預設 99，Pulp 模式 495） */
  maxSkillValue?: number;
  /** 當前時代（用於技能過濾） */
  era?: string;
  /** 可新增的技能列表（從 skills-master 過濾後） */
  availableSkills?: MasterSkillDef[];
  /** 專門技能群組 */
  specializations?: SpecializationGroup[];
  /** 顯示模式：print（固定尺寸）或 web（響應式） */
  viewMode?: "print" | "web";
  /**
   * 技能擲骰回調；第三個參數是被擲的那個技能（擲後自動勾「可成長」要知道是哪一列），
   * 第四個是列上選擇器（獎勵／懲罰骰）當下的選擇；沒有選擇器的呼叫端（聊天欄 chip）不會帶。
   */
  onSkillRoll?: (
    skillName: string,
    targetValue: number,
    skill: SkillItemData,
    payload?: RollControlPayload,
  ) => void;
}

export interface SkillItemRowProps {
  skill: SkillItemData;
  showBase?: boolean;
  showHalf?: boolean;
  showFifth?: boolean;
  showImproved?: boolean;
  allowRemove?: boolean;
  editable?: boolean;
  /** 是否為職業技能 */
  isOccupational?: boolean;
  /** 是否為原型/獎勵技能 */
  isArchetype?: boolean;
  /** 技能最大值 */
  maxValue?: number;
  /** 顯示模式 */
  viewMode?: "print" | "web";
  onChange: (field: keyof SkillItemData, value: unknown) => void;
  onRemove: () => void;
  /** 擲骰回調 */
  onRoll?: (payload: RollControlPayload) => void;
}
