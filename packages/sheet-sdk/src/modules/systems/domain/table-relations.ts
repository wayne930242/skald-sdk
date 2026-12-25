/**
 * The relations profile `skald/relations-profile/v1` (ADR 0025 §關係設定檔): a System's entities, their
 * attributes, its tie types with their scales and writers, memberships, the period and seeds. Plain
 * data, so the database, the client, the SDK and an MCP client read the same rules: kinds and tie types
 * are readable words, ids are flat strings, nothing is encoded.
 *
 * A System declares it in `data/<slug>/relations.json` (`system.json` lists it as `relations`); the JSON
 * Schema is `data/schemas/relations-profile.schema.json`. The database keeps a copy per System
 * (`table_relation_profiles`, written by a migration) and checks it as `validateRelationsProfile` does;
 * both run the vectors in `tests/unit/table-relations/profile-vectors.json`.
 */

export const RELATIONS_PROFILE_FORMAT = "skald/relations-profile/v1";

/** The core's entity kinds. `organization` and `character` are rows the table already has. */
export const RELATION_ENTITY_KINDS = ["faction", "organization", "character", "npc", "person", "group"] as const;
export type RelationEntityKind = (typeof RELATION_ENTITY_KINDS)[number];
/** Kinds that point at a table's own rows (organization sheets, character copies). */
export const RELATION_TABLE_KINDS: readonly RelationEntityKind[] = ["organization", "character"];

/** `catalog`: an id the System's data lists. `custom`: made at the table, id `custom-<8 hex>` (an `npc`: for a note page of the table). */
export const RELATION_ORIGINS = ["catalog", "custom"] as const;
export type RelationOrigin = (typeof RELATION_ORIGINS)[number];

/**
 * Who may write a tie type, besides GM runners (owner, approved gm_assistant), who always may.
 * The database holds the fixed meaning of each word; a profile only picks from them.
 */
export const RELATION_WRITE_TERMS = [
  "gm",
  "edits-from-organization",
  "edits-from-character", // Whoever may edit the holding sheet, whether or not they play it.
  "controls-from-character",
  "controls-either-character",
  "player", // Any approved player, with no requirement on either end.
] as const;
export type RelationWriteTerm = (typeof RELATION_WRITE_TERMS)[number];

export const RELATION_VISIBILITIES = ["public", "gm"] as const;
export type RelationVisibility = (typeof RELATION_VISIBILITIES)[number];

export const RELATIONS_PROFILE_LIMITS = {
  catalogIds: 500,
  attributes: 16,
  enumValues: 32,
  intAttribute: 1000,
  texts: 8,
  textLength: 1000,
  scale: 100,
  ties: 32,
  pairs: 36,
  seeds: 8,
  noteLength: 500,
  customLimit: 1000,
  tieLimit: 5000,
} as const;

/** `labelKey`: a message key of the System's messages (`relations.tab`). */
export interface RelationsLabel { readonly labelKey: string }

export type RelationAttribute =
  | { readonly id: string; readonly type: "int"; readonly min: number; readonly max: number }
  | { readonly id: string; readonly type: "enum"; readonly values: readonly string[] };

/** A text the GM writes on an entity for everyone who sees it, at most `max` characters. */
export interface RelationText { readonly id: string; readonly max: number }

/** Where catalog ids come from: a closed list, or any id of the id grammar (book people). */
export type RelationCatalog =
  | { readonly gameData?: string; readonly ids: readonly string[] }
  | { readonly gameData?: string; readonly open: true };

export interface RelationKindSpec {
  readonly origins?: readonly RelationOrigin[];
  readonly catalog?: RelationCatalog;
  /** Whether a custom entity names a group (a slug such as a category): required or optional. */
  readonly group?: "required" | "optional";
  readonly customLimit?: number;
  readonly attributes?: readonly RelationAttribute[];
  /** Shown to everyone who sees the entity, so to no player while it is hidden; private text is the GM note. */
  readonly texts?: readonly RelationText[];
  readonly hideable?: boolean;
  /** Its ids may hold map turf (Table Maps' holder kind `faction`). At most one kind. */
  readonly claimable?: boolean;
  readonly clocks?: boolean;
  readonly gmNote?: boolean;
  /** The kinds an entity of this kind may belong to (membership). */
  readonly memberOf?: readonly RelationEntityKind[];
}

