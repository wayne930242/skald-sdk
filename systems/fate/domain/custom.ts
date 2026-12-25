import type { FateHitKind } from "./engine";
import type {
  FateAllocationOption,
  FateConditionConfig,
  FateConsequenceSlotConfig,
  FateExtremeOption,
  FateInjuryModelOption,
  FatePresetAxis,
  FatePresetLabels,
  FateRatingsOption,
  FateRules,
  FateScaleMode,
  FateScaleOption,
  FateSeverityId,
  FateSkillListOption,
  FateStressOption,
} from "./presets";

/**
 * A table's own definition of a preset axis (ADR 0031, W3). A card that uses one keeps
 * `selection[axis] = "custom"` and the whole resolved definition in `fateV2.preset.custom[axis]`,
 * in the catalog option's own shape, so the engine reads it like any catalog option. The GM fills
 * it in a form whose value (`FateAxisValue`) converts both ways; a stored definition is read back
 * through that form value, so only what the form can express ever counts.
 */
export const FATE_CUSTOM_OPTION = "custom";

/** Skills of a custom list that are not catalog skills start with this; a player's own rows start `custom-`. */
export const FATE_LIST_SKILL_PREFIX = "c-";

/**
 * The skill ids of the book's lists (`catalog.json` `skillLists`, checked equal by a test). A custom
 * list started from a book list keeps them, so a card's ratings and stress links carry over.
 */
export const FATE_BOOK_SKILL_IDS: ReadonlySet<string> = new Set([
  // condensed
  "academics", "athletics", "burglary", "contacts", "crafts", "deceive", "drive", "empathy", "fight", "investigate", "lore", "notice", "physique", "provoke", "rapport", "resources", "shoot", "stealth", "will",
  // short-actions
  "actions-endure", "actions-fight", "actions-know", "actions-move", "actions-notice", "actions-pilot", "actions-sneak", "actions-speak", "actions-tinker",
  // short-approaches
  "approach-careful", "approach-clever", "approach-flashy", "approach-forceful", "approach-quick", "approach-sneaky",
  // short-aptitudes
  "aptitudes-athletics", "aptitudes-combat", "aptitudes-leadership", "aptitudes-scholarship", "aptitudes-subterfuge",
  // short-attributes
  "attributes-strength", "attributes-dexterity", "attributes-toughness", "attributes-intelligence", "attributes-charm",
  // short-relationships
  "relationships-leading", "relationships-partnering", "relationships-supporting", "relationships-solo",
  // short-roles
  "roles-driver", "roles-hitter", "roles-hacker", "roles-gearhead", "roles-grifter", "roles-thief", "roles-mastermind",
  // short-themes
  "themes-air", "themes-fire", "themes-metal", "themes-mind", "themes-stone", "themes-void", "themes-water", "themes-wind", "themes-wood",
  // short-values
  "values-duty", "values-glory", "values-justice", "values-love", "values-power", "values-safety", "values-truth", "values-vengeance",
]);

export const FATE_SEVERITIES = ["mild", "moderate", "severe"] as const satisfies readonly FateSeverityId[];
export type FateSkillLink = FateHitKind | "both";

/** The form value of each axis: the catalog option picked, or `custom` with the form's fields. */
export interface FateAxisValues {
  skills: { option: string; skills?: { id: string; name: string; link?: FateSkillLink }[] };
  allocation: { option: string; method?: "shape" | "pointBuy"; ranks?: { rank: number; count: number }[]; budget?: number; cap?: number };
  stress: { option: string; tracks?: "split" | "unified"; thresholds?: { min: number; boxes: number }[] };
  injuries: {
    option: string;
    model?: "consequences" | "conditions";
    mild?: number;
    moderate?: number;
    severe?: number;
    extraMild?: number;
    conditions?: { id: string; name: string; severity: FateSeverityId; value: number; boxes: number; track?: FateHitKind }[];
  };
  extreme: { option: string; value?: number };
  ratings: { option: string; min?: number; max?: number; weaponOnTie?: boolean; armorZeroBoost?: boolean };
  scale: { option: string; tiers?: { id: string; name: string }[]; beforeRoll?: number; afterSuccess?: number; freeInvokes?: number };
}
export type FateAxisValue<A extends FatePresetAxis = FatePresetAxis> = FateAxisValues[A];

