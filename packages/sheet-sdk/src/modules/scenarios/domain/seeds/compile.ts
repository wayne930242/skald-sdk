/**
 * The seed pack compiler (plan §7): a source package as a virtual file map in, a strict
 * `skald/adventure-seeds/v1` document out, with every problem reported as an issue at its path
 * and line. It shares the scenario compiler's text decoding, YAML, frontmatter, Markdown pre-scan
 * and parser (in `hook` mode), and the locale-parity rule. Pure; never throws on its input.
 */
import type { z } from "zod";
import { checkLicence, type LibraryLocale, type OutgoingLicence } from "@skald/sheet-sdk/modules/library/licensing";
import { idSchema } from "../blocks-schema";
import { PRIVATE_EXTENSION_LICENCE, type Block } from "../document";
import type { ScenarioMeta } from "../compile";
import { flow, markdownBudget, parseMarkdownGuarded, type MarkdownBudget, type MarkdownContext } from "../markdown";
import { decodeText, isSafePackagePath, parseYaml, splitFrontmatter } from "../source";
import {
  hookPlainText,
  isWellFormedHook,
  parseAdventureSeedsDocument,
  SEED_LIMITS,
  SEED_PACK_SCHEMA,
  SEED_TAG_CATEGORIES,
  seedSearchText,
  type AdventureSeed,
  type AdventureSeedsDocument,
  type AdventureSeedText,
  type SeedPackIssue,
  type SeedPackIssueCode,
  type SeedTagCategory,
  type SeedTags,
} from "./document";
import {
  classifySeedPackPath,
  SEED_FRONTMATTER_KEYS,
  SEED_PACK_MANIFEST_PATH,
  seedFrontmatterSchema,
  seedPackManifestSchema,
  type SeedFrontmatter,
  type SeedPackFile,
  type SeedPackManifest,
} from "./source";

// Only the embedded compiler can supply an inherited licence. The author schema never accepts this object.
type PackLicence = OutgoingLicence | { inherit: ScenarioMeta["licence"] };
type PackManifest<L extends PackLicence = PackLicence> = Omit<SeedPackManifest, "licence"> & { licence: L };
type PackMeta<L extends PackLicence> = Omit<ScenarioMeta, "licence"> & { licence: L };

/** What pack.yaml says about the package, for the Library Version and the seed import; always an outgoing licence. */
export type SeedPackMeta = PackMeta<OutgoingLicence>;

export interface CompileSeedPackOptions {
  /** Built-ins must name their `key`; uploads take the item id instead. */
  requireKey?: boolean;
  /** Awaited between files; whatever it throws ends the compile and is rethrown. */
  checkpoint?: () => Promise<void>;
}

export type CompileSeedPackResult = PackResult<OutgoingLicence>;

interface PackResult<L extends PackLicence> {
  /** Null whenever any issue is an error. */
  document: AdventureSeedsDocument | null;
  meta: PackMeta<L> | null;
  /** The package's text files (path → text), kept for re-editing and review diffs. */
  source: Record<string, string>;
  issues: SeedPackIssue[];
}

type Report = (code: SeedPackIssueCode, path: string, line?: number, detail?: string, severity?: "error" | "warning") => void;

interface SeedFileEntry {
  path: string;
  locale: LibraryLocale;
  order: string;
  key: string;
  text: string;
}

interface ReadSeed {
  path: string;
  order: number;
  key: string;
  system: string | null;
  tags: SeedTags;
  text: AdventureSeedText;
}

const firstIssue = (error: { issues: { path: PropertyKey[]; message: string }[] }) =>
  error.issues[0]?.path.map(String).join(".") || error.issues[0]?.message || "invalid";
const sameSet = (left: Iterable<string>, right: Iterable<string>) => {
  const a = new Set(left);
  const b = new Set(right);
  return a.size === b.size && [...a].every((value) => b.has(value));
};
const sortedTags = (tags: SeedTags) => JSON.stringify(SEED_TAG_CATEGORIES.map((category) => [...tags[category]].sort()));

