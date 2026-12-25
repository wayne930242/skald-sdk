import type { TravelMode, TravelModeGroup, TravelRules, TravelText } from "@skald/sheet-sdk/modules/systems";
import { travelRulesProblems } from "@skald/sheet-sdk/modules/systems";

/** One mile in kilometres: the SRD gives speeds in miles per hour, the contract in km/h. */
export const KM_PER_MILE = 1.609344;

interface PaceData { id: string; label: TravelText; milesPerHour: number; milesPerDay: number; summary: TravelText }
interface ModeData {
  id: string; group: TravelModeGroup; label: TravelText; hoursPerDay: number; overnight: boolean; usesPace: boolean;
  milesPerHour?: number; milesPerHourPerSpeed?: number;
  dailyMilePaceRatios?: Readonly<Record<string, readonly number[]>>; note?: TravelText; crewed?: boolean;
  speedInput?: { label: TravelText; max: number };
}
/** `data/dnd5e-2024/travel.json`: the SRD's numbers as printed (miles), with the zh-TW names. */
export interface Dnd5eTravelData {
  attribution: NonNullable<TravelRules["attribution"]>;
  normalMilesPerDay: number;
  paces: PaceData[];
  defaultPace: string;
  modes: ModeData[];
  vesselNotes: { crewed: TravelText; small: TravelText };
  extended: NonNullable<TravelRules["extended"]>;
}

/**
 * The SRD's travel rules as `TravelRules`. A pace's factor is its distance per day against the
 * Normal pace's (30, 24 and 18 miles a day), so an 8-hour day matches the Travel Pace table.
 * Vessels take the crewed or small-boat note; a mode with `milesPerHourPerSpeed` takes the Speed
 * the user enters (special movement: miles per hour = Speed ÷ 10).
 */
export function dnd5eTravelRules(data: Dnd5eTravelData): TravelRules {
  const modes = data.modes.map((mode): TravelMode => {
    const perHour = mode.milesPerHourPerSpeed ?? mode.milesPerHour;
    if (perHour === undefined) throw new Error(`D&D travel mode ${mode.id} has no speed`);
    const note = mode.note ?? (mode.crewed === undefined ? undefined : data.vesselNotes[mode.crewed ? "crewed" : "small"]);
    return {
      id: mode.id, label: mode.label, group: mode.group, kmPerHour: perHour * KM_PER_MILE, hoursPerDay: mode.hoursPerDay,
      ...(mode.dailyMilePaceRatios ? { dailyPace: { incrementKm: KM_PER_MILE, factors: Object.fromEntries(
        Object.entries(mode.dailyMilePaceRatios).map(([id, [n, d]]) => [id, n / d])) } } : {}),
      overnight: mode.overnight, usesPace: mode.usesPace, ...(note ? { note } : {}), ...(mode.speedInput ? { speedInput: mode.speedInput } : {}),
    };
  });
  const rules: TravelRules = {
    modes,
    // On foot, Mount, Land vehicle and Special movement already estimate these trips.
    // The SRD rowboat and sailing ship match their generic ids directly.
    coveredGenericModes: ["walk", "horse", "oxcart", "cart", "carriage", "flying"],
    paces: data.paces.map((pace) => ({ id: pace.id, label: pace.label, factor: pace.milesPerDay / data.normalMilesPerDay, summary: pace.summary })),
    defaultPace: data.defaultPace,
    extended: data.extended,
    attribution: data.attribution,
  };
  const problems = travelRulesProblems(rules);
  if (problems.length) throw new Error(`D&D travel rules: ${problems.join("; ")}`);
  return rules;
}

export async function loadDnd5eTravelRules(): Promise<TravelRules> {
  const data = await import("@skald/system-dnd5e/data/dnd5e-2024/travel.json");
  return dnd5eTravelRules(data.default as Dnd5eTravelData);
}