export interface RelationTieType {
  readonly id: string;
  readonly from: readonly RelationEntityKind[];
  readonly to: readonly RelationEntityKind[];
  readonly directed: boolean;
  /** `pair`: one row per pair of entities, with a value. `items`: many rows per pair, each a note. */
  readonly cardinality: "pair" | "items";
  readonly scale?: { readonly min: number; readonly max: number };
  /** `delete`: a value of 0 removes the row. `keep`: 0 is a value. Pair types only. */
  readonly zero?: "delete" | "keep";
  readonly write: readonly RelationWriteTerm[];
  readonly visibility: readonly RelationVisibility[];
  /** The longest note; without it a tie has no note. Items types require it. */
  readonly note?: number;
  /** The allowed [from kind, to kind] pairs; without it every pair of `from` and `to` is. */
  readonly pairs?: readonly (readonly [RelationEntityKind, RelationEntityKind])[];
  /** The most rows of this type a table holds. */
  readonly limit?: number;
}

export interface RelationSeed {
  readonly tie: string;
  /** The key of an organization sheet's data whose entity id → number map seeds the tie. */
  readonly fromOrganizationData: string;
}

export interface RelationsProfile {
  readonly format: typeof RELATIONS_PROFILE_FORMAT;
  readonly system: string;
  readonly tab: RelationsLabel;
  readonly period?: RelationsLabel;
  readonly kinds: Readonly<Partial<Record<RelationEntityKind, RelationKindSpec>>>;
  readonly ties: readonly RelationTieType[];
  readonly seed?: readonly RelationSeed[];
}

export type RelationsProfileIssueCode =
  | "invalid_type"
  | "unknown_property"
  | "required"
  | "unknown_format"
  | "invalid_value"
  | "duplicate"
  | "unknown_reference";

export interface RelationsProfileIssue {
  readonly path: string;
  readonly code: RelationsProfileIssueCode;
}

export interface RelationsProfileValidation {
  readonly profile: RelationsProfile | null;
  readonly issues: readonly RelationsProfileIssue[];
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CATALOG_ID = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)*$/;
const WORD = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const LABEL_KEY = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)*$/;
const DATA_KEY = /^[A-Za-z][A-Za-z0-9]*$/;

/** An id a System's catalog may list: dotted slugs, at most 80 characters, never the custom form. */
export function isRelationCatalogId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && CATALOG_ID.test(value) && !value.startsWith("custom-");
}

/** A custom entity's id, made by the server. */
export function isRelationCustomId(value: unknown): value is string {
  return typeof value === "string" && /^custom-[0-9a-f]{8}$/.test(value);
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const matches = (value: unknown, pattern: RegExp, max: number): value is string =>
  typeof value === "string" && value.length <= max && pattern.test(value);
const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const isKind = (value: unknown): value is RelationEntityKind =>
  (RELATION_ENTITY_KINDS as readonly unknown[]).includes(value);

class Issues {
  readonly list: RelationsProfileIssue[] = [];
  add = (path: string, code: RelationsProfileIssueCode) => void this.list.push({ path, code });
  keys(value: Json, path: string, allowed: readonly string[], required: readonly string[] = []) {
    for (const key of Object.keys(value)) if (!allowed.includes(key)) this.add(`${path}/${key}`, "unknown_property");
    for (const key of required) if (!(key in value)) this.add(`${path}/${key}`, "required");
  }
}

/** A non-empty array of distinct values, each accepted by `item`; reports the first problem. */
function distinctList(value: unknown, path: string, max: number, item: (entry: unknown) => boolean, out: Issues): unknown[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > max) {
    out.add(path, "invalid_value");
    return null;
  }
  const bad = value.findIndex((entry) => !item(entry));
  if (bad >= 0) {
    out.add(`${path}/${bad}`, "invalid_value");
    return null;
  }
  const keyOf = (entry: unknown) => JSON.stringify(entry);
  if (new Set(value.map(keyOf)).size !== value.length) {
    out.add(path, "duplicate");
    return null;
  }
  return value;
}

const sameSet = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((entry) => b.includes(entry));

function label(value: unknown, path: string, out: Issues) {
  if (!isObject(value)) return out.add(path, "invalid_type");
  out.keys(value, path, ["labelKey"], ["labelKey"]);
  if ("labelKey" in value && !matches(value.labelKey, LABEL_KEY, 100)) out.add(`${path}/labelKey`, "invalid_value");
}