/** Category → tag id map from pack.yaml, with issues for unknown categories, bad ids, duplicates and missing labels. */
function readTagLabels(manifest: PackManifest, report: Report): { labels: AdventureSeedsDocument["tagLabels"]; categoryOf: Map<string, SeedTagCategory> } {
  const labels: AdventureSeedsDocument["tagLabels"] = {};
  const categoryOf = new Map<string, SeedTagCategory>();
  for (const [category, tags] of Object.entries(manifest.tagLabels ?? {})) {
    if (!(SEED_TAG_CATEGORIES as readonly string[]).includes(category)) {
      report("unknown-tag-category", SEED_PACK_MANIFEST_PATH, undefined, category);
      continue;
    }
    for (const [id, byLocale] of Object.entries(tags)) {
      if (!idSchema.safeParse(id).success) {
        report("manifest-invalid", SEED_PACK_MANIFEST_PATH, undefined, `tagLabels.${category}.${id.slice(0, 64)}`);
        continue;
      }
      if (categoryOf.has(id)) {
        report("duplicate-id", SEED_PACK_MANIFEST_PATH, undefined, `tag ${id}`);
        continue;
      }
      if (!sameSet(Object.keys(byLocale), manifest.locales)) report("locale-mismatch", SEED_PACK_MANIFEST_PATH, undefined, `tagLabels.${category}.${id}`);
      categoryOf.set(id, category as SeedTagCategory);
      labels[id] = byLocale;
    }
  }
  if (categoryOf.size > SEED_LIMITS.tagIds) report("limit", SEED_PACK_MANIFEST_PATH, undefined, "tags");
  return { labels, categoryOf };
}

function checkManifest(manifest: PackManifest, options: CompileSeedPackOptions, report: Report) {
  const locales = new Set<string>(manifest.locales);
  if (!locales.has(manifest.defaultLocale)) report("manifest-invalid", SEED_PACK_MANIFEST_PATH, undefined, "defaultLocale");
  if (options.requireKey && !manifest.key) report("manifest-invalid", SEED_PACK_MANIFEST_PATH, undefined, "key");
  if (!sameSet(Object.keys(manifest.title), locales)) report("locale-mismatch", SEED_PACK_MANIFEST_PATH, undefined, "title");
  if (!sameSet(Object.keys(manifest.summary), locales)) report("locale-mismatch", SEED_PACK_MANIFEST_PATH, undefined, "summary");
  if (manifest.credits && Object.keys(manifest.credits).some((key) => !locales.has(key))) report("locale-mismatch", SEED_PACK_MANIFEST_PATH, undefined, "credits");
  if (manifest.derivedFrom) {
    if (Object.keys(manifest.derivedFrom.changes).some((key) => !locales.has(key))) report("locale-mismatch", SEED_PACK_MANIFEST_PATH, undefined, "derivedFrom.changes");
    const effective = typeof manifest.licence === "string" ? manifest.licence : manifest.licence.inherit;
    // Like the parent scenario, a package that is not redistributed has no outgoing licence.
    if (effective !== PRIVATE_EXTENSION_LICENCE) {
      const licence = checkLicence(effective, manifest.derivedFrom.licence);
      if (!licence.ok) report("licence", SEED_PACK_MANIFEST_PATH, undefined, licence.reason);
    }
  }
}

