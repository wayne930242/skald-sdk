import type { Coc7eFamilyData } from "@skald/system-coc7e/public/family-data";

export interface SkillChoice {
  type: "group" | "list" | "any";
  group?: string;
  options?: string[];
  count: number;
}

/**
 * 根據選擇項定義取得允許的技能 ID 列表
 *
 * 群組 ID → 技能 ID 的對應（使用 colon 格式對應 skills-master.json 中的 ID）
 * 來自該 CoC 7e 系統自己的 `skillRules.occupationSkillGroups`。
 */
export function getAllowedSkillIds(
  choice: SkillChoice,
  family: Coc7eFamilyData,
): string[] {
  const allSkills = family.skillsMaster.skills;
  if (choice.type === "group" && choice.group) {
    // 群組選擇 - 取得群組內所有技能
    return family.skillRules.occupationSkillGroups[choice.group] || [];
  }

  if (choice.type === "list" && choice.options) {
    // 列表選擇 - 直接使用選項列表
    return choice.options;
  }

  if (choice.type === "any") {
    // 任意技能
    if (choice.options && choice.options.length > 0) {
      // 如果有指定基礎選項，限定為該類型的專門技能
      const baseId = choice.options[0];
      return allSkills
        .filter(
          (s) => s.id.startsWith(baseId) || s.specializationGroup === baseId,
        )
        .map((s) => s.id);
    }
    // 否則允許所有技能
    return allSkills.map((s) => s.id);
  }

  return [];
}

export function parseParentSkillId(skillId: string): string {
  const blankMatch = skillId.match(/^(.+)\[\d+\]$/);
  if (blankMatch) return blankMatch[1];

  const specMatch = skillId.match(/^(.+):(.+)$/);
  if (specMatch) return specMatch[1];

  return skillId;
}

export function isSkillMatchAllowed(skillId: string, allowedId: string): boolean {
  if (skillId === allowedId) return true;

  const parentSkillId = parseParentSkillId(skillId);
  if (parentSkillId === allowedId) return true;
  const allowedParentId = parseParentSkillId(allowedId);
  if (parentSkillId === allowedParentId) return true;

  return false;
}

export interface FixedSkillClaims {
  /** Fixed ids that no selected row could stand for. */
  missing: string[];
  /** Selected rows consumed by a fixed skill; they never fill a choice. */
  claimedRows: Set<string>;
}

/**
 * Decide which selected row stands for each fixed skill. Each fixed skill
 * claims exactly one row: the exact id first; otherwise one unclaimed row of
 * the same parent (a sheet slot such as `art_craft[1]` or any specialization),
 * preferring a row whose specialization name matches (`nameMatches`). Other
 * rows of the same parent stay free to fill choices.
 */
export function claimFixedSkills(
  fixedSkills: string[],
  selected: string[],
  nameMatches?: (selectedId: string, fixedId: string) => boolean,
): FixedSkillClaims {
  const claimedRows = new Set<string>();
  const claimedFixed = new Set<number>();
  const pool = [...new Set(selected)];

  fixedSkills.forEach((fixedId, i) => {
    if (claimedFixed.has(i)) return;
    if (pool.includes(fixedId) && !claimedRows.has(fixedId)) {
      claimedRows.add(fixedId);
      claimedFixed.add(i);
    }
  });

  const sameParent = (rowId: string, fixedId: string) =>
    !claimedRows.has(rowId) &&
    parseParentSkillId(rowId) === parseParentSkillId(fixedId);

  const passes: Array<(rowId: string, fixedId: string) => boolean> = [
    (rowId, fixedId) =>
      sameParent(rowId, fixedId) && !!nameMatches?.(rowId, fixedId),
    sameParent,
  ];
  for (const accepts of passes) {
    fixedSkills.forEach((fixedId, i) => {
      if (claimedFixed.has(i)) return;
      const row = pool.find((rowId) => accepts(rowId, fixedId));
      if (row === undefined) return;
      claimedRows.add(row);
      claimedFixed.add(i);
    });
  }

  return {
    missing: fixedSkills.filter((_, i) => !claimedFixed.has(i)),
    claimedRows,
  };
}

/**
 * Matcher for `claimFixedSkills`: a sheet row matches a fixed specialization
 * when its specialization name equals the id suffix (`appraise`) or the
 * localized skill name.
 */
export function createSpecializationNameMatcher(
  rows: ReadonlyArray<{ id: string; specializationName?: string }> | undefined,
  localize?: (fixedId: string) => string | undefined,
): (rowId: string, fixedId: string) => boolean {
  const norm = (v: string) =>
    v.replace(/[()（）[\]【】\s_]/g, "").toLowerCase();
  return (rowId, fixedId) => {
    const name = rows?.find((row) => row.id === rowId)?.specializationName;
    const spec = fixedId.split(":")[1];
    if (!name || !spec) return false;
    const candidates = [spec, localize?.(fixedId)].filter(
      (c): c is string => !!c,
    );
    return candidates.some((c) => norm(c) === norm(name));
  };
}