function attribute(value: unknown, path: string, out: Issues) {
  if (!isObject(value)) return out.add(path, "invalid_type");
  if (value.type === "int") {
    out.keys(value, path, ["id", "type", "min", "max"], ["id", "type", "min", "max"]);
    const range = RELATIONS_PROFILE_LIMITS.intAttribute;
    if (!isInt(value.min, -range, range) || !isInt(value.max, -range, range) || value.min > value.max) {
      out.add(`${path}/max`, "invalid_value");
    }
  } else if (value.type === "enum") {
    out.keys(value, path, ["id", "type", "values"], ["id", "type", "values"]);
    distinctList(value.values, `${path}/values`, RELATIONS_PROFILE_LIMITS.enumValues, (entry) => matches(entry, SLUG, 40), out);
  } else {
    out.add(`${path}/type`, "invalid_value");
  }
  if (!matches(value.id, WORD, 40)) out.add(`${path}/id`, "invalid_value");
}

function text(value: unknown, path: string, out: Issues) {
  if (!isObject(value)) return out.add(path, "invalid_type");
  out.keys(value, path, ["id", "max"], ["id", "max"]);
  if ("id" in value && !matches(value.id, WORD, 40)) out.add(`${path}/id`, "invalid_value");
  if ("max" in value && !isInt(value.max, 1, RELATIONS_PROFILE_LIMITS.textLength)) out.add(`${path}/max`, "invalid_value");
}

/** A list of `max` objects at most, each checked by `item` and with an id of its own. */
function namedList(value: unknown, path: string, max: number, item: (entry: unknown, path: string, out: Issues) => void, out: Issues) {
  if (!Array.isArray(value) || value.length === 0 || value.length > max) return out.add(path, "invalid_value");
  value.forEach((entry, index) => item(entry, `${path}/${index}`, out));
  const ids = value.map((entry) => (isObject(entry) ? entry.id : undefined));
  if (new Set(ids).size !== ids.length) out.add(path, "duplicate");
}

const KIND_KEYS = ["origins", "catalog", "group", "customLimit", "attributes", "texts", "hideable", "claimable", "clocks", "gmNote", "memberOf"];
/** An npc is a note page: the page holds its name, picture and text, and nobody claims turf for one. */
const NPC_KEYS = KIND_KEYS.filter((key) => !["group", "texts", "claimable", "gmNote"].includes(key));

function kindSpec(kind: RelationEntityKind, value: unknown, defined: readonly string[], out: Issues) {
  const path = `/kinds/${kind}`;
  if (!isObject(value)) return out.add(path, "invalid_type");
  if (RELATION_TABLE_KINDS.includes(kind)) {
    out.keys(value, path, []);
    return;
  }
  out.keys(value, path, kind === "npc" ? NPC_KEYS : KIND_KEYS, ["origins"]);
  const origins = "origins" in value
    ? distinctList(value.origins, `${path}/origins`, 2, (entry) => (RELATION_ORIGINS as readonly unknown[]).includes(entry), out)
    : null;
  if (origins) {
    const fixed = kind === "npc" ? ["custom"] : kind === "person" || kind === "group" ? ["catalog"] : null;
    if (fixed && !sameSet(origins, fixed)) out.add(`${path}/origins`, "invalid_value");
  }
  const catalog = origins?.includes("catalog") ?? false;
  const custom = origins?.includes("custom") ?? false;
  if (catalog !== "catalog" in value) out.add(`${path}/catalog`, catalog ? "required" : "unknown_property");
  if (catalog && "catalog" in value) {
    const spec = value.catalog;
    if (!isObject(spec)) {
      out.add(`${path}/catalog`, "invalid_type");
    } else {
      out.keys(spec, `${path}/catalog`, ["gameData", "ids", "open"]);
      if ("gameData" in spec && !matches(spec.gameData, DATA_KEY, 40)) out.add(`${path}/catalog/gameData`, "invalid_value");
      if ("ids" in spec === "open" in spec) out.add(`${path}/catalog`, "invalid_value");
      if ("ids" in spec) distinctList(spec.ids, `${path}/catalog/ids`, RELATIONS_PROFILE_LIMITS.catalogIds, isRelationCatalogId, out);
      if ("open" in spec && spec.open !== true) out.add(`${path}/catalog/open`, "invalid_value");
    }
  }
  if ("group" in value && (!custom || (value.group !== "required" && value.group !== "optional"))) {
    out.add(`${path}/group`, "invalid_value");
  }
  if ("customLimit" in value && (!custom || !isInt(value.customLimit, 1, RELATIONS_PROFILE_LIMITS.customLimit))) {
    out.add(`${path}/customLimit`, "invalid_value");
  }
  if ("attributes" in value) namedList(value.attributes, `${path}/attributes`, RELATIONS_PROFILE_LIMITS.attributes, attribute, out);
  if ("texts" in value) namedList(value.texts, `${path}/texts`, RELATIONS_PROFILE_LIMITS.texts, text, out);
  for (const flag of ["hideable", "claimable", "clocks", "gmNote"]) {
    if (flag in value && typeof value[flag] !== "boolean") out.add(`${path}/${flag}`, "invalid_type");
  }
  if ("memberOf" in value) {
    distinctList(value.memberOf, `${path}/memberOf`, RELATION_ENTITY_KINDS.length,
      (entry) => isKind(entry) && entry !== kind && !RELATION_TABLE_KINDS.includes(entry) && defined.includes(entry), out);
  }
}

