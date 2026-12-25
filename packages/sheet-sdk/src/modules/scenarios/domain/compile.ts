/**
 * The scenario compiler (plan §3): a source package as a virtual file map in, a strict
 * `skald/scenario/v1` document out, with every problem reported as an issue at its path and line.
 * Pure apart from hashing through Web Crypto; the build check, the seed, the upload route and the
 * tests all call it.
 */
import { z } from "zod";
import { checkLicence, type DerivedFrom, type LibraryLocale, type OutgoingLicence } from "@skald/sheet-sdk/modules/library/licensing";
import { sheetPatchSchema as sheetSchema } from "@skald/sheet-sdk/modules/systems";
import { exceedsDepth, hasProtoKey, idSchema, IMAGE_NAME_PATTERN, parseScenarioDocument } from "./blocks-schema";
import {
  NPC_ROLES,
  PRIVATE_EXTENSION_LICENCE,
  SCENARIO_LIMITS,
  SCENARIO_SCHEMA,
  scenarioReaderImageNames,
  type ImageMime,
  type JsonObject,
  type ScenarioDocument,
  type ScenarioImage,
  type ScenarioIssue,
  type ScenarioLocaleText,
  type ScenarioScene,
  type ScenarioSheet,
} from "./document";
import { checkSceneBoardFile, type ScenarioSceneBoardCheck } from "./scene-boards";
import { IMAGE_EXTENSION, mimeForName, sniffImage } from "./image-info";
import { importIssues } from "./import-package";
import { compilePromotion } from "./promotion/compile";
import { compileEmbeddedSeedPack } from "./seeds/compile";
import { SEED_PACK_MANIFEST_PATH } from "./seeds/source";
import { convertCard, convertChapter, markdownBudget, type MarkdownBudget, type MarkdownContext, type Ref } from "./markdown";
import { firstIssue, guarded, readMarkdown, type Report } from "./markdown-file";
import { buildMysteries, checkMysteryParity, type LocaleMysteries, type MysteryFile } from "./mysteries/compile";
import { SCENARIO_MYSTERY_LIMITS } from "./mysteries/document";
import {
  classifyPackagePath,
  decodeText,
  isSafePackagePath,
  MANIFEST_PATH,
  parseYaml,
  readScenarioManifest,
  type PackageFile,
  type ScenarioManifest,
} from "./source";

export interface ScenarioAsset {
  name: string;
  sha256: string;
  bytes: number;
  mime: ImageMime;
  width: number;
  height: number;
}

/** What the manifest says about the package, for the Library Version and the seed. */
export interface ScenarioMeta {
  key: string | null;
  system: string | null;
  defaultLocale: LibraryLocale;
  locales: LibraryLocale[];
  title: Partial<Record<LibraryLocale, string>>;
  summary: Partial<Record<LibraryLocale, string>>;
  /** `all-rights-reserved` only when compiled with `privateExtension`. */
  licence: OutgoingLicence | typeof PRIVATE_EXTENSION_LICENCE;
  derivedFrom: DerivedFrom | null;
  sources: { file: string; sha256: string }[];
}

export interface CompileScenarioOptions {
  /** Built-ins must name their `key`; uploads take the item id instead. */
  requireKey?: boolean;
  /**
   * Awaited between files and steps, so a server can serve other requests meanwhile and stop at a
   * deadline: whatever it throws ends the compile and is rethrown. Each step between two calls is
   * bounded by the per-file caps.
   */
  checkpoint?: () => Promise<void>;
  /**
   * Checks a `scene-boards/<id>.json` preset through its System's provider (ADR 0017 §6c), wired
   * in composition so this domain imports no plugin. Without it every scene board is refused.
   */
  checkSceneBoard?: ScenarioSceneBoardCheck;
  /**
   * The host does not redistribute the package: it is never stored as a Library version or
   * exported, so it may carry `PRIVATE_EXTENSION_LICENCE`.
   */
  privateExtension?: boolean;
}

export type { ScenarioSceneBoardCheck, ScenarioSceneBoardCheckResult } from "./scene-boards";