/** One seed file: frontmatter (with unknown tag categories named as such), tags, then the hook. */
function readSeed(
  file: SeedFileEntry,
  manifest: PackManifest,
  categoryOf: Map<string, SeedTagCategory>,
  report: Report,
  budget: MarkdownBudget,
  systemPaths?: Map<string, string[]>,
): ReadSeed | null {
  const split = splitFrontmatter(file.text);
  if (!split.ok) {
    report(split.code, file.path, split.line);
    return null;
  }
  const data = split.value.data;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const unknownCategories = Object.entries(data)
      .filter(([key, value]) => !(SEED_FRONTMATTER_KEYS as readonly string[]).includes(key) && Array.isArray(value))
      .map(([key]) => key);
    for (const category of unknownCategories) report("unknown-tag-category", file.path, undefined, category.slice(0, 64));
    if (unknownCategories.length) return null;
  }
  const parsed = seedFrontmatterSchema.safeParse(data);
  if (!parsed.success) {
    report("frontmatter-invalid", file.path, 1, firstIssue(parsed.error));
    return null;
  }
  const front: SeedFrontmatter = parsed.data;
  if (front.key !== file.key) {
    report("frontmatter-invalid", file.path, 2, "key does not match the file name");
    return null;
  }
  const tags: SeedTags = { location: front.location ?? [], faction: front.faction ?? [], theme: front.theme ?? [] };
  let tagsOk = true;
  for (const category of SEED_TAG_CATEGORIES) {
    for (const tag of tags[category]) {
      if (categoryOf.get(tag) === category) continue;
      report("unknown-tag", file.path, undefined, `${category}:${tag}`);
      tagsOk = false;
    }
  }
  const context: MarkdownContext = {
    path: file.path,
    lineOffset: split.value.bodyLineOffset,
    mode: "hook",
    refs: [],
    report: (code, line, detail, severity) => report(code, file.path, line, detail, severity),
  };
  const root = parseMarkdownGuarded(split.value.body, context, budget);
  if (!root) return null;
  let hook: Block[];
  let refused = false;
  const reporting: MarkdownContext = { ...context, report: (...args) => { refused = true; context.report(...args); } };
  try {
    hook = flow(root.children, reporting);
  } catch {
    report("parse-failed", file.path);
    return null;
  }
  const plain = hookPlainText(hook);
  if (plain.length === 0 && !refused) {
    report("hook-empty", file.path);
    return null;
  }
  if (refused) return null;
  if (plain.length > SEED_LIMITS.hookChars) {
    report("hook-too-long", file.path, undefined, String(plain.length));
    return null;
  }
  // Checked after the refusals above: a refused node leaves its container empty, and is reported.
  if (!isWellFormedHook(hook)) {
    report("unsupported-markup", file.path, undefined, "empty-block");
    return null;
  }
  if (!tagsOk) return null;
  if (systemPaths && front.system !== undefined) {
    systemPaths.set(front.key, [...(systemPaths.get(front.key) ?? []), file.path]);
  }
  return {
    path: file.path,
    order: Number(file.order),
    key: front.key,
    system: front.system ?? manifest.system ?? null,
    tags,
    text: { title: front.title, hook, ...(front.source ? { source: front.source } : {}), searchText: seedSearchText(front.title, hook) },
  };
}

/** Every locale must list the same seeds, in the same order, with the same tags and system. */
function checkParity(defaultLocale: LibraryLocale, perLocale: Map<LibraryLocale, ReadSeed[]>, report: Report) {
  const base = perLocale.get(defaultLocale);
  if (!base) return;
  const byKey = new Map(base.map((seed) => [seed.key, seed]));
  for (const [locale, seeds] of perLocale) {
    if (locale === defaultLocale) continue;
    if (!sameSet(byKey.keys(), seeds.map(({ key }) => key))) {
      report("locale-mismatch", `${locale}/seeds`, undefined, "keys");
      continue;
    }
    if (seeds.map(({ key }) => key).join("/") !== base.map(({ key }) => key).join("/")) report("locale-mismatch", `${locale}/seeds`, undefined, "order");
    for (const seed of seeds) {
      const counterpart = byKey.get(seed.key)!;
      if (sortedTags(seed.tags) !== sortedTags(counterpart.tags)) report("locale-mismatch", seed.path, undefined, "tags");
      if (seed.system !== counterpart.system) report("locale-mismatch", seed.path, undefined, "system");
    }
  }
}

