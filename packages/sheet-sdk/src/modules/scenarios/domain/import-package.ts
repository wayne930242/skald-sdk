/** Optional v1 GM content. Stable ids and references are shared; only display text varies by locale. */
import { FEATURED_THEMES } from "@skald/types";
import { z } from "zod";
import { checkLicence, isOutgoingLicence, LIBRARY_LOCALES, type LibraryLocale, OUTGOING_LICENCES, type OutgoingLicence, storedDerivedFromSchema } from "@skald/sheet-sdk/modules/library/licensing";
import { rollTableProblems, TABLE_SETUP_SCHEMA, TURN_MODES } from "@skald/sheet-sdk/modules/systems";
import { PRIVATE_EXTENSION_LICENCE, SCENARIO_LIMITS, type ScenarioDocument, type ScenarioIssue, type ScenarioScene } from "./document";
import { IMAGE_EXTENSION, mimeForName } from "./image-info";
import { exceedsDepth, hasProtoKey, idSchema, imageNameSchema, localizedOwn, ownFields } from "./schema-values";
import { parseAdventureSeedsDocument } from "./seeds/document";

const localized = <T extends z.ZodType>(value: T) => z.partialRecord(z.enum(LIBRARY_LOCALES), value);
const text = (max: number) => z.string().max(max).refine((value) => value.trim() !== "" && !value.includes("\0"));

// Display notes only. A field label need not be a sheet path, and a book is never a lookup or an entitlement.
const citation = ownFields(z.strictObject({ book: text(200), locator: text(200).optional(), field: text(120).optional() }));
const item = { key: idSchema, citations: z.array(citation).max(50).optional() };
const castingText = z.strictObject({ label: text(120).optional(), blurb: text(500).optional() });
const casting = localizedOwn(castingText);
// Each side is plain text, never notebook HTML. A locale can have a back even if the others don't.
const handoutFace = text(32_768);
/** The papers a handout can be on: a notebook page of that kind. The database lists the same ones. */
export const HANDOUT_STYLES = ["clipping", "journal", "letter", "note", "typed", "book"] as const;
/** One line: on a paper only the first line after a picture is set as its caption. */
const caption = text(200).refine((value) => !/[\r\n]/.test(value));
export const handoutLayout = z.strictObject({
  imageWidth: z.number().int().min(20).max(100).optional(),
  imageAlign: z.enum(["left", "center", "right"]).optional(),
});
export type HandoutLayout = z.infer<typeof handoutLayout>;
const handout = (image: z.ZodType<string>) => z.strictObject({
  ...handoutLayout.shape,
  // Without a style, the page is a plain one. A picture stands above the front's text, in every language.
  ...item, kind: z.literal("handout"), style: z.enum(HANDOUT_STYLES).optional(), image: image.optional(),
  locales: localizedOwn(z.strictObject({ title: text(120), caption: caption.optional(), body: handoutFace, back: handoutFace.optional() })),
});
const encounter = z.strictObject({
  ...item, kind: z.literal("encounter"), mode: z.enum(TURN_MODES).optional(),
  locales: localizedOwn(z.strictObject({
    title: text(SCENARIO_LIMITS.encounterName),
    publicTitle: text(SCENARIO_LIMITS.encounterName).optional(),
    gmNote: text(SCENARIO_LIMITS.gmNote).optional(),
  })),
  // ADR 0030: a group is one entry with a count, not one entry per member.
  participants: z.array(ownFields(z.strictObject({
    count: z.int().min(1).max(SCENARIO_LIMITS.participantCount), npc: idSchema.optional(), hidden: z.boolean().optional(),
    locales: localizedOwn(z.strictObject({ name: text(SCENARIO_LIMITS.participantName) })),
  }))).min(1).max(SCENARIO_LIMITS.participants),
});
const named = localizedOwn(z.strictObject({ title: text(120) }));
const deck = (image: z.ZodType<string>) => z.strictObject({
  ...item, kind: z.literal("deck"), locales: named,
  cards: z.array(ownFields(z.strictObject({
    id: idSchema, image: image.optional(),
    locales: localizedOwn(z.strictObject({ title: text(SCENARIO_LIMITS.cardTitle), explanation: text(SCENARIO_LIMITS.materialText).optional() })),
  }))).min(1).max(SCENARIO_LIMITS.deckCards),
});
const rollTable = z.strictObject({
  ...item, kind: z.literal("roll-table"), locales: named,
  die: ownFields(z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("d6") }), z.strictObject({ kind: z.literal("d66") }),
    z.strictObject({ kind: z.literal("dN"), sides: z.int().min(1).max(SCENARIO_LIMITS.rollFaces) }),
  ])),
  rows: z.array(ownFields(z.strictObject({
    min: z.int(), max: z.int(), value: localizedOwn(text(SCENARIO_LIMITS.materialText)),
  }))).min(1).max(SCENARIO_LIMITS.rollRows),
});
/** What a table map marks a place with; the same list as its own (gm-materials.test.ts). */
export const SCENARIO_MARKER_ICONS = ["pin", "skull", "coins", "eye", "flag", "home", "users", "star", "unknown", "rumor"] as const;
/** The table's own text rule: no space around it. */
const trimmed = (max: number) => text(max).refine((value) => value === value.trim());
/** A number that SQL and JavaScript print alike, since both hash it. */
const percent = z.number().min(0).max(100).refine((value) => Math.round(value * 1000) / 1000 === value);
export const scenarioMarker = ownFields(z.strictObject({
  key: idSchema,
  /** Percent of the picture's width from the left, and of its height from the top. */
  at: z.tuple([percent, percent]),
  icon: z.enum(SCENARIO_MARKER_ICONS).optional(),
  /** Without it, only GMs see the marker. */
  visibility: z.enum(["gm", "public"]).optional(),
  locales: localizedOwn(z.strictObject({
    label: trimmed(SCENARIO_LIMITS.markerLabel), note: text(SCENARIO_LIMITS.markerNote).optional(),
  })),
}));
export type ScenarioMarker = z.infer<typeof scenarioMarker>;
export const scenarioMarkers = z.array(scenarioMarker).max(SCENARIO_LIMITS.mapMarkers);
const inventorySchema = (image: z.ZodType<string>) => z.array(ownFields(z.discriminatedUnion("kind", [
  z.strictObject({ ...item, kind: z.literal("pc"), sheet: idSchema, casting: casting.optional() }),
  z.strictObject({ ...item, kind: z.literal("npc"), sheet: idSchema }),
  handout(image),
  z.strictObject({ ...item, kind: z.literal("map"), image, locales: localized(z.strictObject({ title: text(80) })),
    markers: scenarioMarkers.optional() }),
  encounter, deck(image), rollTable,
]))).max(SCENARIO_LIMITS.inventory);
const inventory = inventorySchema(imageNameSchema);
export const sourceInventory = inventorySchema(
  z.string().startsWith("images/").transform((path) => path.slice("images/".length)).pipe(imageNameSchema),
);