type Checkpoint = () => Promise<void>;

export interface CompileScenarioResult {
  /** Null whenever any issue is an error. */
  document: ScenarioDocument | null;
  meta: ScenarioMeta | null;
  /** The package's text files (path → text), kept for re-editing and review diffs. */
  source: Record<string, string>;
  assets: ScenarioAsset[];
  issues: ScenarioIssue[];
}

const chapterFrontmatter = z.strictObject({ id: idSchema, title: z.string().trim().min(1).max(200) });
const npcFrontmatter = z.strictObject({
  name: z.string().trim().min(1).max(120),
  role: z.enum(NPC_ROLES),
  summary: z.string().trim().min(1).max(500).optional(),
});
const locationFrontmatter = z.strictObject({
  name: z.string().trim().min(1).max(120),
  image: z.string().regex(/^images\/[^/]+$/).refine((value) => IMAGE_NAME_PATTERN.test(value.slice(7))).optional(),
});

const sameSet = (left: Iterable<string>, right: Iterable<string>) => {
  const a = new Set(left);
  const b = new Set(right);
  return a.size === b.size && [...a].every((value) => b.has(value));
};

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

interface Located<T> {
  path: string;
  value: T;
  text: string;
}

interface LocaleFiles {
  chapters: Located<Extract<PackageFile, { kind: "chapter" }>>[];
  npcs: Located<Extract<PackageFile, { kind: "npc" }>>[];
  locations: Located<Extract<PackageFile, { kind: "location" }>>[];
  mysteries: MysteryFile[];
}

interface BuiltLocale {
  text: ScenarioLocaleText;
  /** Chapter id → path, for parity issues. */
  chapterPaths: Map<string, string>;
  npcPaths: Map<string, string>;
  locationPaths: Map<string, string>;
  mysteries: LocaleMysteries;
}