/**
 * Compiles a seed pack. A parser failure becomes a `parse-failed` issue, and the size caps and the
 * Markdown pre-scan run before any parser sees the text. Only what `options.checkpoint` throws
 * escapes.
 */
export function compileSeedPack(files: ReadonlyMap<string, Uint8Array>, options: CompileSeedPackOptions = {}): Promise<CompileSeedPackResult> {
  return compileWithManifest(files, options, seedPackManifestSchema);
}

const embeddedManifest = seedPackManifestSchema.partial({ licence: true });

export async function compileEmbeddedSeedPack(files: ReadonlyMap<string, Uint8Array>, scenarioLicence: ScenarioMeta["licence"], checkpoint: () => Promise<void>) {
  const systemPaths = new Map<string, string[]>();
  const pack = await compileWithManifest(files, { checkpoint }, embeddedManifest.transform((manifest) => ({
    ...manifest, licence: manifest.licence ?? { inherit: scenarioLicence },
  })), systemPaths);
  return { ...pack, systemPaths };
}

async function compileWithManifest<L extends PackLicence>(
  files: ReadonlyMap<string, Uint8Array>, options: CompileSeedPackOptions, schema: z.ZodType<PackManifest<L>>,
  systemPaths?: Map<string, string[]>,
): Promise<PackResult<L>> {
  const issues: SeedPackIssue[] = [];
  const report: Report = (code, path, line, detail, severity = "error") =>
    issues.push({ severity, code, path, ...(line === undefined ? {} : { line }), ...(detail === undefined ? {} : { detail }) });
  const source: Record<string, string> = {};
  const interruption: { hit: boolean; error?: unknown } = { hit: false };
  const checkpoint = async () => {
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
    return await compilePack(files, options, schema, { issues, report, source, checkpoint, systemPaths });
  } catch {
    if (interruption.hit) throw interruption.error;
    report("parse-failed", "");
    return { document: null, meta: null, source, issues };
  }
}

interface CompileState {
  /** Only embedded packs need to distinguish declarations from inherited values. */
  systemPaths?: Map<string, string[]>;
  issues: SeedPackIssue[];
  report: Report;
  source: Record<string, string>;
  checkpoint: () => Promise<void>;
}

