import { SCALE_UNITS, type ScaleUnit } from "./scale";
import { estimateTravel, TRAVEL_ERAS, type TravelEra, type TravelInput } from "./travel";
import { travelTimeline } from "./travel-time";

/**
 * A journey's travel settings as the browser that planned it saved them (the database's
 * `travel`, the client's own object of at most 1 KB): the whole estimate input at creation, so a
 * reader computes the same schedule without the System's rules, and the names the planner saw.
 * A map without a usable scale saves no travel; its journey carries a manual total instead.
 */
export interface JourneyTravel {
  readonly v: 1;
  readonly mode: { readonly id: string; readonly label: string };
  readonly pace: { readonly id: string; readonly label: string } | null;
  readonly era: TravelEra;
  readonly input: JourneyTravelInput;
}

export interface JourneyTravelInput extends Omit<TravelInput, "mode" | "unit"> {
  readonly unit: Exclude<ScaleUnit, "custom">;
  readonly mode: Pick<TravelInput["mode"], "kmPerHour" | "overnight" | "usesPace" | "dailyPace"> & { readonly speedInput?: true };
}

/** The database's bound on the saved object. */
export const JOURNEY_TRAVEL_BYTES = 1024;
const LABEL_MAX = 80;

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const whole = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= LABEL_MAX;

function named(raw: unknown): { id: string; label: string } | null {
  return isRecord(raw) && text(raw.id) && text(raw.label) ? { id: raw.id, label: raw.label } : null;
}

function dailyPace(raw: unknown): TravelInput["mode"]["dailyPace"] | null {
  if (!isRecord(raw) || !positive(raw.incrementKm) || !isRecord(raw.factors)) return null;
  const factors = Object.entries(raw.factors);
  if (!factors.every(([, factor]) => positive(factor))) return null;
  return { incrementKm: raw.incrementKm, factors: Object.fromEntries(factors) as Record<string, number> };
}

function input(raw: unknown): JourneyTravelInput | null {
  if (!isRecord(raw) || !positive(raw.distance) || !isRecord(raw.mode)) return null;
  const unit = SCALE_UNITS.find((u) => u === raw.unit && u !== "custom") as JourneyTravelInput["unit"] | undefined;
  if (!unit) return null;
  const mode = raw.mode;
  if (!positive(mode.kmPerHour) || typeof mode.overnight !== "boolean" || typeof mode.usesPace !== "boolean") return null;
  if (mode.speedInput !== undefined && mode.speedInput !== true) return null;
  const rule = mode.dailyPace === undefined ? undefined : dailyPace(mode.dailyPace);
  if (rule === null) return null;
  const pace = raw.pace === null || raw.pace === undefined ? null
    : isRecord(raw.pace) && text(raw.pace.id) && positive(raw.pace.factor) ? { id: raw.pace.id, factor: raw.pace.factor } : undefined;
  if (pace === undefined) return null;
  const speed = raw.speed === null || raw.speed === undefined ? null : positive(raw.speed) ? raw.speed : undefined;
  if (speed === undefined) return null;
  if (!whole(raw.hoursPerDay, 1, 24) || !whole(raw.extraHours, 0, 23)) return null;
  return {
    distance: raw.distance, unit,
    mode: { kmPerHour: mode.kmPerHour, overnight: mode.overnight, usesPace: mode.usesPace,
      ...(rule ? { dailyPace: rule } : {}), ...(mode.speedInput ? { speedInput: true as const } : {}) },
    pace, speed, hoursPerDay: raw.hoursPerDay, extraHours: raw.extraHours,
  };
}

/** A saved `travel`, or null for none, another client's shape, or a damaged one. */
export function parseJourneyTravel(raw: unknown): JourneyTravel | null {
  if (!isRecord(raw) || raw.v !== 1) return null;
  const mode = named(raw.mode);
  const pace = raw.pace === null ? null : named(raw.pace);
  const era = TRAVEL_ERAS.find((e) => e === raw.era);
  const parsed = input(raw.input);
  if (!mode || pace === undefined || (raw.pace !== null && !pace) || !era || !parsed) return null;
  return { v: 1, mode, pace, era, input: parsed };
}

/**
 * The object to save for an estimate the panel made, or null when it would not fit the
 * server's bound or would not estimate (a map without a usable scale, no speed).
 */
export function journeyTravel(value: Omit<JourneyTravel, "v">): JourneyTravel | null {
  const travel: JourneyTravel = { v: 1, ...value };
  if (new TextEncoder().encode(JSON.stringify(travel)).length > JOURNEY_TRAVEL_BYTES) return null;
  const parsed = parseJourneyTravel(JSON.parse(JSON.stringify(travel)));
  return parsed && journeyTravelTime(parsed) ? parsed : null;
}

/**
 * The saved settings' schedule over the whole route, nights included (ADR 0035 §分段與過夜), or
 * null when they no longer estimate.
 */
export function journeyTravelTime(travel: JourneyTravel) {
  const estimate = estimateTravel(travel.input);
  return estimate.status === "ok" ? travelTimeline(estimate) : null;
}

/** Whole game minutes from departure through arrival for the saved settings, or null. */
export function journeyTravelMinutes(travel: JourneyTravel): number | null {
  return journeyTravelTime(travel)?.at(1).elapsedMinutes ?? null;
}
