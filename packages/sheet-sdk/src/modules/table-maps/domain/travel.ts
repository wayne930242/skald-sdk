import type { TravelMode, TravelModeGroup, TravelPace, TravelRules, TravelText } from "@skald/sheet-sdk/modules/systems/domain/travel-rules";
import { convertDistance, type ScaleUnit } from "./scale";
import { elapsedTravelTime, roundedTravelMinutes } from "./travel-time";

/**
 * Travel time over a measured route (ADR 0029 §旅行時間): the generic baseline every System without
 * its own rules uses, and the one calculation for all of them. Pure; the panel formats the result.
 */

/** A generic mode: its name is the message `tableMaps.travel.modes.<id>`, in both locales. */
export type GenericTravelMode = Omit<TravelMode, "label" | "note" | "speedInput">;

/**
 * Typical sustained speeds (not top speeds), grouped for the picker. Walking,
 * horse, cart, sailing ship and flying are the ADR's baseline.
 */
export const GENERIC_TRAVEL_MODES = [
  { id: "walk", group: "land", kmPerHour: 5, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "horse", group: "land", kmPerHour: 8, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "oxcart", group: "vehicle", kmPerHour: 3, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "cart", group: "vehicle", kmPerHour: 4, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "carriage", group: "vehicle", kmPerHour: 8, hoursPerDay: 10, overnight: true, usesPace: false },
  { id: "bicycle", group: "vehicle", kmPerHour: 15, hoursPerDay: 6, overnight: true, usesPace: false },
  { id: "car1920s", group: "vehicle", kmPerHour: 30, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "carModern", group: "vehicle", kmPerHour: 90, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "steamTrain", group: "vehicle", kmPerHour: 45, hoursPerDay: 24, overnight: false, usesPace: false },
  { id: "modernTrain", group: "vehicle", kmPerHour: 100, hoursPerDay: 24, overnight: false, usesPace: false },
  { id: "rowboat", group: "water", kmPerHour: 4, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "sailingShip", group: "water", kmPerHour: 8, hoursPerDay: 24, overnight: false, usesPace: false },
  { id: "steamship", group: "water", kmPerHour: 25, hoursPerDay: 24, overnight: false, usesPace: false },
  { id: "flying", group: "air", kmPerHour: 15, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "propellerPlane", group: "air", kmPerHour: 250, hoursPerDay: 8, overnight: true, usesPace: false },
  { id: "jetAirliner", group: "air", kmPerHour: 800, hoursPerDay: 24, overnight: false, usesPace: false },
] as const satisfies readonly GenericTravelMode[];

type GenericId = (typeof GENERIC_TRAVEL_MODES)[number]["id"];
export const TRAVEL_ERAS = ["medieval", "industrial", "modern", "all"] as const;
export type TravelEra = (typeof TRAVEL_ERAS)[number];
const ERA_MODES: Record<Exclude<TravelEra, "all">, readonly GenericId[]> = {
  medieval: ["walk", "horse", "oxcart", "cart", "carriage", "rowboat", "sailingShip", "flying"],
  industrial: ["walk", "horse", "carriage", "bicycle", "car1920s", "steamTrain", "rowboat", "sailingShip", "steamship", "propellerPlane"],
  modern: ["walk", "bicycle", "carModern", "modernTrain", "rowboat", "steamship", "propellerPlane", "jetAirliner"],
};

/** Multiple distinct eras, a future setting, or no era: don't narrow the viewer's choices. */
export function travelEraFromTags(tags: readonly string[] = []): TravelEra {
  const eras = new Set<TravelEra>();
  for (const tag of tags) {
    if (tag === "ancient" || tag === "medieval") eras.add("medieval");
    else if (tag === "industrial" || tag === "modern") eras.add(tag);
    else if (tag === "future") eras.add("all");
  }
  return eras.size === 1 ? [...eras][0] : "all";
}

/** Forced march for the generic baseline: up to 4 more hours a day, no System risk text. */
export const GENERIC_MAX_EXTRA_HOURS = 4;

/** The one-off speed the user types (km/h or mph), offered under every System's modes. */
export const CUSTOM_SPEED_ID = "custom";
export const CUSTOM_SPEED_UNITS = { kmh: 1, mph: 1.609344 } as const;
export type CustomSpeedUnit = keyof typeof CUSTOM_SPEED_UNITS;

/** A mode as the panel offers it: its name in the viewer's locale. */
export interface TravelChoice extends Omit<TravelMode, "label" | "note" | "speedInput" | "group"> {
  readonly label: string;
  readonly group: TravelModeGroup | "custom";
  readonly note?: string;
  readonly speedInput?: { readonly label: string; readonly max: number };
}
export interface PaceChoice extends Omit<TravelPace, "label" | "summary"> { readonly label: string; readonly summary?: string }
export interface TravelChoices {
  readonly modes: readonly TravelChoice[];
  readonly paces: readonly PaceChoice[];
  readonly defaultPace: string | null;
  readonly maxExtraHours: number;
  readonly extendedSummary: string | null;
  readonly attribution: { readonly text: string; readonly licence: string; readonly url: string } | null;
}

const local = (x: TravelText, locale: string) => (locale === "zh-TW" ? x["zh-TW"] : x.en);

/**
 * System modes first, then the era's generic modes not already covered, then custom speed.
 */
