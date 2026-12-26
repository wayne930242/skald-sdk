/**
 * The source package (`skald/scenario-src/v1`, plan §3): its manifest, file layout, text decoding
 * and YAML. Built-ins in `data/scenarios/<key>/` and uploaded zips share this layout.
 *
 *   scenario.yaml
 *   README.md                            (optional notes, kept in the source, not compiled)
 *   <locale>/chapters/NN-<chapter-id>.md
 *   <locale>/npcs/<npc-id>.md
 *   <locale>/locations/<location-id>.md
 *   <locale>/mysteries/<mystery-id>.md   (ADR 0026: a case whose clues a GM copies to the table)
 *   sheets/<npc-id>.json                 { "system": "<slug>", "data": { …patch… } }
 *   scene-boards/<name>.json
 *   images/<name>.(webp|png|jpg|jpeg)
 *   promotion/<name>.css                 (named by a locale of `promotion`)
 *   seeds/pack.yaml, seeds/<locale>/seeds/NN-<key>.md (when seedPack: seeds)
 */
import { CORE_SCHEMA, load } from "js-yaml";
import { z } from "zod";
import { derivedFromSchema, LIBRARY_LOCALES, OUTGOING_LICENCES, type LibraryLocale } from "@skald/sheet-sdk/modules/library/licensing";
import { idSchema, ID_PATTERN, IMAGE_NAME_PATTERN } from "./schema-values";
import { HANDOUT_STYLES, SCENARIO_MARKER_ICONS, importDiagnostics, importFields, sourceInventory } from "./import-package";
import type { Report } from "./markdown-file";
import { PROMOTION_CSS_PATTERN, sourcePromotion } from "./promotion/schema";
import { classifySeedPackPath } from "./seeds/source";
import { PRIVATE_EXTENSION_LICENCE, SCENARIO_LIMITS, SCENARIO_SOURCE_SCHEMA } from "./document";

const unique = <T>(values: T[]) => new Set(values).size === values.length;
const localeRecord = <T extends z.ZodType>(value: T) => z.partialRecord(z.enum(LIBRARY_LOCALES), value);

export const scenarioManifestSchema = z.strictObject({
  schema: z.literal(SCENARIO_SOURCE_SCHEMA),
  /** Built-ins only; an upload's identity is its Library item. */
  key: idSchema.optional(),
  system: idSchema.optional(),
  defaultLocale: z.enum(LIBRARY_LOCALES),
  locales: z.array(z.enum(LIBRARY_LOCALES)).min(1).refine(unique, "duplicate locale"),
  title: localeRecord(z.string().trim().min(1).max(120)),
  summary: localeRecord(z.string().trim().max(1000)),
  chapters: z.array(idSchema).min(1).max(SCENARIO_LIMITS.chapters).refine(unique, "duplicate chapter"),
  /** An outgoing licence; `all-rights-reserved` only with the compile option `privateExtension`. */
  licence: z.union([z.enum(OUTGOING_LICENCES), z.literal(PRIVATE_EXTENSION_LICENCE)]),
  derivedFrom: derivedFromSchema.optional(),
  credits: localeRecord(z.array(z.string().trim().min(1).max(300)).max(50)).optional(),
  /** Pinned inputs of a translation, such as the source PDF's hash. */
  sources: z.array(z.strictObject({ file: z.string().min(1).max(200), sha256: z.string().regex(/^[0-9a-f]{64}$/) })).max(20).optional(),
  /** The package's mysteries in order (ADR 0026); the compiler caps their number. */
  mysteries: z.array(idSchema).refine(unique, "duplicate mystery").optional(),
  inventory: sourceInventory.optional(),
  newTable: importFields.newTable,
  compatibility: importFields.compatibility,
  seedPack: z.literal("seeds").optional(),
  /** Public copy, apart from everything above, and the only images it may use. */
  promotion: sourcePromotion.optional(),
});
export type ScenarioManifest = z.infer<typeof scenarioManifestSchema>;

export const MANIFEST_PATH = "scenario.yaml";