// Portable parts of skald/table-setup/v1 only. The host validates values against its real providers
// and template before applying them. No site ids, source grants, invitation or membership settings.
const slot = text(256);
const policy = z.enum(["default", "locked"]);
const values = z.record(slot, z.strictObject({ value: z.json(), policy }));
const config = z.unknown().refine((value) => !exceedsDepth(value, SCENARIO_LIMITS.sheetDepth) && !hasProtoKey(value))
  .pipe(z.strictObject({
    schema: z.literal(TABLE_SETUP_SCHEMA),
    system: z.record(slot, z.json()).optional(),
    wizard: z.strictObject({
      variables: values.optional(),
      steps: z.record(slot, z.strictObject({
        choice: slot.optional(), methods: z.array(slot).optional(), policy: policy.optional(),
      })).optional(),
    }).optional(),
    options: z.strictObject({ values }).optional(),
  })).refine((value) => new TextEncoder().encode(JSON.stringify(value)).length <= 32_768, "config too large");
/** Every tab an author may keep closed at a new table. */
const tab = z.enum(["character", "party", "shelf", "clocks", "calendar", "turns", "rules", "scenario", "info", "scene", "map", "relations", "cases"]);
const newTableSchema = z.strictObject({
  hiddenTabs: z.array(tab).max(tab.options.length).refine((tabs) => new Set(tabs).size === tabs.length, "duplicate tab").optional(),
  genre: z.enum(["neutral", ...FEATURED_THEMES.map(({ id }) => id)]).optional(),
  brightness: z.enum(["personal", "light", "dark"]).optional(),
  houseRules: localized(text(8000)).optional(),
  config: config.optional(),
});

const seedPack = z.strictObject({
  document: z.unknown().transform((raw, ctx) => {
    const result = parseAdventureSeedsDocument(raw);
    if (result.ok) return result.document;
    ctx.addIssue({ code: "custom", message: result.issues[0] });
    return z.NEVER;
  }),
  // A compiled marker, never an author-supplied licence in pack.yaml.
  licence: z.union([z.enum(OUTGOING_LICENCES), z.literal("inherit")]),
  derivedFrom: storedDerivedFromSchema.nullable(),
});