async function buildLocale(
  locale: LibraryLocale,
  manifest: ScenarioManifest,
  files: LocaleFiles,
  report: Report,
  images: Set<string>,
  budget: MarkdownBudget,
  checkpoint: Checkpoint,
  sceneBoardIds: ReadonlySet<string>,
  sceneSources: WeakMap<ScenarioScene, { path: string; line?: number }>,
): Promise<BuiltLocale> {
  const refs: (Ref & { path: string })[] = [];
  const collect = (context: MarkdownContext) => refs.push(...context.refs.map((ref) => ({ ...ref, path: context.path })));
  const text: ScenarioLocaleText = {
    title: manifest.title[locale] ?? "",
    summary: manifest.summary[locale] ?? "",
    credits: manifest.credits?.[locale] ?? [],
    chapters: [],
    npcs: {},
    locations: {},
  };
  // ADR 0026: mysteries, when the manifest lists any or a file is there to refuse.
  const listedMysteries = manifest.mysteries ?? [];
  const mysteries = files.mysteries.length || listedMysteries.length
    ? await buildMysteries(locale, listedMysteries, files.mysteries, report, budget, checkpoint)
    : { texts: {}, shapes: new Map(), refs: [] };
  refs.push(...mysteries.refs);
  if (manifest.mysteries) text.mysteries = mysteries.texts;
  const built: BuiltLocale = { text, chapterPaths: new Map(), npcPaths: new Map(), locationPaths: new Map(), mysteries };

  for (const file of files.npcs) {
    await checkpoint();
    const read = readMarkdown(file, npcFrontmatter, "card", report, budget);
    const statBlock = read && guarded(file.path, report, () => convertCard(read.root, read.context));
    if (!read || !statBlock) continue;
    collect(read.context);
    text.npcs[file.value.id] = { name: read.data.name, role: read.data.role, ...(read.data.summary ? { summary: read.data.summary } : {}), statBlock };
    built.npcPaths.set(file.value.id, file.path);
  }
  for (const file of files.locations) {
    await checkpoint();
    const read = readMarkdown(file, locationFrontmatter, "card", report, budget);
    const blocks = read && guarded(file.path, report, () => convertCard(read.root, read.context));
    if (!read || !blocks) continue;
    collect(read.context);
    const image = read.data.image?.slice("images/".length);
    if (image) refs.push({ kind: "image", id: image, line: 1, path: file.path });
    text.locations[file.value.id] = { name: read.data.name, ...(image ? { image } : {}), blocks };
    built.locationPaths.set(file.value.id, file.path);
  }
  if (files.npcs.length > SCENARIO_LIMITS.npcs) report("limit", `${locale}/npcs`, undefined, "npcs");
  if (files.locations.length > SCENARIO_LIMITS.locations) report("limit", `${locale}/locations`, undefined, "locations");

  const byId = new Map(files.chapters.map((file) => [file.value.id, file]));
  for (const file of files.chapters) {
    if (!manifest.chapters.includes(file.value.id)) report("unknown-file", file.path, undefined, "chapter not in scenario.yaml");
  }
  const present = manifest.chapters.filter((id) => byId.has(id));
  for (const id of manifest.chapters) if (!byId.has(id)) report("missing-file", `${locale}/chapters`, undefined, id);
  const fileOrder = [...files.chapters].filter((file) => manifest.chapters.includes(file.value.id)).sort((a, b) => a.value.order - b.value.order);
  if (fileOrder.map((file) => file.value.id).join("/") !== present.join("/")) report("chapter-order", `${locale}/chapters`);

  const sceneIds = new Set<string>();
  let sceneCount = 0;
  for (const id of present) {
    const file = byId.get(id)!;
    await checkpoint();
    const read = readMarkdown(file, chapterFrontmatter, "chapter", report, budget);
    if (!read) continue;
    if (read.data.id !== id) {
      report("frontmatter-invalid", file.path, 2, "id does not match the file name");
      continue;
    }
    const draft = guarded(file.path, report, () => convertChapter(read.root, read.context));
    if (!draft) continue;
    collect(read.context);
    const scenes: ScenarioScene[] = draft.scenes.map((scene, index) => {
      if (!scene.meta) report("scene-id-missing", file.path, scene.line, `${id}.${index + 1}`, "warning");
      const sceneId = scene.meta?.id ?? `${id}.${index + 1}`;
      if (sceneIds.has(sceneId)) report("duplicate-id", file.path, scene.line, sceneId);
      sceneIds.add(sceneId);
      const compiled: ScenarioScene = {
        id: sceneId,
        title: scene.title,
        ...(scene.meta?.location ? { location: scene.meta.location } : {}),
        npcs: scene.meta?.npcs ?? [],
        ...(scene.meta?.sceneBoard ? { sceneBoard: scene.meta.sceneBoard } : {}),
        ...(scene.meta?.materials ? { materials: scene.meta.materials } : {}),
        blocks: scene.blocks,
      };
      sceneSources.set(compiled, { path: file.path, line: scene.line });
      return compiled;
    });
    sceneCount += scenes.length;
    text.chapters.push({ id, title: read.data.title, intro: draft.intro, scenes });
    built.chapterPaths.set(id, file.path);
  }
  if (sceneCount > SCENARIO_LIMITS.scenes) report("limit", `${locale}/chapters`, undefined, "scenes");

  for (const ref of refs) {
    const known = ref.kind === "scene" ? sceneIds.has(ref.id)
      : ref.kind === "npc" ? Object.hasOwn(text.npcs, ref.id) || files.npcs.some((file) => file.value.id === ref.id)
        : ref.kind === "location" ? Object.hasOwn(text.locations, ref.id) || files.locations.some((file) => file.value.id === ref.id)
          : ref.kind === "image" ? images.has(ref.id)
            : ref.kind === "sceneBoard" ? sceneBoardIds.has(ref.id) : false;
    if (!known) report("unknown-ref", ref.path, ref.line, `${ref.kind}:${ref.id}`);
  }
  return built;
}

