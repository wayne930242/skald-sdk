/**
 * A System's travel rules for the map's 旅行時間 panel (ADR 0029 §旅行時間): data only, the
 * calculation is core's (`modules/table-maps/domain/travel.ts`). A System without rules uses the
 * generic baseline. Rule text is a short summary of licensed text, with its attribution.
 */

/** Text in both of Skald's locales. */
export type TravelText = Readonly<{ en: string; "zh-TW": string }>;

/** How the mode picker groups the modes: on foot and animals, vehicles, water, air. */
export const TRAVEL_MODE_GROUPS = ["land", "vehicle", "water", "air"] as const;
export type TravelModeGroup = typeof TRAVEL_MODE_GROUPS[number];

export interface TravelMode {
  readonly id: string;
  readonly label: TravelText;
  readonly group: TravelModeGroup;
  /** Sustained travel speed, not top speed. With `speedInput`: per unit of the entered value. */
  readonly kmPerHour: number;
  /** Hours of travel in a day, the panel's default. */
  readonly hoursPerDay: number;
  /** The travellers stop for the night; false for a crewed ship that sails around the clock. */
  readonly overnight: boolean;
  /** The System's pace (fast, normal, slow) applies. */
  readonly usesPace: boolean;
  /** For these paces, scale the daily distance then round down to whole increments (in km). */
  readonly dailyPace?: { readonly factors: Readonly<Record<string, number>>; readonly incrementKm: number };
  readonly note?: TravelText;
  /**
   * The user enters a value the speed is a multiple of, such as D&D's Speed for special movement
   * (miles per hour = Speed ÷ 10, so `kmPerHour` is 0.1 mile).
   */
  readonly speedInput?: { readonly label: TravelText; readonly max: number };
}

export interface TravelPace {
  readonly id: string;
  readonly label: TravelText;
  /** The pace's distance per travel day against the mode's. */
  readonly factor: number;
  readonly summary?: TravelText;
}

export interface TravelRules {
  readonly modes: readonly TravelMode[];
  /** Baseline alternatives already represented by a differently named System mode. */
  readonly coveredGenericModes?: readonly string[];
  readonly paces?: readonly TravelPace[];
  readonly defaultPace?: string;
  /** Travel beyond the day's hours (a forced march): at most `maxExtraHours`, and its risk. */
  readonly extended?: { readonly maxExtraHours: number; readonly summary: TravelText };
  readonly attribution?: { readonly text: TravelText; readonly licence: string; readonly url: string };
}

const text = (x: TravelText | undefined) => !!x && typeof x.en === "string" && !!x.en.trim() && typeof x["zh-TW"] === "string" && !!x["zh-TW"].trim();
const positive = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** What is wrong with a System's rules; empty when the panel can use them. */
export function travelRulesProblems(rules: TravelRules): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  if (!rules.modes.length) problems.push("no modes");
  for (const mode of rules.modes) {
    if (ids.has(mode.id)) problems.push(`mode ${mode.id}: duplicate id`);
    ids.add(mode.id);
    if (!text(mode.label)) problems.push(`mode ${mode.id}: label`);
    if (!TRAVEL_MODE_GROUPS.includes(mode.group)) problems.push(`mode ${mode.id}: group`);
    if (!positive(mode.kmPerHour)) problems.push(`mode ${mode.id}: kmPerHour`);
    if (!positive(mode.hoursPerDay) || mode.hoursPerDay > 24) problems.push(`mode ${mode.id}: hoursPerDay`);
    if (mode.note && !text(mode.note)) problems.push(`mode ${mode.id}: note`);
    if (mode.speedInput && (!text(mode.speedInput.label) || !positive(mode.speedInput.max))) problems.push(`mode ${mode.id}: speedInput`);
    if (mode.dailyPace && (!mode.usesPace || !positive(mode.dailyPace.incrementKm) ||
      Object.entries(mode.dailyPace.factors).some(([id, factor]) => !positive(factor) || !rules.paces?.some(p => p.id === id)))) problems.push(`mode ${mode.id}: dailyPace`);
    if (mode.usesPace && !rules.paces?.length) problems.push(`mode ${mode.id}: uses a pace the rules lack`);
  }
  const paces = new Set<string>();
  for (const pace of rules.paces ?? []) {
    if (paces.has(pace.id)) problems.push(`pace ${pace.id}: duplicate id`);
    paces.add(pace.id);
    if (!text(pace.label) || !positive(pace.factor) || (pace.summary && !text(pace.summary))) problems.push(`pace ${pace.id}`);
  }
  if (rules.defaultPace !== undefined && !paces.has(rules.defaultPace)) problems.push("defaultPace");
  if (rules.extended && (!Number.isInteger(rules.extended.maxExtraHours) || rules.extended.maxExtraHours < 1 || rules.extended.maxExtraHours > 16
    || !text(rules.extended.summary))) problems.push("extended");
  if (rules.attribution && (!text(rules.attribution.text) || !rules.attribution.licence || !/^https:\/\//.test(rules.attribution.url))) problems.push("attribution");
  return problems;
}
