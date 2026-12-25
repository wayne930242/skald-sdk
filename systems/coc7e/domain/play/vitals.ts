import { evaluateFormulaSource } from "@skald/formula";
import type { CocTrackedResourceField, Field } from "@skald/types/schema";
import { COC7E_CLASSIC_SLUG, type Coc7eFamilySlug } from "@skald/types/system";
import { COC_PLAY_PATHS as paths } from "./paths";
import { hostRulesOf } from "./edition-rules";
import { hostEditionRules } from "./host-edition";
import type { SanLossEntry } from "./san-loss";

export interface PlayVital {
  current: number;
  max: number;
  /** The maximum is a player's override of the derived value (shown as such). */
  maxOverridden?: boolean;
}

export type PlayVitals = Record<"hp" | "mp" | "san" | "luck", PlayVital>;
export type PlayFields = Readonly<Record<string, Field>> | undefined;

export function objectValue(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

export function readPath(data: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => objectValue(value)?.[key], data);
}

export function numeric(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readTrackedField(fields: PlayFields, id: string): CocTrackedResourceField | undefined {
  const field = fields?.[id];
  return field?.type === "coc-tracked-resource" ? field : undefined;
}

function evaluateResource(source: string | number | undefined, context: Record<string, number>): number | undefined {
  if (typeof source !== "string") return source;
  const result = evaluateFormulaSource({ formulaId: "coc7e.play.resource", source, resultType: "number", character: context });
  return result.status === "value" ? numeric(result.value) : undefined;
}

function readVital(
  data: Record<string, unknown>,
  context: Record<string, number>,
  field: CocTrackedResourceField | undefined,
  resource: keyof PlayVitals,
  saved: boolean,
): Partial<PlayVital> {
  const stored = objectValue(data[resource]);
  const unadjustedMax = evaluateResource(field?.maxValue, context) ?? numeric(stored?.max);
  // Match the existing Pulp HP renderer: double the derived maximum, not the stored current.
  const pulp = resource === "hp" && readPath(data, "pulpSettings.pulpHp") === true;
  const max = unadjustedMax === undefined ? undefined : unadjustedMax * (pulp ? 2 : 1);
  const currentPath = field?.currentValue || paths[`${resource}Current`];
  const start = evaluateResource(field?.startValue, context) ?? numeric(stored?.start);
  const followed = field?.follow === "max" ? max : start;
  const current = numeric(readPath(data, currentPath)) ?? followed ?? (saved ? undefined : max);
  return { current, max };
}

/**
 * The maxima with the card's derived-value overrides (`hp_max`, `mp_max`, `san_max` in the
 * template's formula runtime) on top, as the template's tracked-resource field shows them: Pulp
 * HP doubles an overridden HP maximum too.
 */
type SavedPlayVitals = Record<keyof PlayVitals, Partial<PlayVital>>;

export function withMaxOverrides(vitals: PlayVitals, overrides: Readonly<Record<string, unknown>> | undefined, data: Record<string, unknown>): PlayVitals;
export function withMaxOverrides(vitals: SavedPlayVitals, overrides: Readonly<Record<string, unknown>> | undefined, data: Record<string, unknown>): SavedPlayVitals;
export function withMaxOverrides(
  vitals: SavedPlayVitals,
  overrides: Readonly<Record<string, unknown>> | undefined,
  data: Record<string, unknown>,
): SavedPlayVitals {
  if (!overrides) return vitals;
  let next = vitals;
  for (const vital of ["hp", "mp", "san"] as const) {
    const override = numeric(overrides[`${vital}_max`]);
    if (override === undefined) continue;
    const pulp = vital === "hp" && readPath(data, "pulpSettings.pulpHp") === true;
    next = { ...next, [vital]: { ...next[vital], max: override * (pulp ? 2 : 1), maxOverridden: true } };
  }
  return next;
}

/** Only the maxima the version's formulas resolve (Pulp HP doubled); no saved fallback. */
export function readVitalCaps(data: Record<string, unknown>, fields: PlayFields, context: Record<string, number>): SavedPlayVitals {
  const cap = (resource: keyof PlayVitals, fieldId: string): Partial<PlayVital> => {
    const max = evaluateResource(readTrackedField(fields, fieldId)?.maxValue, context);
    const pulp = resource === "hp" && readPath(data, "pulpSettings.pulpHp") === true;
    return max === undefined ? {} : { max: max * (pulp ? 2 : 1) };
  };
  return { hp: cap("hp", "hp"), san: cap("san", "san"), mp: cap("mp", "mp"), luck: cap("luck", "luck_track") };
}

/** `context` is the formula context, with `cthulhuMythos` already resolved for the SAN maximum. */
export function readPlayVitals(data: Record<string, unknown>, fields: PlayFields, context: Record<string, number>): PlayVitals;
export function readPlayVitals(data: Record<string, unknown>, fields: PlayFields, context: Record<string, number>, mode: "saved"): SavedPlayVitals;
export function readPlayVitals(data: Record<string, unknown>, fields: PlayFields, context: Record<string, number>, mode?: "saved"): SavedPlayVitals {
  function read(resource: keyof PlayVitals, fieldId: string) {
    const value = readVital(data, context, readTrackedField(fields, fieldId), resource, mode === "saved");
    return mode === "saved" ? value : { current: value.current ?? 0, max: value.max ?? 0 };
  }
  return {
    hp: read("hp", "hp"), san: read("san", "san"), mp: read("mp", "mp"), luck: read("luck", "luck_track"),
  };
}

/** Active status ids: the schema's HP and SAN markers, then the edition's derived ones. */
export function readPlayFlags(
  data: Record<string, unknown>,
  fields: PlayFields,
  slug: Coc7eFamilySlug,
  sanCurrent: number,
): string[] {
  const markers = [
    ...readTrackedField(fields, "hp")?.statusMarkers ?? [],
    ...readTrackedField(fields, "san")?.statusMarkers ?? [],
  ];
  const flags = markers.filter(({ id }) => data[id] === true).map(({ id }) => id);
  if (slug === COC7E_CLASSIC_SLUG && readPath(data, paths.indefinite) === true) flags.push("indefinite");
  const zeroSanFlag = hostRulesOf(slug)?.zeroSanFlag;
  if (zeroSanFlag && sanCurrent === 0) flags.push(zeroSanFlag);
  return flags;
}

/** The stored SAN loss entries the counters hold, dropping malformed ones. */
export function readSanLossHistory(data: Record<string, unknown>): SanLossEntry[] {
  const history = readPath(data, paths.sanLoss);
  return (Array.isArray(history) ? history : []).filter((entry): entry is SanLossEntry => {
    const row = objectValue(entry);
    return !!row && typeof row.at === "string" && typeof row.scope === "string" && (row.scope === "day" || row.scope === hostEditionRules?.scope) &&
      typeof row.amount === "number" && Number.isSafeInteger(row.amount) && row.amount > 0;
  });
}