export interface FateCustomOptions {
  skills: FateSkillListOption;
  allocation: FateAllocationOption;
  stress: FateStressOption;
  injuries: FateInjuryModelOption;
  extreme: FateExtremeOption;
  ratings: FateRatingsOption;
  scale: FateScaleOption;
}

/** Limits of a custom definition: enough for any hack, small enough for a setup (32 KB). */
export const FATE_CUSTOM_LIMITS = { skills: 40, ranks: 10, thresholds: 10, conditions: 12, tiers: 10, name: 40, rating: 10, boxes: 20, value: 20 } as const;

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const LIST_SKILL_ID = /^c-[a-z0-9][a-z0-9-]{0,37}$/;
/** A custom list's skill: a book skill, or the GM's own (`c-`). */
const skillId = (id: unknown): id is string => typeof id === "string" && (LIST_SKILL_ID.test(id) || FATE_BOOK_SKILL_IDS.has(id));
const KINDS: readonly FateHitKind[] = ["physical", "mental"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const int = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const name = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "" && value.length <= FATE_CUSTOM_LIMITS.name;
const unique = (ids: readonly string[]) => new Set(ids).size === ids.length;
const only = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).every((key) => keys.includes(key));
const rows = (value: unknown, max: number): Record<string, unknown>[] | null =>
  Array.isArray(value) && value.length > 0 && value.length <= max && value.every(isRecord) ? value : null;

/**
 * The form value of an axis, checked: a catalog pick needs only its id (the catalog is checked
 * where it is loaded); `custom` needs every field its kind uses. Null when it does not read.
 */
export function readFateAxisValue<A extends FatePresetAxis>(axis: A, raw: unknown): FateAxisValue<A> | null {
  if (!isRecord(raw) || typeof raw.option !== "string" || raw.option === "") return null;
  if (raw.option !== FATE_CUSTOM_OPTION) return only(raw, ["option"]) ? ({ option: raw.option } as FateAxisValue<A>) : null;
  const read = CUSTOM_READERS[axis] as (value: Record<string, unknown>) => FateAxisValue<A> | null;
  return read(raw);
}

