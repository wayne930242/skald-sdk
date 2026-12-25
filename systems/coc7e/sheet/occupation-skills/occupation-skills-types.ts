import type { SkillItemData } from "@skald/types/schema";
import { type SkillChoice } from "../occupation-skill-selection";

export interface OccupationSkillsDef {
  fixed?: string[];
  choices?: SkillChoice[];
  personal?: number;
}

export interface OccupationSkillsProps {
  /** 職業技能定義 */
  occupationSkills: OccupationSkillsDef;
  /** 已選擇的職業技能 ID 列表 */
  selectedSkills: string[];
  /** 選擇變更回調 */
  onSelectionChange: (skills: string[]) => void;
  /** 鎖定技能 ID（不可取消勾選） */
  lockedSkillIds?: string[];
  /** 當前時代 */
  era?: string;
  /** 是否可編輯 */
  editable?: boolean;
  /** 角色卡目前技能（occupation modal 專用） */
  currentSkills?: SkillItemData[];
  /** 角色卡技能變更（occupation modal 專用） */
  onCurrentSkillsChange?: (skills: SkillItemData[]) => void;
}