export const importFields = {
  inventory: inventory.optional(),
  newTable: newTableSchema.optional(),
  compatibility: z.literal("native-only").optional(),
  seedPack: seedPack.optional(),
};
/**
 * An encounter's localized `title` is for GMs only. Once the encounter starts, players see
 * `publicTitle` or, if omitted in every locale, “Encounter” /「遭遇」. Never fall back to `title`.
 */
export type ScenarioImportItem = z.infer<typeof inventory>[number];
export type ScenarioNewTable = z.infer<typeof newTableSchema>;
export type ScenarioSeedPack = z.infer<typeof seedPack>;
export type ScenarioCasting = z.infer<typeof casting>;
export interface ScenarioCastingPreview {
  label: string;
  blurb?: string;
}

/** Project a validated package at creation time only. Keep the authored brightness for round trips. */
export function scenarioTableSettings(
  document: Pick<ScenarioDocument, "newTable">, target: "new" | "existing",
): ScenarioNewTable | undefined {
  if (target !== "new" || !document.newTable) return undefined;
  const settings = structuredClone(document.newTable);
  const theme = FEATURED_THEMES.find(({ id }) => id === settings.genre);
  if (theme) settings.brightness = theme.mode;
  return settings;
}

/** Only the author's copy in this locale. The caller supplies the copy's stable anonymous code. */
export function previewScenarioCasting(
  casting: ScenarioCasting | undefined, locale: LibraryLocale, anonymousCode: string,
): ScenarioCastingPreview {
  const copy = casting && Object.hasOwn(casting, locale) ? casting[locale] : undefined;
  const field = (key: "label" | "blurb") => copy && Object.hasOwn(copy, key)
    ? castingText.shape[key].safeParse(copy[key]).data : undefined;
  const label = field("label") ?? anonymousCode;
  const blurb = field("blurb");
  return blurb === undefined ? { label } : { label, blurb };
}

/** Resolve against the trusted version, never a grant in the payload. Null means unknown or incompatible. */
export function resolveScenarioSeedLicence(
  pack: ScenarioSeedPack, versionLicence: string | null,
): OutgoingLicence | typeof PRIVATE_EXTENSION_LICENCE | null {
  if (pack.licence === "inherit" && versionLicence === PRIVATE_EXTENSION_LICENCE) return PRIVATE_EXTENSION_LICENCE;
  const licence = pack.licence === "inherit" ? versionLicence : pack.licence;
  if (!isOutgoingLicence(licence) || (pack.derivedFrom && !checkLicence(licence, pack.derivedFrom.licence).ok)) return null;
  return licence;
}

interface ImportIssue extends Required<Pick<ScenarioIssue, "code" | "detail">> {
  /** A null key identifies the pack's own declaration. Stored documents have no file paths. */
  seedSystemKey?: string | null;
  scene?: ScenarioScene;
  missingKey?: string;
}

/** Keep one slot per bad table before filling the remaining slots in source order. */
export function importDiagnostics(limit: number = SCENARIO_LIMITS.inventory) {
  interface LocatedIssue { index: number; issue: ImportIssue }
  const first: LocatedIssue[] = [];
  const others: LocatedIssue[] = [];
  const malformedKeys = new Set<string>();
  const inheritedSeeds = new Set<string>();
  let count = 0;
  function push(issue: ImportIssue, priority = false) {
    // A malformed item already has its own diagnostics. References to it aren't missing from the source.
    if (issue.missingKey && malformedKeys.has(issue.missingKey)) return;
    // A seed that took the pack's system is covered by the pack's own diagnostic.
    if (issue.seedSystemKey && inheritedSeeds.has(issue.seedSystemKey)) return;
    const target = priority ? first : others;
    if (target.length < limit) target.push({ index: count, issue });
    count++;
  }
  return {
    malformedKeys, inheritedSeeds, push,
    rollProblems(where: string, problems: string[]) {
      const shown = problems.slice(0, 10);
      shown.forEach((problem, index) => push({ code: "roll-table-invalid", detail: `${where}: ${problem}` }, index === 0));
      count += problems.length - shown.length;
    },
    list() {
      const kept = [...first, ...others.slice(0, limit - first.length)].sort((a, b) => a.index - b.index).map(item => item.issue);
      if (count > kept.length) kept.push({ code: "issues-omitted", detail: String(count - kept.length) });
      return kept;
    },
  };
}