const TIE_KEYS = ["id", "from", "to", "directed", "cardinality", "scale", "zero", "write", "visibility", "note", "pairs", "limit"];

function tieType(value: unknown, path: string, defined: readonly string[], out: Issues) {
  if (!isObject(value)) return out.add(path, "invalid_type");
  out.keys(value, path, TIE_KEYS, ["id", "from", "to", "directed", "cardinality", "write", "visibility"]);
  if (!matches(value.id, WORD, 40)) out.add(`${path}/id`, "invalid_value");
  const ends = (key: "from" | "to") => key in value
    ? distinctList(value[key], `${path}/${key}`, RELATION_ENTITY_KINDS.length, (entry) => isKind(entry) && defined.includes(entry), out)
    : null;
  const from = ends("from");
  const to = ends("to");
  if ("directed" in value && typeof value.directed !== "boolean") out.add(`${path}/directed`, "invalid_type");
  if (value.directed === false && from && to && !sameSet(from, to)) out.add(`${path}/to`, "invalid_value");
  const limit = RELATIONS_PROFILE_LIMITS;
  if (value.cardinality === "pair") {
    const scale = value.scale;
    if (!isObject(scale)) {
      out.add(`${path}/scale`, "required");
    } else {
      out.keys(scale, `${path}/scale`, ["min", "max"], ["min", "max"]);
      if (!isInt(scale.min, -limit.scale, limit.scale) || !isInt(scale.max, -limit.scale, limit.scale) || scale.min >= scale.max) {
        out.add(`${path}/scale`, "invalid_value");
      } else if (value.zero === "delete" && (scale.min > 0 || scale.max < 0)) {
        out.add(`${path}/zero`, "invalid_value");
      }
    }
    if (value.zero !== "delete" && value.zero !== "keep") out.add(`${path}/zero`, "invalid_value");
  } else if (value.cardinality === "items") {
    if ("scale" in value) out.add(`${path}/scale`, "unknown_property");
    if ("zero" in value) out.add(`${path}/zero`, "unknown_property");
    if (!("note" in value)) out.add(`${path}/note`, "required");
  } else {
    out.add(`${path}/cardinality`, "invalid_value");
  }
  if ("note" in value && !isInt(value.note, 1, limit.noteLength)) out.add(`${path}/note`, "invalid_value");
  const write = "write" in value
    ? distinctList(value.write, `${path}/write`, RELATION_WRITE_TERMS.length,
      (entry) => (RELATION_WRITE_TERMS as readonly unknown[]).includes(entry), out)
    : null;
  if (write) {
    // Each term must be able to apply: it names the end it reads.
    const fromHas = (kind: RelationEntityKind) => from?.includes(kind) ?? false;
    const toHas = (kind: RelationEntityKind) => to?.includes(kind) ?? false;
    if (!write.includes("gm")
      || (write.includes("edits-from-organization") && !fromHas("organization"))
      || (write.includes("edits-from-character") && !fromHas("character"))
      || (write.includes("controls-from-character") && !fromHas("character"))
      || (write.includes("controls-either-character") && !fromHas("character") && !toHas("character"))) {
      out.add(`${path}/write`, "invalid_value");
    }
  }
  if ("visibility" in value) {
    distinctList(value.visibility, `${path}/visibility`, 2, (entry) => (RELATION_VISIBILITIES as readonly unknown[]).includes(entry), out);
  }
  if ("pairs" in value) {
    distinctList(value.pairs, `${path}/pairs`, limit.pairs, (entry) =>
      Array.isArray(entry) && entry.length === 2 && (from?.includes(entry[0]) ?? false) && (to?.includes(entry[1]) ?? false), out);
  }
  if ("limit" in value && !isInt(value.limit, 1, limit.tieLimit)) out.add(`${path}/limit`, "invalid_value");
}

