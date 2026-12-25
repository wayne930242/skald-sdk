/**
 * The turn-order profile `skald/turn-order-profile/v1` (ADR 0030 §系統設定檔): what a System tells the
 * core Table Turns context about its order of turns. Plain data, so the client, the SDK and an MCP
 * client read the same rules: the default ordering method, the words its tab and round take, where an
 * initiative score comes from, how ties break, what surprise does and whether identical creatures act
 * as one group.
 *
 * A System declares it in `data/<slug>/turn-order.json` (`system.json` lists it as `turnOrder`); the
 * JSON Schema is `data/schemas/turn-order-profile.schema.json`. Unlike the relations profile it never
 * reaches the database: the rules the server keeps (who ends a turn, hand-off only to someone who has
 * not acted, the hidden projection) are the same for every System, and a GM may overwrite any score.
 */

export const TURN_ORDER_PROFILE_FORMAT = "skald/turn-order-profile/v1";

/**
 * The ordering methods (ADR 0030 §排序方式):
 * - `initiative`: by score, highest first (D&D, CoC, Eclipse Phase);
 * - `popcorn`: whoever acted picks the next one who has not (Fate's 選取行動排序);
 * - `free`: the GM arranges the order;
 * - `cards`: each participant draws 1–3 cards from a deck numbered 1–10 and acts at each card,
 *   lowest first.
 */
export const TURN_MODES = ["initiative", "popcorn", "free", "cards"] as const;
export type TurnMode = (typeof TURN_MODES)[number];

/** The words a turn-order tab may be called; the core's messages translate each. */
export const TURN_TAB_LABELS = ["turnOrder", "initiative", "turnSequence"] as const;
export type TurnTabLabel = (typeof TURN_TAB_LABELS)[number];
/** The words a round may be called: 輪, 戰鬥輪, 輪局 (Fate's exchange), 行動回合 (EP's action turn). */
export const TURN_ROUND_LABELS = ["round", "combatRound", "exchange", "actionTurn"] as const;
export type TurnRoundLabel = (typeof TURN_ROUND_LABELS)[number];

/** `roll`: the sheet's initiative roll. `stat`: a sheet value read as the score (CoC's DEX). */
export const TURN_INITIATIVE_SOURCES = ["roll", "stat"] as const;
export type TurnInitiativeSource = (typeof TURN_INITIATIVE_SOURCES)[number];

export const TURN_ORDER_LIMITS = {
  modifiers: 8,
  modifierAdd: 100,
  surpriseAdd: 20,
} as const;

/**
 * A conditional bonus to the score, switched per participant (CoC: a readied firearm acts at DEX + 50).
 * An entry keeps the active ones as `{ [id]: add }`, so the server sorts without reading the profile.
 */
export interface TurnModifier {
  readonly id: string;
  readonly add: number;
}

export interface TurnInitiative {
  readonly source: TurnInitiativeSource;
  /** The sheet field the score comes from, when the System's schema has one. */
  readonly field?: string;
  readonly modifiers?: readonly TurnModifier[];
}

/** `manual`: tied participants stay tied until someone drags them. `{ higher }`: the higher value of that word acts first. */
export type TurnTies = "manual" | { readonly higher: string };

/**
 * What surprise does, as the book says it. The server only stores who is surprised; these tell the
 * client how to roll for them (ADR 0030 §系統設定檔). There is no rule for a card draw.
 */
export interface TurnSurprise {
  /** The surprised roll initiative with disadvantage (D&D 2024). */
  readonly roll?: "disadvantage";
  /** Added to a surprised participant's initiative (Eclipse Phase: −3). */
  readonly add?: number;
  /** The side that surprises acts once before the first round (CoC, Eclipse Phase). */
  readonly freeTurn?: true;
}

export interface TurnOrderProfile {
  readonly format: typeof TURN_ORDER_PROFILE_FORMAT;
  readonly system: string;
  readonly defaultMode: TurnMode;
  readonly labels: { readonly tab: TurnTabLabel; readonly round: TurnRoundLabel };
  /** Required when the default method is `initiative`; allowed with any method (a GM may switch). */
  readonly initiative?: TurnInitiative;
  readonly ties?: TurnTies;
  readonly surprise?: TurnSurprise;
  /** Identical creatures may share one score or card and act as one entry with a count. */
  readonly groups?: boolean;
}

export type TurnOrderProfileIssueCode = "invalid_type" | "unknown_property" | "required" | "unknown_format" | "invalid_value" | "duplicate";

export interface TurnOrderProfileIssue {
  readonly path: string;
  readonly code: TurnOrderProfileIssueCode;
}