const CUSTOM_READERS: { [A in FatePresetAxis]: (value: Record<string, unknown>) => FateAxisValues[A] | null } = {
  skills(value) {
    const list = rows(value.skills, FATE_CUSTOM_LIMITS.skills);
    if (!only(value, ["option", "skills"]) || !list) return null;
    const skills: NonNullable<FateAxisValues["skills"]["skills"]> = [];
    for (const row of list) {
      if (!only(row, ["id", "name", "link"]) || !skillId(row.id) || !name(row.name)) return null;
      if (row.link !== undefined && row.link !== "physical" && row.link !== "mental" && row.link !== "both") return null;
      skills.push({ id: row.id, name: row.name.trim(), ...(row.link === undefined ? {} : { link: row.link }) });
    }
    if (!unique(skills.map((skill) => skill.id))) return null;
    // One skill lengthens each track at most.
    for (const kind of KINDS) if (skills.filter((skill) => skill.link === kind || skill.link === "both").length > 1) return null;
    return { option: FATE_CUSTOM_OPTION, skills };
  },
  allocation(value) {
    if (!only(value, ["option", "method", "ranks", "budget", "cap"]) || !int(value.cap, 1, FATE_CUSTOM_LIMITS.rating)) return null;
    if (value.method === "pointBuy") {
      if (value.ranks !== undefined || !int(value.budget, 1, 100)) return null;
      return { option: FATE_CUSTOM_OPTION, method: "pointBuy", budget: value.budget, cap: value.cap };
    }
    const list = rows(value.ranks, FATE_CUSTOM_LIMITS.ranks);
    if (value.method !== "shape" || value.budget !== undefined || !list) return null;
    const ranks: { rank: number; count: number }[] = [];
    for (const row of list) {
      if (!only(row, ["rank", "count"]) || !int(row.rank, 0, value.cap) || !int(row.count, 1, FATE_CUSTOM_LIMITS.skills)) return null;
      ranks.push({ rank: row.rank, count: row.count });
    }
    if (!unique(ranks.map((row) => String(row.rank)))) return null;
    return { option: FATE_CUSTOM_OPTION, method: "shape", ranks: ranks.sort((a, b) => b.rank - a.rank), cap: value.cap };
  },
  stress(value) {
    const list = rows(value.thresholds, FATE_CUSTOM_LIMITS.thresholds);
    if (!only(value, ["option", "tracks", "thresholds"]) || (value.tracks !== "split" && value.tracks !== "unified") || !list) return null;
    const thresholds: { min: number; boxes: number }[] = [];
    for (const row of list) {
      if (!only(row, ["min", "boxes"]) || !int(row.min, 0, FATE_CUSTOM_LIMITS.rating) || !int(row.boxes, 0, FATE_CUSTOM_LIMITS.boxes)) return null;
      thresholds.push({ min: row.min, boxes: row.boxes });
    }
    // The +0 row is the track a card without the linked skill gets.
    if (!unique(thresholds.map((row) => String(row.min))) || !thresholds.some((row) => row.min === 0)) return null;
    return { option: FATE_CUSTOM_OPTION, tracks: value.tracks, thresholds: thresholds.sort((a, b) => a.min - b.min) };
  },
  injuries(value) {
    if (!only(value, ["option", "model", "mild", "moderate", "severe", "extraMild", "conditions"])) return null;
    if (value.model === "consequences") {
      if (value.conditions !== undefined) return null;
      const slots: Partial<Record<FateSeverityId, number>> = {};
      for (const severity of FATE_SEVERITIES) {
        const slot = value[severity];
        if (slot === undefined) continue;
        if (!int(slot, 1, FATE_CUSTOM_LIMITS.value)) return null;
        slots[severity] = slot;
      }
      if (Object.keys(slots).length === 0) return null;
      // The extra mild slot opens at this rating of the linked skill and takes a mild value.
      if (value.extraMild !== undefined && (!int(value.extraMild, 1, FATE_CUSTOM_LIMITS.rating) || slots.mild === undefined)) return null;
      return { option: FATE_CUSTOM_OPTION, model: "consequences", ...slots, ...(value.extraMild === undefined ? {} : { extraMild: value.extraMild }) };
    }
    const list = rows(value.conditions, FATE_CUSTOM_LIMITS.conditions);
    if (value.model !== "conditions" || !list || FATE_SEVERITIES.some((severity) => value[severity] !== undefined) || value.extraMild !== undefined) return null;
    const conditions: NonNullable<FateAxisValues["injuries"]["conditions"]> = [];
    for (const row of list) {
      if (!only(row, ["id", "name", "severity", "value", "boxes", "track"]) || typeof row.id !== "string" || !ID.test(row.id) || !name(row.name)) return null;
      if (!(FATE_SEVERITIES as readonly unknown[]).includes(row.severity) || !int(row.value, 1, FATE_CUSTOM_LIMITS.value) || !int(row.boxes, 1, 5)) return null;
      if (row.track !== undefined && !(KINDS as readonly unknown[]).includes(row.track)) return null;
      conditions.push({
        id: row.id, name: row.name.trim(), severity: row.severity as FateSeverityId, value: row.value, boxes: row.boxes,
        ...(row.track === undefined ? {} : { track: row.track as FateHitKind }),
      });
    }
    if (!unique(conditions.map((condition) => condition.id))) return null;
    return { option: FATE_CUSTOM_OPTION, model: "conditions", conditions };
  },
  extreme(value) {
    return only(value, ["option", "value"]) && int(value.value, 1, FATE_CUSTOM_LIMITS.value)
      ? { option: FATE_CUSTOM_OPTION, value: value.value }
      : null;
  },
  ratings(value) {
    if (!only(value, ["option", "min", "max", "weaponOnTie", "armorZeroBoost"])) return null;
    if (!int(value.min, 0, FATE_CUSTOM_LIMITS.rating) || !int(value.max, 0, FATE_CUSTOM_LIMITS.rating) || value.min > value.max) return null;
    if (typeof value.weaponOnTie !== "boolean" || typeof value.armorZeroBoost !== "boolean") return null;
    return { option: FATE_CUSTOM_OPTION, min: value.min, max: value.max, weaponOnTie: value.weaponOnTie, armorZeroBoost: value.armorZeroBoost };
  },
  scale(value) {
    const list = rows(value.tiers, FATE_CUSTOM_LIMITS.tiers);
    if (!only(value, ["option", "tiers", "beforeRoll", "afterSuccess", "freeInvokes"]) || !list || list.length < 2) return null;
    const tiers: { id: string; name: string }[] = [];
    for (const row of list) {
      if (!only(row, ["id", "name"]) || typeof row.id !== "string" || !ID.test(row.id) || !name(row.name)) return null;
      tiers.push({ id: row.id, name: row.name.trim() });
    }
    if (!unique(tiers.map((tier) => tier.id))) return null;
    const modes = [value.beforeRoll, value.afterSuccess, value.freeInvokes];
    if (!modes.every((perTier) => int(perTier, 0, FATE_CUSTOM_LIMITS.value)) || modes.every((perTier) => perTier === 0)) return null;
    return {
      option: FATE_CUSTOM_OPTION, tiers,
      beforeRoll: value.beforeRoll as number, afterSuccess: value.afterSuccess as number, freeInvokes: value.freeInvokes as number,
    };
  },
};