/** Keep checking independent entries after a malformed one. Structural and reference errors share one budget. */
export function readScenarioManifest(raw: unknown, report: Report) {
  const parsed = scenarioManifestSchema.safeParse(raw);
  const diagnostics = importDiagnostics();
  if (parsed.success) return { manifest: parsed.data, diagnostics };
  for (const issue of parsed.error.issues) {
    const path = issue.path.join(".") || issue.message;
    if (issue.path[0] === "inventory" && issue.code === "too_big") {
      diagnostics.push({ code: "limit", detail: `${path}: max ${issue.maximum}` });
    } else if ((issue.path[0] === "inventory" || issue.path[0] === "promotion") && issue.code === "unrecognized_keys") {
      for (const key of issue.keys) diagnostics.push({ code: "manifest-invalid", detail: `${path}.${key}${!/^[\w-]+$/.test(key) ? " (put quotes around a text that has a comma)" : ""}` });
    } else if (issue.path[0] === "inventory" && issue.path[2] === "locales" && issue.path[4] === "back") {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use non-blank text without NUL or omit back` });
    } else if (issue.path[0] === "inventory" && issue.path[2] === "locales" && issue.path[4] === "caption") {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use one line of text or omit caption` });
    } else if (issue.path[0] === "inventory" && issue.path[2] === "markers" && issue.path[4] === "at") {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use two numbers from 0 to 100 with up to three decimals, from the left and from the top` });
    } else if (issue.path[0] === "inventory" && issue.path[2] === "markers" && issue.path[4] === "icon") {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use ${SCENARIO_MARKER_ICONS.join(", ")} or omit icon` });
    } else if (issue.path[0] === "inventory" && issue.path[2] === "markers" && issue.path[4] === "visibility") {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use gm or public` });
    } else if (issue.path[0] === "inventory" && issue.path[2] === "imageWidth") {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use a whole percent from 20 to 100` });
    } else if (issue.path[0] === "inventory" && issue.path[2] === "imageAlign") {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use left, center or right` });
    } else if (issue.path[0] === "inventory" && issue.path[2] === "style") {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use ${HANDOUT_STYLES.join(", ")} or omit style` });
    } else if (issue.path[0] === "newTable" && issue.code === "invalid_value" && issue.values.length > 1) {
      diagnostics.push({ code: "manifest-invalid", detail: `${path}: use ${issue.values.join(", ")}` });
    } else {
      diagnostics.push({ code: "manifest-invalid", detail: path });
    }
  }
  const partial = scenarioManifestSchema.extend({ inventory: z.array(z.unknown()).max(SCENARIO_LIMITS.inventory) }).safeParse(raw);
  if (!partial.success) {
    for (const { code, detail } of diagnostics.list()) report(code, MANIFEST_PATH, undefined, detail);
    return null;
  }
  const inventory = partial.data.inventory.flatMap(entry => {
    const checked = sourceInventory.element.safeParse(entry);
    if (checked.success) return [checked.data];
    if (entry && typeof entry === "object" && "key" in entry && typeof entry.key === "string") diagnostics.malformedKeys.add(entry.key);
    return [];
  });
  return { manifest: { ...partial.data, inventory }, diagnostics };
}

export type PackageFile =
  | { kind: "manifest" }
  | { kind: "readme" }
  | { kind: "seedPack"; relative: string }
  | { kind: "chapter"; locale: LibraryLocale; order: number; id: string }
  | { kind: "npc"; locale: LibraryLocale; id: string }
  | { kind: "location"; locale: LibraryLocale; id: string }
  | { kind: "mystery"; locale: LibraryLocale; id: string }
  | { kind: "sheet"; id: string }
  | { kind: "sceneBoard"; id: string }
  | { kind: "promotionCss"; id: string }
  | { kind: "image"; name: string };

const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

/** A relative POSIX path of at most four plain segments: no `..`, `.`, drive, backslash or absolute path. */
export function isSafePackagePath(path: string): boolean {
  if (path.length === 0 || path.length > 200 || path.startsWith("/") || /[\\:\u0000]/.test(path)) return false;
  const segments = path.split("/");
  return segments.length <= 4 && segments.every((segment) => segment !== "." && segment !== ".." && SEGMENT.test(segment));
}

const localeAlternatives = LIBRARY_LOCALES.join("|");
const CHAPTER = new RegExp(`^(${localeAlternatives})/chapters/(\\d{2})-([a-z0-9-]+)\\.md$`);
const LOCALE_FILE = new RegExp(`^(${localeAlternatives})/(npcs|locations|mysteries)/([a-z0-9-]+)\\.md$`);
const LOCALE_KIND = { npcs: "npc", locations: "location", mysteries: "mystery" } as const;
const SHARED_FILE = /^(sheets|scene-boards)\/([a-z0-9-]+)\.json$/;

/** Where a path sits in the layout, or null when the package has no such place. */
export function classifyPackagePath(path: string): PackageFile | null {
  if (path === MANIFEST_PATH) return { kind: "manifest" };
  if (path === "README.md") return { kind: "readme" };
  if (path.startsWith("seeds/")) {
    const relative = path.slice("seeds/".length);
    return classifySeedPackPath(relative) ? { kind: "seedPack", relative } : null;
  }
  const chapter = CHAPTER.exec(path);
  if (chapter && ID_PATTERN.test(chapter[3])) {
    return { kind: "chapter", locale: chapter[1] as LibraryLocale, order: Number(chapter[2]), id: chapter[3] };
  }
  const localeFile = LOCALE_FILE.exec(path);
  if (localeFile && ID_PATTERN.test(localeFile[3])) {
    return { kind: LOCALE_KIND[localeFile[2] as keyof typeof LOCALE_KIND], locale: localeFile[1] as LibraryLocale, id: localeFile[3] };
  }
  const shared = SHARED_FILE.exec(path);
  if (shared && ID_PATTERN.test(shared[2])) return { kind: shared[1] === "sheets" ? "sheet" : "sceneBoard", id: shared[2] };
  const css = PROMOTION_CSS_PATTERN.exec(path);
  if (css) return { kind: "promotionCss", id: css[1] };
  const image = /^images\/([^/]+)$/.exec(path);
  if (image && IMAGE_NAME_PATTERN.test(image[1])) return { kind: "image", name: image[1] };
  return null;
}