/** A scene can cite several materials in author order. No scene keys are localized. */
function checkMaterialReferences(document: ScenarioDocument, keys: Set<string>, issues: ReturnType<typeof importDiagnostics>) {
  const scenes = (text: ScenarioDocument["locales"][LibraryLocale]) =>
    (text?.chapters ?? []).flatMap(chapter => chapter.scenes.map(scene => ({ id: `${chapter.id}/${scene.id}`, scene })));
  const others = new Map(document.inventory?.filter(entry => !keys.has(entry.key)).map(entry => [entry.key, entry.kind]));
  const expected = new Map(scenes(document.locales[document.defaultLocale]).filter(({ scene }) => scene.materials)
    .map(({ id, scene }) => [id, scene]));
  for (const [locale, text] of Object.entries(document.locales)) {
    const missing = new Map(expected);
    for (const { id, scene } of scenes(text)) {
      const detail = `${locale}/${id}.materials`;
      missing.delete(id);
      if (scene.materials?.join(",") !== expected.get(id)?.materials?.join(",")) {
        issues.push({ code: "locale-mismatch", detail, scene });
      }
      const seen = new Set<string>();
      for (const key of scene.materials ?? []) {
        if (!keys.has(key)) {
          const kind = others.get(key);
          const why = kind ? ` (a ${kind} can't be listed here)` : "";
          issues.push({ code: "unknown-ref", detail: `${detail}: ${key}${why}`, scene, missingKey: key });
        }
        if (seen.has(key)) issues.push({ code: "duplicate-id", detail: `${detail}: ${key}`, scene });
        seen.add(key);
      }
    }
    for (const [id, scene] of missing) issues.push({ code: "locale-mismatch", detail: `${locale}/${id}.materials`, scene });
  }
}