const STRESS_TRACKS = {
  split: [
    { id: "physical", hitKinds: ["physical"], links: ["physical"] },
    { id: "mental", hitKinds: ["mental"], links: ["mental"] },
  ],
  unified: [{ id: "unified", hitKinds: ["physical", "mental"], links: ["physical", "mental"] }],
} as const satisfies Record<"split" | "unified", FateStressOption["tracks"]>;

/** The consequence slot IDs a card stores text under (`readFateHarm`); a custom model uses no others. */
const EXTRA_MILD: Record<FateHitKind, string> = { physical: "extraMild-physical", mental: "extraMild-mental" };

/** A custom form value as the engine's option (`id: "custom"`, no SRD cite). */
export function fateCustomDefinition<A extends FatePresetAxis>(axis: A, value: FateAxisValue<A>): FateCustomOptions[A] | null {
  const checked = readFateAxisValue(axis, value);
  if (!checked || checked.option !== FATE_CUSTOM_OPTION) return null;
  return (DEFINE[axis] as (value: FateAxisValue<A>) => FateCustomOptions[A])(checked);
}

const DEFINE: { [A in FatePresetAxis]: (value: FateAxisValues[A]) => FateCustomOptions[A] } = {
  skills(value) {
    const skills = value.skills!;
    const trackLinks: Partial<Record<FateHitKind, string>> = {};
    for (const kind of KINDS) {
      const linked = skills.find((skill) => skill.link === kind || skill.link === "both");
      if (linked) trackLinks[kind] = linked.id;
    }
    return {
      id: FATE_CUSTOM_OPTION, group: "standard", skills: skills.map((skill) => skill.id), trackLinks,
      names: Object.fromEntries(skills.map((skill) => [skill.id, skill.name])),
    };
  },
  allocation(value) {
    return value.method === "pointBuy"
      ? { id: FATE_CUSTOM_OPTION, kind: "pointBuy", budget: value.budget!, cap: value.cap! }
      : { id: FATE_CUSTOM_OPTION, kind: "shape", slots: value.ranks!.map(({ rank, count }) => ({ rank, count })), cap: value.cap! };
  },
  stress(value) {
    const thresholds = value.thresholds!.map(({ min, boxes }) => ({ min, boxes }));
    return {
      id: FATE_CUSTOM_OPTION,
      tracks: STRESS_TRACKS[value.tracks!].map((track) => ({ id: track.id, hitKinds: [...track.hitKinds], links: [...track.links] })),
      thresholds,
      defaultBoxes: thresholds[0].boxes,
    };
  },
  injuries(value) {
    if (value.model === "conditions") {
      const conditions: FateConditionConfig[] = value.conditions!.map((condition) => ({
        id: condition.id, severity: condition.severity, value: condition.value, boxes: condition.boxes, row: condition.severity,
        ...(condition.track ? { hitKinds: [condition.track] } : {}),
      }));
      return { id: FATE_CUSTOM_OPTION, kind: "conditions", conditions, names: Object.fromEntries(value.conditions!.map((condition) => [condition.id, condition.name])) };
    }
    const slots: FateConsequenceSlotConfig[] = FATE_SEVERITIES.flatMap((severity) => {
      const slot = value[severity];
      return slot === undefined ? [] : [{ id: severity, severity, value: slot }];
    });
    const extraSlots: FateConsequenceSlotConfig[] = value.extraMild === undefined ? [] : KINDS.map((kind) => ({
      id: EXTRA_MILD[kind], severity: "mild", value: value.mild!, link: kind, min: value.extraMild, hitKinds: [kind],
    }));
    return { id: FATE_CUSTOM_OPTION, kind: "consequences", slots, extraSlots };
  },
  extreme(value) {
    return { id: FATE_CUSTOM_OPTION, enabled: true, value: value.value!, activeWithKinds: ["consequences"], replacesAspect: true, protectedKinds: ["highConcept"] };
  },
  ratings(value) {
    return { id: FATE_CUSTOM_OPTION, enabled: true, min: value.min!, max: value.max!, weaponOnTie: value.weaponOnTie!, armorZeroBoost: value.armorZeroBoost! };
  },
  scale(value) {
    const modes: FateScaleMode[] = [];
    if (value.beforeRoll) modes.push({ id: "beforeRoll", timing: "beforeRoll", perTier: value.beforeRoll, effect: "total" });
    if (value.afterSuccess) modes.push({ id: "afterSuccess", timing: "afterRoll", perTier: value.afterSuccess, effect: "total", requiresOutcome: ["success", "style"] });
    if (value.freeInvokes) {
      modes.push({ id: "freeInvokes", timing: "result", perTier: value.freeInvokes, effect: "freeInvokes", requiresOutcome: ["success", "style"], actions: ["createAdvantage"] });
    }
    return {
      id: FATE_CUSTOM_OPTION, enabled: true, tiers: value.tiers!.map((tier) => tier.id), modes,
      names: Object.fromEntries(value.tiers!.map((tier) => [tier.id, tier.name])),
    };
  },
};