export interface TurnOrderProfileValidation {
  readonly profile: TurnOrderProfile | null;
  readonly issues: readonly TurnOrderProfileIssue[];
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** A camelCase word: a modifier id (a key of an entry's modifiers), a tie-break value's name. */
const WORD = /^[a-z][A-Za-z0-9]*$/;
/** A sheet field id. */
const FIELD = /^[A-Za-z][A-Za-z0-9_]*$/;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const matches = (value: unknown, pattern: RegExp, max: number): value is string =>
  typeof value === "string" && value.length <= max && pattern.test(value);
const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value);

class Issues {
  readonly list: TurnOrderProfileIssue[] = [];
  add = (path: string, code: TurnOrderProfileIssueCode) => void this.list.push({ path, code });
  keys(value: Json, path: string, allowed: readonly string[], required: readonly string[] = []) {
    for (const key of Object.keys(value)) if (!allowed.includes(key)) this.add(`${path}/${key}`, "unknown_property");
    for (const key of required) if (!(key in value)) this.add(`${path}/${key}`, "required");
  }
}

function labels(value: unknown, out: Issues) {
  if (!isObject(value)) return out.add("/labels", "invalid_type");
  out.keys(value, "/labels", ["tab", "round"], ["tab", "round"]);
  if ("tab" in value && !oneOf(TURN_TAB_LABELS, value.tab)) out.add("/labels/tab", "invalid_value");
  if ("round" in value && !oneOf(TURN_ROUND_LABELS, value.round)) out.add("/labels/round", "invalid_value");
}

function initiative(value: unknown, out: Issues) {
  const path = "/initiative";
  if (!isObject(value)) return out.add(path, "invalid_type");
  out.keys(value, path, ["source", "field", "modifiers"], ["source"]);
  if ("source" in value && !oneOf(TURN_INITIATIVE_SOURCES, value.source)) out.add(`${path}/source`, "invalid_value");
  if ("field" in value && !matches(value.field, FIELD, 60)) out.add(`${path}/field`, "invalid_value");
  if (!("modifiers" in value)) return;
  const list = value.modifiers;
  if (!Array.isArray(list) || list.length === 0 || list.length > TURN_ORDER_LIMITS.modifiers) {
    return out.add(`${path}/modifiers`, "invalid_value");
  }
  list.forEach((entry, index) => {
    const at = `${path}/modifiers/${index}`;
    if (!isObject(entry)) return out.add(at, "invalid_type");
    out.keys(entry, at, ["id", "add"], ["id", "add"]);
    if ("id" in entry && !matches(entry.id, WORD, 40)) out.add(`${at}/id`, "invalid_value");
    const limit = TURN_ORDER_LIMITS.modifierAdd;
    if ("add" in entry && (!isInt(entry.add, -limit, limit) || entry.add === 0)) out.add(`${at}/add`, "invalid_value");
  });
  const ids = list.map((entry) => (isObject(entry) ? entry.id : undefined));
  if (new Set(ids).size !== ids.length) out.add(`${path}/modifiers`, "duplicate");
}

function ties(value: unknown, out: Issues) {
  if (value === "manual") return;
  if (!isObject(value)) return out.add("/ties", "invalid_value");
  out.keys(value, "/ties", ["higher"], ["higher"]);
  if ("higher" in value && !matches(value.higher, WORD, 40)) out.add("/ties/higher", "invalid_value");
}

function surprise(value: unknown, out: Issues) {
  const path = "/surprise";
  if (!isObject(value)) return out.add(path, "invalid_type");
  out.keys(value, path, ["roll", "add", "freeTurn"]);
  if (Object.keys(value).length === 0) out.add(path, "invalid_value");
  if ("roll" in value && value.roll !== "disadvantage") out.add(`${path}/roll`, "invalid_value");
  const limit = TURN_ORDER_LIMITS.surpriseAdd;
  if ("add" in value && (!isInt(value.add, -limit, limit) || value.add === 0)) out.add(`${path}/add`, "invalid_value");
  if ("freeTurn" in value && value.freeTurn !== true) out.add(`${path}/freeTurn`, "invalid_value");
}

/** Check a turn-order profile; returns it typed when there is no issue. */
export function validateTurnOrderProfile(value: unknown): TurnOrderProfileValidation {
  const out = new Issues();
  if (!isObject(value)) {
    out.add("", "invalid_type");
    return { profile: null, issues: out.list };
  }
  out.keys(value, "", ["format", "system", "defaultMode", "labels", "initiative", "ties", "surprise", "groups"],
    ["format", "system", "defaultMode", "labels"]);
  if ("format" in value && value.format !== TURN_ORDER_PROFILE_FORMAT) out.add("/format", "unknown_format");
  if ("system" in value && !matches(value.system, SLUG, 60)) out.add("/system", "invalid_value");
  if ("defaultMode" in value && !oneOf(TURN_MODES, value.defaultMode)) out.add("/defaultMode", "invalid_value");
  if ("labels" in value) labels(value.labels, out);
  if ("initiative" in value) initiative(value.initiative, out);
  else if (value.defaultMode === "initiative") out.add("/initiative", "required");
  if ("ties" in value) ties(value.ties, out);
  if ("surprise" in value) surprise(value.surprise, out);
  if ("groups" in value && typeof value.groups !== "boolean") out.add("/groups", "invalid_type");
  // Ties order scores: they mean nothing to a System whose turns are not scored.
  if ("ties" in value && !("initiative" in value)) out.add("/ties", "invalid_value");
  return { profile: out.list.length === 0 ? (value as unknown as TurnOrderProfile) : null, issues: out.list };
}

/** The bonus a profile's modifier adds, or null for an id it does not declare. */
export function turnModifierAdd(profile: TurnOrderProfile, id: string): number | null {
  return profile.initiative?.modifiers?.find((modifier) => modifier.id === id)?.add ?? null;
}

/** The ordering methods a table may pick: its System's default first, then the rest. */
export function turnModesFor(profile: TurnOrderProfile | null): readonly TurnMode[] {
  if (!profile) return ["free", "popcorn"];
  const scored: readonly TurnMode[] = profile.initiative ? ["initiative"] : [];
  const methods: TurnMode[] = [profile.defaultMode, ...scored, "free", "popcorn"];
  if (profile.defaultMode === "cards") methods.push("cards");
  return [...new Set(methods)];
}

/**
 * A character's sheet as the core hands it to its System's initiative reader: the saved data and the
 * values of its computed fields after formulas (D&D's 先攻 is one). `system` is the sheet schema's
 * System, so a reader can refuse a sheet of another System at its table.
 */
export interface InitiativeSheet {
  readonly system: string | null;
  readonly data: Readonly<Record<string, unknown>>;
  readonly derived: Readonly<Record<string, unknown>>;
}

/** Dice of an initiative roll: `count` dice of `sides` sides, summed (D&D's 1d20, Eclipse Phase's 1d6). */
export interface InitiativeDice {
  readonly count: number;
  readonly sides: number;
}

/**
 * A character's initiative as its System reads it off the sheet (ADR 0030, spec §9 S4):
 * - `roll`: dice plus a bonus, rolled to the table's chat (D&D 2024, Eclipse Phase);
 * - `value`: a number used as the score itself, no roll (CoC's DEX).
 * Either may carry the value ties break on (`ties.higher`, Eclipse Phase's REF).
 */
export type CharacterInitiative =
  | { readonly kind: "roll"; readonly dice: InitiativeDice; readonly bonus: number; readonly tiebreak?: number }
  | { readonly kind: "value"; readonly score: number; readonly tiebreak?: number };

/**
 * A System's initiative reader: the plugin knows which fields hold it, so the core never guesses.
 * Null when the sheet has none it can read (another System's sheet, a blank one): the player types it.
 * A promise when the number is not on the sheet but in the System's own data (a D&D creature card).
 */
export type CharacterInitiativeReader = (sheet: InitiativeSheet) => CharacterInitiative | null | Promise<CharacterInitiative | null>;

const signed = (value: number) => (value === 0 ? "" : value > 0 ? `+${value}` : `${value}`);

/**
 * The dice notation of an initiative roll, with what surprise does as the profile says it: the
 * surprised roll with disadvantage (twice, the lower kept: `2d20kl1`) and add the profile's bonus
 * (Eclipse Phase −3). Disadvantage applies to a single die only, as the books state it.
 */
export function initiativeNotation(
  initiative: Extract<CharacterInitiative, { kind: "roll" }>,
  surprise: TurnSurprise | undefined,
  surprised: boolean,
): string {
  const { count, sides } = initiative.dice;
  const disadvantage = surprised && surprise?.roll === "disadvantage" && count === 1;
  const bonus = initiative.bonus + (surprised ? surprise?.add ?? 0 : 0);
  return `${disadvantage ? `2d${sides}kl1` : `${count}d${sides}`}${signed(bonus)}`;
}

/** The score a `value` initiative gives, with a surprised participant's bonus (`surprise.add`). */
export function initiativeValue(
  initiative: Extract<CharacterInitiative, { kind: "value" }>,
  surprise: TurnSurprise | undefined,
  surprised: boolean,
): number {
  return initiative.score + (surprised ? surprise?.add ?? 0 : 0);
}

/** A System's turn-order profile as its plugin registers it (`plugins/<family>/turn-order/entry.ts`), loaded on first use. */
export interface TurnOrderRegistration {
  readonly systemSlug: string;
  readonly loadProfile: () => Promise<TurnOrderProfile>;
  /** Its initiative reader, when the profile scores turns from the sheet (`initiative`); loaded on first use. */
  readonly loadCharacterInitiative?: () => Promise<CharacterInitiativeReader>;
}