/** One semantic check for both manifest diagnostics and stored documents written past the compiler. */
export function importIssues(document: ScenarioDocument, versionLicence?: string | null, issues = importDiagnostics()) {
  const locales = Object.keys(document.locales);
  const checkLocales = (where: string, data: object) => {
    if (Object.keys(data).length !== locales.length || locales.some((locale) => !Object.hasOwn(data, locale))) {
      issues.push({ code: "locale-mismatch", detail: `${where}: expected ${locales.join(", ")}` });
    }
  };
  const checkTranslation = (where: string, data: Partial<Record<LibraryLocale, object>>, field: string) => {
    const entries = Object.entries(data);
    if (!entries.some(([, copy]) => Object.hasOwn(copy, field))) return;
    for (const [locale, copy] of entries) {
      if (!Object.hasOwn(copy, field)) issues.push({ code: "locale-mismatch", detail: `${where}.locales.${locale}.${field}` });
    }
  };
  if (document.promotion) checkLocales("promotion.locales", document.promotion.locales);
  if (document.newTable?.houseRules) checkLocales("newTable.houseRules", document.newTable.houseRules);
  if (document.seedPack) {
    const pack = document.seedPack;
    checkLocales("seedPack.locales", pack.document.locales);
    // Payload-only readers and drafts have no version grant to check inherited terms against.
    if ((pack.licence !== "inherit" || versionLicence != null) && !resolveScenarioSeedLicence(pack, versionLicence ?? null)) {
      issues.push({ code: "licence", detail: "seedPack.licence" });
    }
    const checkSystem = (seedSystemKey: string | null, system: string | null) => {
      if (document.system && system && system !== document.system) {
        const where = seedSystemKey === null ? "seedPack" : `seedPack.seeds.${seedSystemKey}`;
        issues.push({ code: "manifest-invalid", seedSystemKey, detail: `${where}.system: ${system}, expected ${document.system}` });
      }
    };
    checkSystem(null, pack.document.system);
    for (const seed of pack.document.seeds) checkSystem(seed.key, seed.system);
  }
  const checkImage = (where: string, image: string) => {
    const detail = `${where}.image: ${image}`;
    const mime = mimeForName(image);
    if (!Object.hasOwn(document.images, image)) issues.push({ code: "unknown-ref", detail });
    else if (!mime || !document.images[image].assetPath.endsWith(`.${IMAGE_EXTENSION[mime]}`)) {
      issues.push({ code: "image-invalid", detail });
    }
  };
  const keys = new Set<string>();
  const sheets = new Set<string>();
  const materials = new Set<string>();
  const npcs = new Set(document.inventory?.filter(entry => entry.kind === "npc").map(entry => entry.key));
  for (const entry of document.inventory ?? []) {
    const where = `inventory.${entry.key}`;
    if (keys.has(entry.key)) issues.push({ code: "duplicate-id", detail: where });
    keys.add(entry.key);
    if ("locales" in entry) checkLocales(`${where}.locales`, entry.locales);
    if (entry.kind === "map") {
      checkImage(where, entry.image);
      const marked = new Set<string>();
      for (const [index, marker] of (entry.markers ?? []).entries()) {
        const path = `${where}.markers.${index}`;
        if (marked.has(marker.key)) issues.push({ code: "duplicate-id", detail: `${path}.key: ${marker.key}` });
        marked.add(marker.key);
        checkLocales(`${path}.locales`, marker.locales);
        checkTranslation(path, marker.locales, "note");
      }
      continue;
    }
    if (entry.kind === "handout") {
      if (entry.image) checkImage(where, entry.image);
      checkTranslation(where, entry.locales, "caption");
      for (const field of ["imageWidth", "imageAlign"] as const) {
        if (!entry.image && entry[field] !== undefined) {
          issues.push({ code: "manifest-invalid", detail: `${where}.${field}: add an image or omit ${field}` });
        }
      }
      if (!entry.image && Object.values(entry.locales).some(copy => copy.caption)) {
        issues.push({ code: "manifest-invalid", detail: `${where}.caption: add an image or omit caption` });
      }
      continue;
    }
    if (entry.kind === "encounter") {
      materials.add(entry.key);
      checkTranslation(where, entry.locales, "publicTitle");
      checkTranslation(where, entry.locales, "gmNote");
      for (const [index, participant] of entry.participants.entries()) {
        const path = `${where}.participants.${index}`;
        checkLocales(`${path}.locales`, participant.locales);
        if (participant.npc && !npcs.has(participant.npc)) {
          issues.push({ code: "unknown-ref", detail: `${path}.npc: ${participant.npc}`, missingKey: participant.npc });
        }
      }
      continue;
    }
    if (entry.kind === "deck") {
      materials.add(entry.key);
      const ids = new Set<string>();
      for (const [index, card] of entry.cards.entries()) {
        const path = `${where}.cards.${index}`;
        if (ids.has(card.id)) issues.push({ code: "duplicate-id", detail: `${path}.id: ${card.id}` });
        ids.add(card.id);
        checkLocales(`${path}.locales`, card.locales);
        checkTranslation(path, card.locales, "explanation");
        if (card.image) checkImage(path, card.image);
      }
      continue;
    }
    if (entry.kind === "roll-table") {
      materials.add(entry.key);
      entry.rows.forEach((row, index) => checkLocales(`${where}.rows.${index}.value`, row.value));
      issues.rollProblems(where, rollTableProblems(entry));
      continue;
    }
    if (entry.kind === "pc" && entry.casting) {
      for (const locale of Object.keys(entry.casting)) {
        if (!Object.hasOwn(document.locales, locale)) issues.push({ code: "locale-mismatch", detail: `${where}.casting.${locale}` });
      }
    }
    const { sheet } = entry;
    const ref = `${where}.sheet: ${sheet}`;
    if (sheets.has(sheet)) issues.push({ code: "duplicate-id", detail: ref });
    sheets.add(sheet);
    if (!Object.hasOwn(document.sheets, sheet)) issues.push({ code: "unknown-ref", detail: ref });
    else if (document.system && document.sheets[sheet].system !== document.system) {
      issues.push({ code: "sheet-system-mismatch", detail: ref });
    } else if (exceedsDepth(document.sheets[sheet], SCENARIO_LIMITS.sheetDepth)) {
      issues.push({ code: "sheet-invalid", detail: `${ref} (nesting)` });
    }
    const role = document.locales[document.defaultLocale]?.npcs[sheet]?.role;
    if (role && (role === "pregen") !== (entry.kind === "pc")) issues.push({ code: "manifest-invalid", detail: `${ref} (${role})` });
    for (const [locale, value] of Object.entries(document.locales)) {
      if (!value || !Object.hasOwn(value.npcs, sheet)) issues.push({ code: "unknown-ref", detail: `${ref} (${locale})` });
      else if (value.npcs[sheet].role !== role) issues.push({ code: "locale-mismatch", detail: `${ref} (${locale} role)` });
    }
  }
  checkMaterialReferences(document, materials, issues);
  return issues.list();
}