const decoder = new TextDecoder("utf-8", { fatal: true });

/** UTF-8 text with a BOM removed and line endings normalised to `\n`, or null when it is not UTF-8. */
export function decodeText(bytes: Uint8Array): string | null {
  try {
    return decoder.decode(bytes).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  } catch {
    return null;
  }
}

export type YamlResult = { ok: true; value: unknown } | { ok: false; code: "yaml-invalid" | "yaml-alias"; line?: number; detail?: string };

const YAML_NODE_LIMIT = 20_000;

/** The 1-based line a YAML error names, when it names one. */
function yamlErrorLine(error: unknown): number | undefined {
  const { mark } = error as { mark?: { line?: number } };
  return typeof mark?.line === "number" ? mark.line + 1 : undefined;
}

const WIDE_COLON = /^(\s*(?:- )?[A-Za-z][\w-]*)：\s*/;

/**
 * The line whose key has a Chinese keyboard's colon, when that is what broke the YAML. The parser only
 * stumbles on a later line. A block text may hold such a line too, so it counts only if the error goes
 * away or moves on once the colons are half-width.
 */
function wideColonLine(text: string, errorLine: number | undefined): number | undefined {
  if (errorLine === undefined) return undefined;
  const lines = text.split("\n");
  const wide = lines.findLastIndex((line, index) => index < errorLine && WIDE_COLON.test(line));
  if (wide === -1) return undefined;
  try {
    load(lines.map((line) => line.replace(WIDE_COLON, "$1: ")).join("\n"), { schema: CORE_SCHEMA, json: false });
  } catch (error) {
    if ((yamlErrorLine(error) ?? 0) <= errorLine) return undefined;
  }
  return wide + 1;
}

/**
 * YAML under the core schema (no timestamps, merge keys or custom tags). A value reached twice is an
 * alias: refused, since expanding shared nodes is how YAML bombs grow.
 */
export function parseYaml(text: string): YamlResult {
  let value: unknown;
  try {
    value = load(text, { schema: CORE_SCHEMA, json: false });
  } catch (error) {
    const line = yamlErrorLine(error);
    const wide = wideColonLine(text, line);
    if (wide !== undefined) return { ok: false, code: "yaml-invalid", line: wide, detail: "use a half-width colon and a space after the key" };
    const colon = line !== undefined && /^\s*(?:- )?[\w-]+:\s+[^"'\s[{|>].*:\s/.test(text.split("\n")[line - 1] ?? "");
    const { reason } = error as { reason?: string };
    return { ok: false, code: "yaml-invalid", line, detail: colon ? "put quotes around a text that has a colon" : reason };
  }
  const seen = new Set<object>();
  const stack: unknown[] = [value];
  while (stack.length) {
    const current = stack.pop();
    if (current === null || typeof current !== "object") continue;
    if (seen.has(current)) return { ok: false, code: "yaml-alias" };
    seen.add(current);
    if (seen.size > YAML_NODE_LIMIT) return { ok: false, code: "yaml-invalid" };
    stack.push(...Object.values(current));
  }
  return { ok: true, value };
}

export interface Frontmatter {
  data: unknown;
  body: string;
  /** Lines before the body, to add to body line numbers. */
  bodyLineOffset: number;
}

export type FrontmatterResult = { ok: true; value: Frontmatter } | { ok: false; code: "frontmatter-invalid" | "yaml-invalid" | "yaml-alias"; line?: number; detail?: string };

/** A Markdown file that opens with a `---` YAML block. */
export function splitFrontmatter(text: string): FrontmatterResult {
  if (!text.startsWith("---\n")) return { ok: false, code: "frontmatter-invalid", line: 1 };
  const end = text.indexOf("\n---", 3);
  const after = end === -1 ? -1 : end + 4;
  if (end === -1 || (after < text.length && text[after] !== "\n")) return { ok: false, code: "frontmatter-invalid", line: 1 };
  const yaml = parseYaml(text.slice(4, end + 1));
  if (!yaml.ok) return { ok: false, code: yaml.code, line: yaml.line === undefined ? undefined : yaml.line + 1, detail: yaml.detail };
  const bodyStart = Math.min(after + 1, text.length);
  return {
    ok: true,
    value: { data: yaml.value, body: text.slice(bodyStart), bodyLineOffset: text.slice(0, bodyStart).split("\n").length - 1 },
  };
}
