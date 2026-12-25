import type { SkillItemData } from "../types";
import { playSkillValue } from "./skill-value";

/**
 * A skill row with its creation points split out (the play view's skill editor). `value`
 * stays the row's total, which every other reader (rolls, print, the template form) uses; the
 * split is the points the editor allocated from the occupation and interest pools. Growth is what
 * the total holds above them, so an improvement roll that raises `value` shows up as growth.
 */
export interface AllocatedSkill extends SkillItemData {
  occupationPoints?: number;
  interestPoints?: number;
}

export interface SkillSplit {
  base: number;
  occupation: number;
  interest: number;
  /** The rest of the total: improvement, and on a card made before the split, every point. */
  growth: number;
  total: number;
}

function points(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

/** A row's base value: the resolved number (formula bases are resolved by the play model). */
export function skillBase(row: Pick<SkillItemData, "baseValue">): number {
  return typeof row.baseValue === "number" ? row.baseValue : 1;
}

export function readSkillSplit(row: AllocatedSkill): SkillSplit {
  const base = skillBase(row);
  const total = playSkillValue(row);
  const occupation = points(row.occupationPoints);
  const interest = points(row.interestPoints);
  return { base, occupation, interest, growth: total - base - occupation - interest, total };
}

export interface SkillEdit {
  occupation: number;
  interest: number;
  growth: number;
  /** Only a custom skill's base is the player's; other bases follow the rules. */
  base?: number;
  occupational?: boolean;
  /** A specialization's name, or a custom skill's name. */
  name?: string;
}

/** The row after the editor's values: `value` is base + occupation + interest + growth. */
export function applySkillEdit<T extends AllocatedSkill>(row: T, edit: SkillEdit, options: { customName: boolean }): T {
  const base = edit.base === undefined ? skillBase(row) : Math.max(0, Math.round(edit.base));
  const occupation = points(edit.occupation);
  const interest = points(edit.interest);
  const growth = Math.round(Number.isFinite(edit.growth) ? edit.growth : 0);
  const next: T = { ...row, value: Math.max(0, base + occupation + interest + growth) };
  if (edit.base !== undefined) next.baseValue = base;
  if (occupation > 0) next.occupationPoints = occupation;
  else delete next.occupationPoints;
  if (interest > 0) next.interestPoints = interest;
  else delete next.interestPoints;
  if (edit.occupational !== undefined) next.occupational = edit.occupational;
  if (edit.name !== undefined) {
    const name = edit.name.replace(/[()（）[\]【】]/g, "").trim();
    if (options.customName) next.name = name || row.name;
    else if (name) next.specializationName = name;
    else delete next.specializationName;
  }
  return next;
}

export interface SkillPool {
  /** `undefined` when the card has no total for it (no occupation, a formula that cannot run). */
  total: number | undefined;
  used: number;
}

export interface SkillPools {
  occupation: SkillPool;
  interest: SkillPool;
}

/** Points the rows spend from each pool; rows hidden by the era do not count (as the era handler). */
export function spentSkillPoints(rows: readonly AllocatedSkill[]): { occupation: number; interest: number } {
  let occupation = 0;
  let interest = 0;
  for (const row of rows) {
    if (row.hiddenByEra) continue;
    occupation += points(row.occupationPoints);
    interest += points(row.interestPoints);
  }
  return { occupation, interest };
}

export function skillPools(rows: readonly AllocatedSkill[], totals: { occupation?: number; interest?: number }): SkillPools {
  const used = spentSkillPoints(rows);
  return {
    occupation: { total: totals.occupation, used: used.occupation },
    interest: { total: totals.interest, used: used.interest },
  };
}

/** `skillPoints` after an edit: the totals the pools read and the points used, the rest kept. */
export function nextSkillPoints(
  previous: unknown,
  pools: SkillPools,
): Record<string, number> {
  const stored = (previous !== null && typeof previous === "object" ? previous : {}) as Record<string, unknown>;
  const kept = Object.fromEntries(Object.entries(stored).filter(([, value]) => typeof value === "number")) as Record<string, number>;
  return {
    bonusTotal: 0,
    bonusUsed: 0,
    ...kept,
    occupationTotal: pools.occupation.total ?? kept.occupationTotal ?? 0,
    occupationUsed: pools.occupation.used,
    interestTotal: pools.interest.total ?? kept.interestTotal ?? 0,
    interestUsed: pools.interest.used,
  };
}