/**
 * A stored definition as its form value, or null when the form could not have made it: the one
 * check `resolveFateRules` runs on `fateV2.preset.custom[axis]`, and the way a card's custom
 * recipe is brought back into a table setup.
 */
export function fateCustomValue<A extends FatePresetAxis>(axis: A, raw: unknown): FateAxisValue<A> | null {
  if (!isRecord(raw) || raw.id !== FATE_CUSTOM_OPTION) return null;
  const value = (VALUE_OF[axis] as (raw: Record<string, unknown>) => unknown)(raw);
  const checked = readFateAxisValue(axis, value);
  if (!checked) return null;
  // Only a definition the form gives back unchanged counts, so a hand-edited one cannot slip in.
  return sameJson(fateCustomDefinition(axis, checked), raw) ? checked : null;
}

/** Read a stored definition: the engine's option, or null when it does not read (see `fateCustomValue`). */
export function readFateCustomOption<A extends FatePresetAxis>(axis: A, raw: unknown): FateCustomOptions[A] | null {
  const value = fateCustomValue(axis, raw);
  return value ? fateCustomDefinition(axis, value) : null;
}

const strings = (value: unknown) => (Array.isArray(value) ? value : []);
const record = (value: unknown) => (isRecord(value) ? value : {});

const VALUE_OF: { [A in FatePresetAxis]: (raw: Record<string, unknown>) => unknown } = {
  skills(raw) {
    const names = record(raw.names);
    const links = record(raw.trackLinks);
    return {
      option: FATE_CUSTOM_OPTION,
      skills: strings(raw.skills).map((id) => {
        const physical = links.physical === id;
        const mental = links.mental === id;
        const link = physical && mental ? "both" : physical ? "physical" : mental ? "mental" : undefined;
        return { id, name: names[id as string], ...(link ? { link } : {}) };
      }),
    };
  },
  allocation(raw) {
    return raw.kind === "pointBuy"
      ? { option: FATE_CUSTOM_OPTION, method: "pointBuy", budget: raw.budget, cap: raw.cap }
      : { option: FATE_CUSTOM_OPTION, method: "shape", ranks: strings(raw.slots), cap: raw.cap };
  },
  stress(raw) {
    const tracks = strings(raw.tracks);
    return { option: FATE_CUSTOM_OPTION, tracks: tracks.length === 1 ? "unified" : "split", thresholds: strings(raw.thresholds) };
  },
  injuries(raw) {
    if (raw.kind === "conditions") {
      const names = record(raw.names);
      return {
        option: FATE_CUSTOM_OPTION, model: "conditions",
        conditions: strings(raw.conditions).map((entry) => {
          const condition = record(entry);
          const track = strings(condition.hitKinds)[0];
          return {
            id: condition.id, name: names[condition.id as string], severity: condition.severity, value: condition.value, boxes: condition.boxes,
            ...(track === undefined ? {} : { track }),
          };
        }),
      };
    }
    const slots = Object.fromEntries(strings(raw.slots).map((entry) => [record(entry).severity, record(entry).value]));
    const extra = record(strings(raw.extraSlots)[0]);
    return { option: FATE_CUSTOM_OPTION, model: "consequences", ...slots, ...(extra.min === undefined ? {} : { extraMild: extra.min }) };
  },
  extreme: (raw) => ({ option: FATE_CUSTOM_OPTION, value: raw.value }),
  ratings: (raw) => ({ option: FATE_CUSTOM_OPTION, min: raw.min, max: raw.max, weaponOnTie: raw.weaponOnTie, armorZeroBoost: raw.armorZeroBoost }),
  scale(raw) {
    const names = record(raw.names);
    const perTier = (id: string) => (strings(raw.modes).map(record).find((mode) => mode.id === id)?.perTier ?? 0);
    return {
      option: FATE_CUSTOM_OPTION,
      tiers: strings(raw.tiers).map((id) => ({ id, name: names[id as string] })),
      beforeRoll: perTier("beforeRoll"), afterSuccess: perTier("afterSuccess"), freeInvokes: perTier("freeInvokes"),
    };
  },
};