/** Every non-default locale must name the same chapters, scenes, NPCs and locations as the default. */
function checkParity(defaultLocale: LibraryLocale, locales: Map<LibraryLocale, BuiltLocale>, report: Report) {
  const base = locales.get(defaultLocale);
  if (!base) return;
  for (const [locale, other] of locales) {
    if (locale === defaultLocale) continue;
    if (!sameSet(Object.keys(base.text.npcs), Object.keys(other.text.npcs))) report("locale-mismatch", `${locale}/npcs`);
    if (!sameSet(Object.keys(base.text.locations), Object.keys(other.text.locations))) report("locale-mismatch", `${locale}/locations`);
    for (const [id, npc] of Object.entries(other.text.npcs)) {
      const counterpart = base.text.npcs[id];
      if (counterpart && counterpart.role !== npc.role) report("locale-mismatch", other.npcPaths.get(id)!, 1, "role");
    }
    for (const [id, location] of Object.entries(other.text.locations)) {
      const counterpart = base.text.locations[id];
      if (counterpart && counterpart.image !== location.image) report("locale-mismatch", other.locationPaths.get(id)!, 1, "image");
    }
    for (const chapter of other.text.chapters) {
      const counterpart = base.text.chapters.find(({ id }) => id === chapter.id);
      if (!counterpart) continue;
      const shape = (scenes: ScenarioScene[]) => JSON.stringify(scenes.map(({ id, location, npcs, sceneBoard }) => [id, location, npcs, sceneBoard]));
      if (shape(chapter.scenes) !== shape(counterpart.scenes)) report("locale-mismatch", other.chapterPaths.get(chapter.id)!, undefined, "scenes");
    }
  }
}

function checkManifest(manifest: ScenarioManifest, options: CompileScenarioOptions, report: Report) {
  const locales = new Set<string>(manifest.locales);
  if (!locales.has(manifest.defaultLocale)) report("manifest-invalid", MANIFEST_PATH, undefined, "defaultLocale");
  if (options.requireKey && !manifest.key) report("manifest-invalid", MANIFEST_PATH, undefined, "key");
  if (!sameSet(Object.keys(manifest.title), locales)) report("locale-mismatch", MANIFEST_PATH, undefined, "title");
  if (!sameSet(Object.keys(manifest.summary), locales)) report("locale-mismatch", MANIFEST_PATH, undefined, "summary");
  if (manifest.credits && Object.keys(manifest.credits).some((key) => !locales.has(key))) report("locale-mismatch", MANIFEST_PATH, undefined, "credits");
  if ((manifest.mysteries?.length ?? 0) > SCENARIO_MYSTERY_LIMITS.mysteries) report("limit", MANIFEST_PATH, undefined, "mysteries");
  if (manifest.licence === PRIVATE_EXTENSION_LICENCE && !options.privateExtension) {
    report("licence", MANIFEST_PATH, undefined, "private-extension-only");
  }
  if (manifest.derivedFrom) {
    if (Object.keys(manifest.derivedFrom.changes).some((key) => !locales.has(key))) report("locale-mismatch", MANIFEST_PATH, undefined, "derivedFrom.changes");
    // A package that is not redistributed needs no outgoing licence check.
    const licence = manifest.licence === PRIVATE_EXTENSION_LICENCE ? { ok: true as const } : checkLicence(manifest.licence, manifest.derivedFrom.licence);
    if (!licence.ok) report("licence", MANIFEST_PATH, undefined, licence.reason);
  }
}

/**
 * Compiles a package. Never throws on its input: a parser failure becomes a `parse-failed` issue,
 * and the size caps and Markdown pre-scan run before any parser sees the text. Only what
 * `options.checkpoint` throws escapes.
 */
export async function compileScenario(files: ReadonlyMap<string, Uint8Array>, options: CompileScenarioOptions = {}): Promise<CompileScenarioResult> {
  const issues: ScenarioIssue[] = [];
  const report: Report = (code, path, line, detail, severity = "error") =>
    issues.push({ severity, code, path, ...(line === undefined ? {} : { line }), ...(detail === undefined ? {} : { detail }) });
  const source: Record<string, string> = {};
  // A checkpoint's error is the caller's (a deadline, say), not a problem with the package.
  const interruption: { hit: boolean; error?: unknown } = { hit: false };
  const checkpoint: Checkpoint = async () => {
    if (!options.checkpoint) return;
    try {
      await options.checkpoint();
    } catch (error) {
      interruption.hit = true;
      interruption.error = error;
      throw error;
    }
  };
  try {
    return await compilePackage(files, options, { issues, report, source, checkpoint });
  } catch {
    if (interruption.hit) throw interruption.error;
    report("parse-failed", "");
    return { document: null, meta: null, source, assets: [], issues };
  }
}

