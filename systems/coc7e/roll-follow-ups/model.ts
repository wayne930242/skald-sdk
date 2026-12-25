import { evaluateFormulaSource, type FormulaLookupTables, type FormulaValue } from "@skald/formula";
import type { Coc7eFamilySlug, LoadedSystem } from "@skald/types/system";
import type { RollFollowUpResult } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";
import { buildCharacterFormulaValues } from "@skald/sheet-sdk/modules/sheet-schema";
import { buildFormulaContext } from "../domain/coc-default-skills";
import type { SkillItemData } from "../domain/types";
import { editionOf, mythosValue } from "../domain/play/edition";
import { parseBoundedDice } from "@skald/dice";
import { resolveWeaponCatalogId } from "../domain/play/weapon-extreme";
import { getCoc7eFamilyData } from "../data-access/family-data";
import type { HpState } from "../domain/play/damage";
import { sanEditionOf } from "../domain/play/san-edition";
import type { SanEditionState, SanOutcome, SanState } from "../domain/play/san-loss";
import { numeric, objectValue, readPath, readPlayVitals, readSanLossHistory } from "../domain/play/vitals";
import { COC_PLAY_PATHS as paths } from "../domain/play/paths";
export { applyWrites, revertChanges, type AppliedChange } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/follow-up-kit/changes";

/** Which CoC follow-up a desk result gets. */
export type CocFollowUpKind =
  | { kind: "san"; outcome: SanOutcome }
  | { kind: "damage" }
  | { kind: "extreme"; weaponId: string };

const SAN_OUTCOMES: Readonly<Record<string, SanOutcome>> = {
  critical: "success",
  extreme: "success",
  hard: "success",
  regular: "success",
  failure: "failure",
  fumble: "fumble",
};

/** A weapon row on the sheet, with the optional catalog id and impale toggle. */
export interface CocWeaponRow {
  id: string;
  name: string;
  skill: string;
  damage: string;
  catalogId?: string;
  impale?: boolean;
  range?: string;
  attacks?: string;
  malfunction?: string;
}

export function readWeapons(data: Readonly<Record<string, unknown>>): CocWeaponRow[] {
  const rows = Array.isArray(data.weapons) ? data.weapons : [];
  return rows.flatMap((row) => {
    const weapon = objectValue(row);
    if (!weapon || typeof weapon.id !== "string") return [];
    return [{
      id: weapon.id,
      name: typeof weapon.name === "string" ? weapon.name : "",
      skill: typeof weapon.skill === "string" ? weapon.skill : "",
      damage: typeof weapon.damage === "string" ? weapon.damage : "",
      ...(typeof weapon.catalogId === "string" && { catalogId: weapon.catalogId }),
      ...(typeof weapon.impale === "boolean" && { impale: weapon.impale }),
      ...(typeof weapon.range === "string" && { range: weapon.range }),
      ...(typeof weapon.attacks === "string" && { attacks: weapon.attacks }),
      ...(typeof weapon.malfunction === "string" && { malfunction: weapon.malfunction }),
    }];
  });
}

/**
 * A sheet weapon row with its catalog id resolved against the System's weapon catalog, the same way
 * the play model does: rows from the legacy picker carry generated ids and no catalog id.
 */
export function readWeapon(
  system: Pick<LoadedSystem, "schema">,
  data: Readonly<Record<string, unknown>>,
  weaponId: string,
): CocWeaponRow | undefined {
  const weapon = readWeapons(data).find((row) => row.id === weaponId);
  if (!weapon) return undefined;
  const catalogId = resolveWeaponCatalogId(weapon, getCoc7eFamilyData(editionOf(system.schema)).weapons);
  return catalogId ? { ...weapon, catalogId } : weapon;
}

/**
 * The follow-up of a CoC desk result: a SAN check (the `san` field's roll), a weapon's damage roll
 * (`damage:<row>`), or a weapon hit at Extreme or Critical (`weapon:<row>`) with readable damage.
 */