/** The same JSON, whatever the key order (a card's data comes back from storage reordered). */
function sameJson(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => sameJson(item, b[index]));
  }
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a).filter((key) => a[key] !== undefined);
    return keys.length === Object.keys(b).filter((key) => b[key] !== undefined).length && keys.every((key) => sameJson(a[key], b[key]));
  }
  return a === b;
}

/** Two options of an axis say the same: the same catalog option, or equal definitions. */
export function sameFateOption(a: { id: string }, b: { id: string }): boolean {
  return a === b || sameJson(a, b);
}

/**
 * The labels with the names a card's custom definitions give (skills of a custom list,
 * conditions, scale tiers): one view of the names for the sheet and print.
 */
export function withFateRuleNames(labels: FatePresetLabels, rules: Pick<FateRules, "skills" | "injuries" | "scale">): FatePresetLabels {
  const skills = rules.skills.names;
  const conditions = rules.injuries.kind === "conditions" ? rules.injuries.names : undefined;
  const tiers = rules.scale.names;
  if (!skills && !conditions && !tiers) return labels;
  return {
    ...labels,
    ...(skills ? { skills: { ...labels.skills, ...skills } } : {}),
    ...(conditions ? { conditions: { ...labels.conditions, ...conditions } } : {}),
    ...(tiers ? { scaleTiers: { ...labels.scaleTiers, ...tiers } } : {}),
  };
}
