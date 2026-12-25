import type { CocSkillListField } from "@skald/types/schema";
import type { StatGroup, StatRow, RowSelector, RowSelectorContext } from "@skald/sheet-sdk/modules/character/ui/renderer/row-selectors";
import type { SkillItemData } from "../../domain/types";
import { resolveCocSkillItems } from "../../domain/coc-default-skills";
import { skillDisplayName } from "./skill-list-model";
import { skillNameFallback } from "../../domain/skill-utils";

// ============================================================================
// coc-skill-list
// ============================================================================

/**
 * SkillListInput 解讀技能 id 的方式：`parent[n]` 是空白專門技能欄，
 * `parent:spec` 是特定專門技能。（utils/skill-utils 的版本不認 `parent:spec`。）
 */
function parseCocSkillId(skillId: string): {
  isBlankSlot: boolean;
  parentSkillId?: string;
  specializationId?: string;
} {
  const blank = skillId.match(/^(.+)\[(\d+)\]$/);
  if (blank) return { isBlankSlot: true, parentSkillId: blank[1] };
  const spec = skillId.match(/^(.+):(.+)$/);
  if (spec) return { isBlankSlot: false, parentSkillId: spec[1], specializationId: spec[2] };
  return { isBlankSlot: false };
}

function stripBrackets(value: string): string {
  return value.replace(/[()（）[\]【】]/g, "").trim();
}

function titleCaseSnake(value: string): string {
  return value
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function translateOr(ctx: RowSelectorContext, key: string, fallback: string): string {
  const translated = ctx.t(key);
  return translated === key ? fallback : translated;
}

function cocDisplayName(ctx: RowSelectorContext, skill: SkillItemData): string {
  const key = skill.name || skill.id;
  const translated = translateOr(ctx, `skill.${key}`, key);
  if (translated !== key) return translated;
  return key.startsWith("unknown_") ? key.substring(8) : key;
}

/** 與 SkillListInput 同一套排序：非專門技能在前，專門技能依父技能分組，其餘依 id */
function compareCocSkills(a: SkillItemData, b: SkillItemData): number {
  const parsedA = parseCocSkillId(a.id);
  const parsedB = parseCocSkillId(b.id);
  const isSpecA = a.isSpecialization || parsedA.parentSkillId !== undefined;
  const isSpecB = b.isSpecialization || parsedB.parentSkillId !== undefined;
  if (!isSpecA && isSpecB) return -1;
  if (isSpecA && !isSpecB) return 1;
  if (isSpecA && isSpecB) {
    const parentA = parsedA.parentSkillId || a.id;
    const parentB = parsedB.parentSkillId || b.id;
    if (parentA !== parentB) return parentA.localeCompare(parentB);
  }
  return a.id.localeCompare(b.id);
}

function cocRow(ctx: RowSelectorContext, skill: SkillItemData, group: string): StatRow {
  const base = typeof skill.baseValue === "number" ? skill.baseValue : 1;
  const value = skill.value ?? base;
  const row: StatRow = {
    id: skill.id,
    name: skill.name || skill.id,
    label: cocDisplayName(ctx, skill),
    group,
    base,
    value,
    half: Math.floor(value / 2),
    fifth: Math.floor(value / 5),
    improvable: skill.canImprove !== false,
    improved: skill.improved === true,
  };

  if (skill.isSpecialization) {
    const parsed = parseCocSkillId(skill.id);
    if (parsed.parentSkillId) {
      row.parentLabel = translateOr(
        ctx,
        `skill.${parsed.parentSkillId}`,
        titleCaseSnake(parsed.parentSkillId),
      );
    }
    if (skill.specializationName) {
      row.specName = stripBrackets(skill.specializationName);
    } else if (parsed.isBlankSlot) {
      row.specName = "";
    } else {
      const fullKey = skill.name || skill.id;
      row.specName = translateOr(
        ctx,
        `skill.${fullKey}`,
        parsed.specializationId ? titleCaseSnake(parsed.specializationId) : "",
      );
    }
  }
  return row;
}

function cocItems(source: CocSkillListField, ctx: RowSelectorContext): SkillItemData[] {
  if (!ctx.system) return [];
  const stored = ctx.data[source.id];
  return resolveCocSkillItems({
    defaultSkills: source.defaultSkills,
    stored: Array.isArray(stored) ? (stored as SkillItemData[]) : undefined,
    data: ctx.data,
    system: ctx.system,
  });
}

export const cocSkillListSelector: RowSelector<CocSkillListField> = {
  shortcutNameFallback: skillNameFallback,
  defaultRowRoll: "{{#coc[@row.value]}}",
  fallbackRowRoll: "coc7:1d100<={{@row.value}}",

  entryLabel(entry, t) {
    if (typeof entry.id === "string") {
      const name = typeof entry.name === "string" ? entry.name : "";
      const spec = typeof entry.specializationName === "string" ? entry.specializationName.trim() : "";
      if (entry.isSpecialization === true && spec) {
        const parentId = entry.id.split(":")[0].replace(/\[\d+\]$/, "");
        const parent = skillDisplayName(t, { id: parentId, name: parentId });
        return `${parent} ${spec}`;
      }
      return skillDisplayName(t, { id: entry.id, name: name || entry.id });
    }
    return undefined;
  },

  rows(source, ctx) {
    const visible = cocItems(source, ctx).filter((skill) => !skill.hiddenByEra);
    const categories = source.categories ?? [];

    if (categories.length === 0) {
      return {
        rows: [...visible].sort(compareCocSkills).map((s) => cocRow(ctx, s, "all")),
        groups: [{ id: "all", label: "" }],
      };
    }

    // SkillListInput：有 other 分類就把未知分類歸進去，否則歸進「自訂技能」
    const hasOther = categories.some((cat) => cat.id === "other");
    const fallback = hasOther ? "other" : "custom";
    const known = new Set(categories.map((cat) => cat.id));
    const groups: StatGroup[] = categories.map((cat) => ({
      id: cat.id,
      label: ctx.resolveI18n(cat.label),
    }));
    if (!hasOther) groups.push({ id: "custom", label: ctx.t("customSkills") });

    const rows: StatRow[] = [];
    for (const group of groups) {
      const members = visible.filter((skill) => {
        const category = skill.category || fallback;
        return (known.has(category) ? category : fallback) === group.id;
      });
      for (const skill of members.sort(compareCocSkills)) {
        rows.push(cocRow(ctx, skill, group.id));
      }
    }
    return { rows, groups };
  },

  setRow(source, ctx, rowId, patch) {
    // 與 SkillListInput 相同：寫回整個「目前顯示的」陣列。
    // skills 從未存過時，這一步把即時預設清單落地
    const items = cocItems(source, ctx);
    const next = items.map((skill) => {
      if (skill.id !== rowId) return skill;
      const updated: SkillItemData = { ...skill };
      if (patch.value !== undefined) updated.value = patch.value;
      if (patch.improved !== undefined) updated.improved = patch.improved;
      if (patch.specName !== undefined) {
        updated.specializationName = stripBrackets(patch.specName);
      }
      return updated;
    });
    return { [source.id]: next };
  },
};