export function travelChoices(rules: TravelRules | null, locale: string, generic: (id: string) => string, custom: { label: string; speed: string }, era: TravelEra = "all"): TravelChoices {
  const modes: TravelChoice[] = rules
    ? rules.modes.map(({ label, note, speedInput, ...mode }) => ({
      ...mode, label: local(label, locale), ...(note ? { note: local(note, locale) } : {}),
      ...(speedInput ? { speedInput: { label: local(speedInput.label, locale), max: speedInput.max } } : {}),
    }))
    : [];
  const covered = new Set([...modes.map(m => m.id), ...(rules?.coveredGenericModes ?? [])]);
  for (const mode of GENERIC_TRAVEL_MODES) {
    if (!covered.has(mode.id) && (era === "all" || ERA_MODES[era].includes(mode.id))) modes.push({ ...mode, label: generic(mode.id) });
  }
  modes.push({ id: CUSTOM_SPEED_ID, group: "custom", label: custom.label, kmPerHour: CUSTOM_SPEED_UNITS.kmh, hoursPerDay: 8, overnight: true,
    usesPace: false, speedInput: { label: custom.speed, max: 100_000 } });
  const paces = (rules?.paces ?? []).map(({ label, summary, ...pace }) => ({ ...pace, label: local(label, locale), ...(summary ? { summary: local(summary, locale) } : {}) }));
  return {
    modes, paces,
    defaultPace: rules?.defaultPace ?? paces[0]?.id ?? null,
    maxExtraHours: rules?.extended?.maxExtraHours ?? GENERIC_MAX_EXTRA_HOURS,
    extendedSummary: rules?.extended ? local(rules.extended.summary, locale) : null,
    attribution: rules?.attribution ? { text: local(rules.attribution.text, locale), licence: rules.attribution.licence, url: rules.attribution.url } : null,
  };
}

export type TravelUnavailable = "uncalibrated" | "customUnit" | "noRoute" | "noSpeed";
export type TravelWarning = "extraIgnored";

export interface TravelInput {
  /** The route's length in the map's unit. */
  readonly distance: number;
  /** The map's scale unit; null when the map has no scale. */
  readonly unit: ScaleUnit | null;
  readonly mode: Pick<TravelMode, "kmPerHour" | "overnight" | "usesPace" | "dailyPace"> & { readonly speedInput?: unknown };
  readonly pace?: Pick<TravelPace, "id" | "factor"> | null;
  /** The value the user entered for a mode with `speedInput`. */
  readonly speed?: number | null;
  readonly hoursPerDay: number;
  /** Forced march, hours beyond `hoursPerDay`; only for a mode that stops for the night. */
  readonly extraHours: number;
}

export type TravelEstimate =
  | { readonly status: "unavailable"; readonly reason: TravelUnavailable }
  | {
    readonly status: "ok";
    readonly km: number;
    readonly kmPerHour: number;
    readonly totalHours: number;
    /** Whole game minutes from departure through arrival, including stops. */
    readonly elapsedMinutes: number;
    readonly days: number;
    readonly hours: number;
    readonly minutes: number;
    /** Nights on the road; null for a mode that travels around the clock. */
    readonly nights: number | null;
    /** Travel hours in a day, forced march included. */
    readonly hoursPerDay: number;
    readonly extendedHoursPerDay: number;
    readonly warnings: readonly TravelWarning[];
  };

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/**
 * The total travel time cut into travel days of `hoursPerDay` (plus forced march), the rest in
 * hours and minutes. Nights = full travel days, one fewer when the last day ends exactly; a mode
 * that does not stop for the night (or a day of 24 hours) reports none.
 */
export function estimateTravel(input: TravelInput): TravelEstimate {
  if (input.unit === null) return { status: "unavailable", reason: "uncalibrated" };
  if (input.unit === "custom") return { status: "unavailable", reason: "customUnit" };
  if (!(input.distance > 0) || !Number.isFinite(input.distance)) return { status: "unavailable", reason: "noRoute" };
  const base = input.mode.speedInput ? (input.speed ?? 0) * input.mode.kmPerHour : input.mode.kmPerHour;
  const warnings: TravelWarning[] = [];
  const day = clamp(Math.round(input.hoursPerDay), 1, 24);
  let extra = clamp(Math.round(input.extraHours), 0, 24 - day);
  if (extra > 0 && !input.mode.overnight) { warnings.push("extraIgnored"); extra = 0; }
  const pace = input.mode.usesPace ? input.pace : null;
  const rule = input.mode.dailyPace;
  const factor = pace && rule?.factors[pace.id];
  let kmPerHour = base * (pace?.factor ?? 1);
  if (rule && factor) {
    const increments = (base / rule.incrementKm) * (day + extra) * factor;
    // Ignore conversion noise at an exact whole increment, not genuine fractional distance.
    kmPerHour = Math.floor(increments + Number.EPSILON * increments) * rule.incrementKm / (day + extra);
  }
  if (!(kmPerHour > 0) || !Number.isFinite(kmPerHour)) return { status: "unavailable", reason: "noSpeed" };
  const km = convertDistance(input.distance, input.unit, "km");
  const totalHours = km / kmPerHour;
  // Whole minutes, so an exact day stays exact; a trip is never shorter than a minute.
  const totalMinutes = roundedTravelMinutes(totalHours * 60);
  const dayMinutes = (day + extra) * 60;
  const days = Math.floor(totalMinutes / dayMinutes);
  const rest = totalMinutes - days * dayMinutes;
  const overnight = input.mode.overnight && day + extra < 24;
  return {
    status: "ok", km, kmPerHour, totalHours, days, hours: Math.floor(rest / 60), minutes: rest % 60,
    ...elapsedTravelTime(totalMinutes, dayMinutes, overnight),
    hoursPerDay: day + extra, extendedHoursPerDay: extra, warnings,
  };
}