async function compilePack<L extends PackLicence>(
  files: ReadonlyMap<string, Uint8Array>, options: CompileSeedPackOptions, schema: z.ZodType<PackManifest<L>>, state: CompileState,
): Promise<PackResult<L>> {
  const { issues, report, source, checkpoint } = state;
  const result = (document: AdventureSeedsDocument | null, meta: PackMeta<L> | null): PackResult<L> => ({
    document: issues.some(({ severity }) => severity === "error") ? null : document,
    meta,
    source,
    issues,
  });

  const placed: { path: string; file: SeedPackFile }[] = [];
  let sourceBytes = 0;
  for (const [path, bytes] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    await checkpoint();
    if (!isSafePackagePath(path)) {
      report("path-invalid", path);
      continue;
    }
    const file = classifySeedPackPath(path);
    if (!file) {
      report("unknown-file", path);
      continue;
    }
    const cap = file.kind === "seed" ? SEED_LIMITS.seedFileBytes : SEED_LIMITS.manifestBytes;
    if (bytes.length > cap) {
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
    placed.push({ path, file });
  }
  if (sourceBytes > SEED_LIMITS.sourceBytes) report("source-too-large", "", undefined, String(sourceBytes));
  if (issues.some(({ code }) => code === "source-too-large")) return result(null, null);

  if (!(SEED_PACK_MANIFEST_PATH in source)) {
    if (!issues.some(({ path }) => path === SEED_PACK_MANIFEST_PATH)) report("missing-file", SEED_PACK_MANIFEST_PATH);
    return result(null, null);
  }
  const yaml = parseYaml(source[SEED_PACK_MANIFEST_PATH]);
  if (!yaml.ok) {
    report(yaml.code, SEED_PACK_MANIFEST_PATH, yaml.line);
    return result(null, null);
  }
  const parsedManifest = schema.safeParse(yaml.value);
  if (!parsedManifest.success) {
    report("manifest-invalid", SEED_PACK_MANIFEST_PATH, undefined, firstIssue(parsedManifest.error));
    return result(null, null);
  }
  const manifest = parsedManifest.data;
  checkManifest(manifest, options, report);
  const { labels, categoryOf } = readTagLabels(manifest, report);
  const meta: PackMeta<L> = {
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

  const perLocaleFiles = new Map<LibraryLocale, SeedFileEntry[]>(manifest.locales.map((locale) => [locale, []]));
  for (const { path, file } of placed) {
    if (file.kind !== "seed") continue;
    const bucket = perLocaleFiles.get(file.locale);
    if (!bucket) {
      report("unknown-file", path, undefined, "locale not in pack.yaml");
      continue;
    }
    bucket.push({ path, locale: file.locale, order: file.order, key: file.key, text: source[path] });
  }

  const budget = markdownBudget();
  const perLocale = new Map<LibraryLocale, ReadSeed[]>();
  for (const [locale, entries] of perLocaleFiles) {
    if (entries.length === 0) report("missing-file", `${locale}/seeds`);
    if (entries.length > SEED_LIMITS.seeds) report("limit", `${locale}/seeds`, undefined, "seeds");
    const ordered = [...entries].sort((a, b) => Number(a.order) - Number(b.order) || (a.path < b.path ? -1 : 1));
    const orders = new Set<number>();
    const keys = new Set<string>();
    for (const entry of ordered) {
      if (orders.has(Number(entry.order))) report("seed-order", entry.path, undefined, entry.order);
      orders.add(Number(entry.order));
      if (keys.has(entry.key)) report("duplicate-id", entry.path, undefined, entry.key);
      keys.add(entry.key);
    }
    const seeds: ReadSeed[] = [];
    if (entries.length <= SEED_LIMITS.seeds) {
      for (const entry of ordered) {
        await checkpoint();
        const seed = readSeed(entry, manifest, categoryOf, report, budget, state.systemPaths);
        if (seed) seeds.push(seed);
      }
    }
    perLocale.set(locale, seeds);
  }
  await checkpoint();
  if (issues.some(({ severity }) => severity === "error")) return result(null, meta);
  checkParity(manifest.defaultLocale, perLocale, report);
  if (issues.some(({ severity }) => severity === "error")) return result(null, meta);

  const base = perLocale.get(manifest.defaultLocale) ?? [];
  const seeds: AdventureSeed[] = base.map((seed) => ({
    key: seed.key,
    system: seed.system,
    tags: seed.tags,
    locales: Object.fromEntries(manifest.locales.map((locale) => [locale, perLocale.get(locale)!.find(({ key }) => key === seed.key)!.text])),
  }));
  const document: AdventureSeedsDocument = {
    schema: SEED_PACK_SCHEMA,
    system: manifest.system ?? null,
    defaultLocale: manifest.defaultLocale,
    locales: Object.fromEntries(manifest.locales.map((locale) => [locale, {
      title: manifest.title[locale] ?? "",
      summary: manifest.summary[locale] ?? "",
      credits: manifest.credits?.[locale] ?? [],
    }])),
    tagLabels: labels,
    seeds,
  };
  const payloadBytes = new TextEncoder().encode(JSON.stringify(document)).length;
  if (payloadBytes > SEED_LIMITS.payloadBytes) {
    report("payload-too-large", "", undefined, String(payloadBytes));
    return result(null, meta);
  }
  await checkpoint();
  const recheck = parseAdventureSeedsDocument(document);
  if (!recheck.ok) report("limit", "", undefined, recheck.issues[0]);
  return result(document, meta);
}