/**
 * Check a relations profile. Never throws: every problem is an issue, and the profile is returned
 * only when there are none. The database's `table_relations__profile_problem` accepts exactly the
 * documents this accepts.
 */
export function validateRelationsProfile(raw: unknown): RelationsProfileValidation {
  const out = new Issues();
  if (!isObject(raw)) {
    out.add("", "invalid_type");
    return { profile: null, issues: out.list };
  }
  out.keys(raw, "", ["format", "system", "tab", "period", "kinds", "ties", "seed"], ["format", "system", "tab", "kinds", "ties"]);
  if ("format" in raw && raw.format !== RELATIONS_PROFILE_FORMAT) out.add("/format", "unknown_format");
  if ("system" in raw && !matches(raw.system, SLUG, 60)) out.add("/system", "invalid_value");
  if ("tab" in raw) label(raw.tab, "/tab", out);
  if ("period" in raw) label(raw.period, "/period", out);
  const kinds = raw.kinds;
  const defined = isObject(kinds) ? Object.keys(kinds) : [];
  if ("kinds" in raw) {
    if (!isObject(kinds) || defined.length === 0) {
      out.add("/kinds", "invalid_value");
    } else {
      for (const kind of defined) {
        if (isKind(kind)) kindSpec(kind, kinds[kind], defined, out);
        else out.add(`/kinds/${kind}`, "unknown_property");
      }
      const claimable = defined.filter((kind) => isObject(kinds[kind]) && kinds[kind].claimable === true);
      if (claimable.length > 1) out.add("/kinds", "invalid_value");
    }
  }
  const ties = raw.ties;
  if ("ties" in raw) {
    if (!Array.isArray(ties) || ties.length === 0 || ties.length > RELATIONS_PROFILE_LIMITS.ties) {
      out.add("/ties", "invalid_value");
    } else {
      ties.forEach((tie, index) => tieType(tie, `/ties/${index}`, defined, out));
      const ids = ties.map((tie) => (isObject(tie) ? tie.id : undefined));
      if (new Set(ids).size !== ids.length) out.add("/ties", "duplicate");
    }
  }
  if ("seed" in raw) {
    const seeds = raw.seed;
    if (!Array.isArray(seeds) || seeds.length === 0 || seeds.length > RELATIONS_PROFILE_LIMITS.seeds) {
      out.add("/seed", "invalid_value");
    } else {
      seeds.forEach((seed, index) => {
        const path = `/seed/${index}`;
        if (!isObject(seed)) return out.add(path, "invalid_type");
        out.keys(seed, path, ["tie", "fromOrganizationData"], ["tie", "fromOrganizationData"]);
        if ("fromOrganizationData" in seed && !matches(seed.fromOrganizationData, DATA_KEY, 40)) {
          out.add(`${path}/fromOrganizationData`, "invalid_value");
        }
        const tie = Array.isArray(ties) ? ties.find((entry) => isObject(entry) && entry.id === seed.tie) : undefined;
        if (!isObject(tie)) {
          out.add(`${path}/tie`, "unknown_reference");
        } else if (tie.cardinality !== "pair" || !Array.isArray(tie.from) || !sameSet(tie.from, ["organization"])
          || !Array.isArray(tie.to) || tie.to.length !== 1) {
          out.add(`${path}/tie`, "invalid_value");
        }
      });
    }
  }
  if (out.list.length > 0) return { profile: null, issues: out.list };
  return { profile: raw as unknown as RelationsProfile, issues: [] };
}
