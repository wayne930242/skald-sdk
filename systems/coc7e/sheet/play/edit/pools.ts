import type { Coc7eFamilySlug } from "@skald/types/system";
import { eraUsesOccupation } from "../../../domain/constants";
import { customOccupationFormulaSource } from "../../../domain/occupation-formula";
import { skillPools, type AllocatedSkill, type SkillPools } from "../../../domain/play/skill-allocation";
import {
  calculateInterestSkillPoints,
  calculateOccupationSkillPoints,
  getParsedOccupationForEra,
} from "../../../data-access/helpers";

const ATTRIBUTES = ["str", "con", "siz", "dex", "app", "int", "pow", "edu"] as const;

function attributesOf(data: Record<string, unknown>): Record<string, { value: number }> {
  return Object.fromEntries(ATTRIBUTES.map((id) => {
    const raw = (data[id] as { value?: unknown } | undefined)?.value;
    return [id, { value: typeof raw === "number" && Number.isFinite(raw) ? raw : 0 }];
  }));
}

function stored(data: Record<string, unknown>, key: string): number | undefined {
  const value = (data.skillPoints as Record<string, unknown> | undefined)?.[key];
  return typeof value === "number" && value > 0 ? value : undefined;
}

function safe(run: () => number): number | undefined {
  try {
    const value = run();
    return Number.isFinite(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The two pools' totals from the card as it is now, as the occupation handlers compute them: the
 * occupation's skill point formula (or the custom one) over the current characteristics, and
 * INT × 2. An era without occupations (free points) and a card whose occupation is not in the
 * catalog keep the stored totals.
 */
export function poolTotals(data: Record<string, unknown>, slug: Coc7eFamilySlug): { occupation?: number; interest?: number } {
  const era = typeof data.era === "string" ? data.era : "1920s";
  if (!eraUsesOccupation(era)) return { occupation: stored(data, "occupationTotal"), interest: stored(data, "interestTotal") };
  const attributes = attributesOf(data);
  const name = typeof data.occupation === "string" ? data.occupation : "";
  const parsed = name && name !== "__custom__" ? getParsedOccupationForEra(name, era, slug) : null;
  const occupation = parsed
    ? safe(() => calculateOccupationSkillPoints(parsed.skillPointFormula, attributes))
    : name === "__custom__" && data.customOccupationFormula
      ? safe(() => calculateOccupationSkillPoints(customOccupationFormulaSource(data.customOccupationFormula), attributes))
      : undefined;
  const interest = attributes.int.value > 0 ? calculateInterestSkillPoints(attributes) : undefined;
  return {
    occupation: occupation ?? stored(data, "occupationTotal"),
    interest: interest ?? stored(data, "interestTotal"),
  };
}

export function hasPoolAllocations(rows: readonly AllocatedSkill[]): boolean {
  return rows.some((row) => row.occupationPoints !== undefined || row.interestPoints !== undefined);
}

export function cardPools(data: Record<string, unknown>, slug: Coc7eFamilySlug, rows: readonly AllocatedSkill[], allocated = hasPoolAllocations(rows)): SkillPools {
  const pools = skillPools(rows, poolTotals(data, slug));
  if (allocated) return pools;
  return {
    occupation: { ...pools.occupation, used: stored(data, "occupationUsed") ?? 0 },
    interest: { ...pools.interest, used: stored(data, "interestUsed") ?? 0 },
  };
}