interface CompileState {
  issues: ScenarioIssue[];
  report: Report;
  source: Record<string, string>;
  checkpoint: Checkpoint;
}

async function compilePackage(files: ReadonlyMap<string, Uint8Array>, options: CompileScenarioOptions, state: CompileState): Promise<CompileScenarioResult> {
  const { issues, report, source, checkpoint } = state;
  const result = (document: ScenarioDocument | null, meta: ScenarioMeta | null, assets: ScenarioAsset[]): CompileScenarioResult => ({
    document: issues.some(({ severity }) => severity === "error") ? null : document,
    meta,
    source,
    assets,
    issues,
  });

  const placed: { path: string; file: PackageFile; bytes: Uint8Array }[] = [];
  let sourceBytes = 0;
  for (const [path, bytes] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    await checkpoint();
    if (!isSafePackagePath(path)) {
      report("path-invalid", path);
      continue;
    }
    const file = classifyPackagePath(path);
    if (!file) {
      report("unknown-file", path);
      continue;
    }
    if (file.kind !== "image") {
      if (bytes.length > SCENARIO_LIMITS.textFileBytes) {
        report("source-too-large", path, undefined, String(bytes.length));
        continue;
      }
      const text = decodeText(bytes);
      if (text === null) {
        report("text-encoding", path);
        continue;
      }
      source[path] = text;
      sourceBytes += bytes.length;
    }
    placed.push({ path, file, bytes });
  }
  if (sourceBytes > SCENARIO_LIMITS.sourceBytes) report("source-too-large", "", undefined, String(sourceBytes));
  // Nothing is parsed once the package is over a size cap.
  if (issues.some(({ code }) => code === "source-too-large")) return result(null, null, []);

  if (!(MANIFEST_PATH in source)) {
    if (!issues.some(({ path }) => path === MANIFEST_PATH)) report("missing-file", MANIFEST_PATH);
    return result(null, null, []);
  }
  const yaml = parseYaml(source[MANIFEST_PATH]);
  if (!yaml.ok) {
    report(yaml.code, MANIFEST_PATH, yaml.line, yaml.detail);
    return result(null, null, []);
  }
  const parsedManifest = readScenarioManifest(yaml.value, report);
  if (!parsedManifest) return result(null, null, []);
  const { manifest, diagnostics } = parsedManifest;
  checkManifest(manifest, options, report);
  const meta: ScenarioMeta = {
    key: manifest.key ?? null,
    system: manifest.system ?? null,
    defaultLocale: manifest.defaultLocale,
    locales: manifest.locales,
    title: manifest.title,
    summary: manifest.summary,
    licence: manifest.licence,
    derivedFrom: manifest.derivedFrom ?? null,
    sources: manifest.sources ?? [],
  };

  // The enclosing package already counted these bytes. The nested compiler applies its own
  // file and payload limits too, and reports paths relative to the seed pack.
  const seedFiles = new Map<string, Uint8Array>();
  for (const { path, file, bytes } of placed) {
    if (file.kind !== "seedPack") continue;
    if (!manifest.seedPack) report("unknown-file", path, undefined, "seedPack not in scenario.yaml");
    else seedFiles.set(file.relative, bytes);
  }
  let seedPack: ScenarioDocument["seedPack"];
  let seedSystemPaths = new Map<string, string[]>();
  if (manifest.seedPack) {
    const pack = await compileEmbeddedSeedPack(seedFiles, manifest.licence, checkpoint);
    for (const issue of pack.issues) report(issue.code, `seeds/${issue.path}`, issue.line, issue.detail, issue.severity);
    if (pack.document && pack.meta) {
      seedSystemPaths = pack.systemPaths;
      for (const { key } of pack.document.seeds) if (!seedSystemPaths.has(key)) diagnostics.inheritedSeeds.add(key);
      const { licence, derivedFrom } = pack.meta;
      seedPack = { document: pack.document, licence: typeof licence === "string" ? licence : "inherit", derivedFrom };
    }
  }

  // Images: magic bytes must match the extension; hashed for content-addressed storage.
  const assets: ScenarioAsset[] = [];
  const documentImages: Record<string, ScenarioImage> = {};
  const imageFiles = placed.filter((entry) => entry.file.kind === "image");
  if (imageFiles.length > SCENARIO_LIMITS.images) report("limit", "images", undefined, "images");
  for (const { path, file, bytes } of imageFiles) {
    await checkpoint();
    if (file.kind !== "image") continue;
    if (bytes.length > SCENARIO_LIMITS.imageBytes) {
      report("image-too-large", path, undefined, String(bytes.length));
      continue;
    }
    const info = sniffImage(bytes);
    if (!info || info.mime !== mimeForName(file.name)) {
      report("image-invalid", path);
      continue;
    }
    const hash = await sha256(bytes);
    assets.push({ name: file.name, sha256: hash, bytes: bytes.length, mime: info.mime, width: info.width, height: info.height });
    documentImages[file.name] = { assetPath: `${hash}.${IMAGE_EXTENSION[info.mime]}`, width: info.width, height: info.height };
  }
  const imageNames = new Set(imageFiles.map(({ file }) => (file.kind === "image" ? file.name : "")));

  const promotion = manifest.promotion
    && compilePromotion(manifest.promotion, { manifestPath: MANIFEST_PATH, source, imageNames, images: documentImages }, report);
  const promotionCss = new Set(Object.values(manifest.promotion?.locales ?? {}).map(({ css }) => css));
  for (const { path, file } of placed) {
    if (file.kind === "promotionCss" && !promotionCss.has(path)) report("unknown-file", path, undefined, "promotion css not in scenario.yaml");
  }

  // Locale files.
  const perLocale = new Map<LibraryLocale, LocaleFiles>(manifest.locales.map((locale) => [locale, { chapters: [], npcs: [], locations: [], mysteries: [] }]));
  for (const { path, file } of placed) {
    if (file.kind !== "chapter" && file.kind !== "npc" && file.kind !== "location" && file.kind !== "mystery") continue;
    const bucket = perLocale.get(file.locale);
    if (!bucket) {
      report("unknown-file", path, undefined, "locale not in scenario.yaml");
      continue;
    }
    const entry = { path, text: source[path] };
    if (file.kind === "chapter") bucket.chapters.push({ ...entry, value: file });
    else if (file.kind === "npc") bucket.npcs.push({ ...entry, value: file });
    else if (file.kind === "mystery") bucket.mysteries.push({ ...entry, value: file });
    else bucket.locations.push({ ...entry, value: file });
  }
  const built = new Map<LibraryLocale, BuiltLocale>();
  const budget = markdownBudget();
  const sceneBoardIds = new Set(placed.flatMap(({ file }) => (file.kind === "sceneBoard" ? [file.id] : [])));
  const sceneSources = new WeakMap<ScenarioScene, { path: string; line?: number }>();
  for (const [locale, localeFiles] of perLocale) {
    built.set(locale, await buildLocale(locale, manifest, localeFiles, report, imageNames, budget, checkpoint, sceneBoardIds, sceneSources));
  }
  await checkpoint();
  checkParity(manifest.defaultLocale, built, report);
  const mysteries = manifest.mysteries && checkMysteryParity(manifest.defaultLocale,
    new Map([...built].map(([locale, { mysteries: own }]) => [locale, own])), manifest.mysteries, report);

  // Sheets and scene boards.
  const defaultNpcs = built.get(manifest.defaultLocale)?.text.npcs ?? {};
  const sheets: Record<string, ScenarioSheet> = {};
  const sceneBoards: Record<string, JsonObject> = {};
  for (const { path, file } of placed) {
    if (file.kind === "sheet") await checkpoint();
    if (file.kind === "sceneBoard") {
      await checkpoint();
      const board = checkSceneBoardFile(path, source[path], options.checkSceneBoard, manifest.system ?? null, report);
      if (board) sceneBoards[file.id] = board as JsonObject;
      continue;
    }
    if (file.kind !== "sheet") continue;
    let raw: unknown;
    try {
      raw = JSON.parse(source[path]);
    } catch {
      report("sheet-invalid", path, undefined, "json");
      continue;
    }
    if (exceedsDepth(raw, SCENARIO_LIMITS.sheetDepth)) {
      report("sheet-invalid", path, undefined, "nesting");
      continue;
    }
    if (hasProtoKey(raw)) {
      report("sheet-invalid", path, undefined, "__proto__ key");
      continue;
    }
    const parsed = sheetSchema.safeParse(raw);
    if (!parsed.success) {
      report("sheet-invalid", path, undefined, firstIssue(parsed.error));
      continue;
    }
    if (JSON.stringify(parsed.data.data).length > SCENARIO_LIMITS.sheetBytes) report("sheet-invalid", path, undefined, "size");
    if (!Object.hasOwn(defaultNpcs, file.id)) report("unknown-ref", path, undefined, `npc:${file.id}`);
    if (manifest.system && parsed.data.system !== manifest.system) report("sheet-system-mismatch", path, undefined, parsed.data.system);
    sheets[file.id] = { system: parsed.data.system, data: parsed.data.data as JsonObject };
  }

  const document: ScenarioDocument = {
    schema: SCENARIO_SCHEMA,
    system: manifest.system ?? null,
    defaultLocale: manifest.defaultLocale,
    locales: Object.fromEntries([...built].map(([locale, { text }]) => [locale, text])),
    sheets,
    sceneBoards,
    images: documentImages,
    ...(mysteries ? { mysteries } : {}),
    ...(manifest.inventory ? { inventory: manifest.inventory } : {}),
    ...(manifest.newTable ? { newTable: manifest.newTable } : {}),
    ...(manifest.compatibility ? { compatibility: manifest.compatibility } : {}),
    ...(seedPack ? { seedPack } : {}),
    ...(promotion ? { promotion } : {}),
  };
  const shown = scenarioReaderImageNames(document);
  for (const entry of document.inventory ?? []) {
    if ((entry.kind === "map" || entry.kind === "handout") && entry.image) shown.add(entry.image);
    if (entry.kind === "deck") for (const card of entry.cards) if (card.image) shown.add(card.image);
  }
  for (const name of imageNames) {
    if (shown.has(name)) continue;
    // An image only the promotion uses is not part of the scenario.
    if (promotion && Object.hasOwn(promotion.images, `images/${name}`)) delete documentImages[name];
    else report("unused-image", `images/${name}`, undefined, undefined, "warning");
  }

  for (const { code, detail, seedSystemKey, scene } of importIssues(document, meta.licence, diagnostics)) {
    const location = scene && sceneSources.get(scene);
    if (location) report(code, location.path, location.line, detail);
    else if (seedSystemKey === undefined) report(code, MANIFEST_PATH, undefined, detail);
    else if (seedSystemKey === null) report(code, `seeds/${SEED_PACK_MANIFEST_PATH}`, undefined, detail);
    else {
      for (const path of seedSystemPaths.get(seedSystemKey) ?? []) report(code, `seeds/${path}`, undefined, detail);
    }
  }
  if (issues.some(({ severity }) => severity === "error")) return result(null, meta, assets);
  await checkpoint();
  const payloadBytes = new TextEncoder().encode(JSON.stringify(document)).length;
  if (payloadBytes > SCENARIO_LIMITS.payloadBytes) {
    report("payload-too-large", "", undefined, String(payloadBytes));
    return result(null, meta, assets);
  }
  await checkpoint();
  const recheck = parseScenarioDocument(document, meta.licence);
  if (!recheck.ok) report("limit", "", undefined, recheck.issues[0]);
  return result(document, meta, assets);
}