export function cocFollowUpKind(
  result: RollFollowUpResult,
  data: Readonly<Record<string, unknown>> | undefined,
): CocFollowUpKind | null {
  const key = result.rollKey ?? "";
  if (key === "san" && result.outcome && Object.hasOwn(SAN_OUTCOMES, result.outcome)) {
    return { kind: "san", outcome: SAN_OUTCOMES[result.outcome] };
  }
  if (key.startsWith("damage:") && result.target === undefined && result.total > 0) return { kind: "damage" };
  if (key.startsWith("weapon:") && (result.outcome === "extreme" || result.outcome === "critical")) {
    const weaponId = key.slice("weapon:".length);
    const weapon = data && readWeapons(data).find((row) => row.id === weaponId);
    if (weapon?.damage) return { kind: "extreme", weaponId };
  }
  return null;
}

/** The sheet's derived damage bonus (`+1D4`), from the schema formula and the System's lookup tables. */
export function damageBonusOf(system: Pick<LoadedSystem, "schema" | "dsl">, data: Record<string, unknown>): string | number | undefined {
  const field = system.schema.fields?.damageBonus;
  const formula = field && "formula" in field && typeof field.formula === "string" ? field.formula : undefined;
  const stored = data.damageBonus;
  if (!formula) return typeof stored === "string" || typeof stored === "number" ? stored : undefined;
  const tables = (system.dsl?.lookupTables as { tables?: Record<string, unknown> } | undefined)?.tables ?? {};
  const lookups: FormulaLookupTables = {};
  for (const [id, table] of Object.entries(tables)) {
    const entries = objectValue(table)?.entries;
    if (!Array.isArray(entries)) continue;
    lookups[id] = entries.flatMap((entry) => {
      const row = objectValue(entry);
      return row && typeof row.threshold === "number" && row.value !== undefined && row.value !== null
        ? [{ threshold: row.threshold, value: row.value as FormulaValue }]
        : [];
    });
  }
  const result = evaluateFormulaSource({
    formulaId: "coc7e.roll-follow-up.damage-bonus",
    source: formula,
    resultType: "string",
    character: buildCharacterFormulaValues(data),
    lookups,
  });
  if (result.status === "value" && (typeof result.value === "string" || typeof result.value === "number")) {
    return result.value;
  }
  return typeof stored === "string" || typeof stored === "number" ? stored : undefined;
}

export interface CocSheetState {
  slug: Coc7eFamilySlug;
  context: Record<string, number>;
  san: SanState;
  sanEdition: SanEditionState;
  hp: HpState;
  int: number;
  con: number;
}

/** What the CoC follow-ups read from a sheet: SAN and HP state, the edition, INT and CON. */
export function readCocSheet(system: Pick<LoadedSystem, "schema">, data: Record<string, unknown>): CocSheetState {
  const slug = editionOf(system.schema);
  const context = buildFormulaContext(data);
  context.cthulhuMythos = mythosValue(data, context);
  const vitals = readPlayVitals(data, system.schema.fields, context);
  const history = readSanLossHistory(data);
  const skills = (Array.isArray(data.skills) ? data.skills : []) as SkillItemData[];
  const mythosShocks = numeric(readPath(data, paths.mythosShocks)) ?? 0;
  const san: SanState = { current: vitals.san.current, skills, mythosShocks, history };
  const sanEdition = sanEditionOf(slug, data, vitals.san.current, history, context.pow ?? 0);
  const hp: HpState = {
    current: vitals.hp.current,
    max: vitals.hp.max,
    majorWound: data.majorWound === true,
    unconscious: data.unconscious === true,
    dying: data.dying === true,
  };
  return { slug, context, san, sanEdition, hp, int: context.int ?? 0, con: context.con ?? 0 };
}

/** The dice of a loss or damage roll as the dice engine reads them (`1D4+1` → `1d4+1`). */
export function rollExpression(text: string): string {
  return text.trim().replace(/D/g, "d");
}

/** Each die of a bounded dice expression at its highest face: a fumble's maximum loss as a result-only roll. */
export function maxFaces(text: string): { sides: number; face: number }[] | null {
  const dice = parseBoundedDice(text);
  if (!dice) return null;
  return dice.dice.flatMap(({ count, sides, sign }) =>
    Array.from({ length: count }, () => ({ sides, face: sign === 1 ? sides : 1 })));
}
