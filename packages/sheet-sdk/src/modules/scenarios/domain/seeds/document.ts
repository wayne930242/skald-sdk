/**
 * The compiled adventure seed pack (`skald/adventure-seeds/v1`, plan §7), stored as a Library
 * Version's payload of kind `adventure_seeds`, and its strict schema. Hooks use a subset of the
 * scenario block set: paragraphs and lists of text, emphasis, strong and external links. The
 * schema runs again on every read, so a payload written past the upload route cannot carry other
 * markup.
 */
import { z } from "zod";
import { LIBRARY_LOCALES, type LibraryLocale } from "@skald/sheet-sdk/modules/library/licensing";
import { exceedsDepth, hasProtoKey, idSchema, isNormalizedExternalUrl } from "../schema-values";
import type { Block, ScenarioIssue, ScenarioIssueCode } from "../document";

export const SEED_PACK_SCHEMA = "skald/adventure-seeds/v1";
export const SEED_PACK_SOURCE_SCHEMA = "skald/seed-pack-src/v1";

export const SEED_TAG_CATEGORIES = ["location", "faction", "theme"] as const;
export type SeedTagCategory = (typeof SEED_TAG_CATEGORIES)[number];

export const SEED_LIMITS = {
  seeds: 200,
  /** Tag ids across the pack's categories. */
  tagIds: 200,
  /** Tags one seed lists in one category, repeats included. */
  tagsPerCategory: 40,
  /** A hook's plain text, per locale. */
  hookChars: 6000,
  titleChars: 200,
  tagLabelChars: 60,
  sourceNoteChars: 200,
  /** One seed's Markdown file, in UTF-8 bytes. */
  seedFileBytes: 32 * 1024,
  /** pack.yaml, in UTF-8 bytes. */
  manifestBytes: 256 * 1024,
  /** The package's text files together, in UTF-8 bytes. */
  sourceBytes: 1.5 * 1024 * 1024,
  /** The compiled document as JSON, in UTF-8 bytes (LIBRARY_PAYLOAD_CAPS.adventure_seeds). */
  payloadBytes: 1024 * 1024,
  /** Block nesting depth of a hook, as the shared Markdown pre-scan caps it. */
  blockDepth: 32,
} as const;

/** A seed key: kebab case, optionally qualified once with a dot (`firewall.precious-tensions`). */
export const SEED_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
export const seedKeySchema = z.string().max(100).regex(SEED_KEY_PATTERN);

export type SeedTags = Record<SeedTagCategory, string[]>;

export interface AdventureSeedText {
  title: string;
  hook: Block[];
  /** A per-seed note such as 「原書 p. 14」; the licence and attribution are the pack's. */
  source?: string;
  /** Plain text of title and hook, for the search index. */
  searchText: string;
}

export interface AdventureSeed {
  /** Stable across versions; the seed's id outside the pack is `<item_id>:<key>`. */
  key: string;
  /** The seed's own system, else the pack's, else null (any system). */
  system: string | null;
  /** Tag ids in source order, repeats kept. Each id belongs to one category. */
  tags: SeedTags;
  locales: Partial<Record<LibraryLocale, AdventureSeedText>>;
}

export interface SeedPackLocaleText {
  title: string;
  summary: string;
  credits: string[];
}

export interface AdventureSeedsDocument {
  schema: typeof SEED_PACK_SCHEMA;
  system: string | null;
  defaultLocale: LibraryLocale;
  locales: Partial<Record<LibraryLocale, SeedPackLocaleText>>;
  /** Tag id → label per locale. */
  tagLabels: Record<string, Partial<Record<LibraryLocale, string>>>;
  /** In source order. */
  seeds: AdventureSeed[];
}

/** A validated pack has the same locales for its heading, hooks and tag labels. */
export function localizeSeedPack(document: AdventureSeedsDocument, preferred: LibraryLocale) {
  const locale = document.locales[preferred] ? preferred : document.defaultLocale;
  const tagLabels = Object.fromEntries(Object.entries(document.tagLabels).map(([id, labels]) => [id, labels[locale] ?? id]));
  return {
    locale, pack: document.locales[locale]!,
    seeds: document.seeds.map(({ key, tags, locales }) => {
      const { title, hook, source } = locales[locale]!;
      return { key, title, hook, source: source ?? null, tags, tagLabels };
    }),
  };
}

export type SeedPackIssueCode = ScenarioIssueCode;
export type SeedPackIssue = ScenarioIssue;

function inlineText(blocks: Block[]): string {
  return blocks.map((block) => {
    if (block.type === "text") return block.value;
    if (block.type === "break") return "\n";
    if (block.type === "external") {
      const label = inlineText(block.children);
      return label === block.url ? label : `${label} <${block.url}>`;
    }
    return "children" in block ? inlineText(block.children) : "";
  }).join("");
}

function flowText(blocks: Block[], indent: string): string[] {
  const out: string[] = [];
  for (const block of blocks) {
    if (block.type === "list") {
      const items = block.children.map((item, index) => {
        const marker = block.ordered ? `${block.start + index}. ` : "- ";
        const lines = flowText(item.type === "listItem" ? item.children : [item], `${indent}${" ".repeat(marker.length)}`).join("\n").split("\n");
        return [`${indent}${marker}${lines[0].trimStart()}`, ...lines.slice(1)].join("\n");
      });
      out.push(items.join("\n"));
    } else if (block.type === "paragraph") {
      out.push(inlineText(block.children).split("\n").map((line) => `${indent}${line}`).join("\n"));
    } else {
      out.push(`${indent}${inlineText([block])}`);
    }
  }
  return out;
}

/** A hook as plain text: paragraphs apart by a blank line, list items as `- ` or `1. ` lines. */
export function hookPlainText(hook: Block[]): string {
  const parts: string[] = [];
  for (const block of hook) {
    const text = flowText([block], "").join("\n");
    parts.push(text);
  }
  return parts.join("\n\n").trim();
}

// Characters that could start markup anywhere in a line; `&` would start an entity reference.
const MARKDOWN_PUNCTUATION = /[\\`*_[\]<>#|~&!]/g;

function markdownText(value: string): string {
  return value.replace(MARKDOWN_PUNCTUATION, (char) => `\\${char}`);
}

/** Escapes what would open a block at a line's start: a list marker, a thematic or setext line. */
function markdownLineStart(line: string): string {
  return line.replace(/^([-+=])/, "\\$1").replace(/^(\d+)([.)])/, "$1\\$2");
}

function markdownDestination(url: string): string {
  return /[\s()<>]/.test(url) ? `<${url}>` : url;
}

function inlineMarkdown(blocks: Block[]): string {
  return blocks.map((block) => {
    switch (block.type) {
      case "text":
        return markdownText(block.value);
      case "break":
        return "\\\n";
      case "strong":
        return `**${inlineMarkdown(block.children)}**`;
      case "emphasis":
        return `*${inlineMarkdown(block.children)}*`;
      case "external":
        return `[${inlineMarkdown(block.children)}](${markdownDestination(block.url)})`;
      default:
        return "children" in block ? inlineMarkdown(block.children) : "";
    }
  }).join("");
}

const indentLines = (text: string, indent: string) => text.split("\n").map((line) => (line ? `${indent}${line}` : line)).join("\n");

function flowMarkdown(blocks: Block[]): string {
  const out: string[] = [];
  let previous: Block | undefined;
  let alternate = false;
  for (const block of blocks) {
    if (block.type === "list") {
      // Two lists in a row with the same marker would merge into one: alternate the marker.
      alternate = previous?.type === "list" && previous.ordered === block.ordered ? !alternate : false;
      const items = block.children.map((item, index) => {
        const marker = block.ordered ? `${block.start + index}${alternate ? ")" : "."} ` : alternate ? "* " : "- ";
        const body = flowMarkdown(item.type === "listItem" ? item.children : [item]);
        return `${marker}${indentLines(body, " ".repeat(marker.length)).trimStart()}`;
      });
      out.push(items.join("\n"));
    } else if (block.type === "paragraph") {
      out.push(inlineMarkdown(block.children).split("\n").map(markdownLineStart).join("\n"));
    } else {
      out.push(markdownLineStart(inlineMarkdown([block])));
    }
    previous = block;
  }
  return out.join("\n\n");
}

/**
 * A hook as Markdown that parses back to the same blocks: strong, emphasis, links, line breaks and
 * lists kept, text escaped so it can open no other markup.
 */
export function hookMarkdown(hook: Block[]): string {
  return flowMarkdown(hook);
}

// A hook's tree has fixed places: paragraphs and lists at the top and inside list items, list items
// only in lists, inline nodes only in paragraphs and inline containers. Containers are non-empty.
const inlineBlock: z.ZodType<Block> = z.lazy(() => {
  const children = z.array(inlineBlock).min(1).max(2000);
  return z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("text"), value: z.string().min(1).max(SEED_LIMITS.hookChars) }),
    z.strictObject({ type: z.literal("break") }),
    z.strictObject({ type: z.literal("strong"), children }),
    z.strictObject({ type: z.literal("emphasis"), children }),
    z.strictObject({ type: z.literal("external"), url: z.string().refine(isNormalizedExternalUrl, "unsafe url"), children }),
  ]) as z.ZodType<Block>;
});

const flowBlock: z.ZodType<Block> = z.lazy(() => z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("paragraph"), children: z.array(inlineBlock).min(1).max(2000) }),
  z.strictObject({
    type: z.literal("list"),
    ordered: z.boolean(),
    start: z.number().int().min(0).max(1_000_000),
    children: z.array(z.strictObject({ type: z.literal("listItem"), children: z.array(flowBlock).min(1).max(2000) })).min(1).max(2000),
  }),
]) as z.ZodType<Block>);

const hookShape = z.array(flowBlock).min(1).max(2000);

const localeRecord = <T extends z.ZodType>(value: T) => z.partialRecord(z.enum(LIBRARY_LOCALES), value);
const tagList = z.array(idSchema).max(SEED_LIMITS.tagsPerCategory);

const documentShape = z.strictObject({
  schema: z.literal(SEED_PACK_SCHEMA),
  system: idSchema.nullable(),
  defaultLocale: z.enum(LIBRARY_LOCALES),
  locales: localeRecord(z.strictObject({
    title: z.string().min(1).max(120),
    summary: z.string().max(1000),
    credits: z.array(z.string().max(300)).max(50),
  })),
  tagLabels: z.record(idSchema, localeRecord(z.string().min(1).max(SEED_LIMITS.tagLabelChars))),
  seeds: z.array(z.strictObject({
    key: seedKeySchema,
    system: idSchema.nullable(),
    tags: z.strictObject({ location: tagList, faction: tagList, theme: tagList }),
    locales: localeRecord(z.strictObject({
      title: z.string().min(1).max(SEED_LIMITS.titleChars),
      hook: hookShape,
      source: z.string().min(1).max(SEED_LIMITS.sourceNoteChars).optional(),
      searchText: z.string().max(SEED_LIMITS.titleChars + SEED_LIMITS.hookChars + 1),
    })),
  })).min(1).max(SEED_LIMITS.seeds),
});

/** Whether a hook's nodes all sit in their places, with no empty paragraph, list, item or inline container. */
export function isWellFormedHook(hook: unknown): boolean {
  try {
    return hookShape.safeParse(hook).success;
  } catch {
    return false;
  }
}

/** The search text the compiler writes: the title, a line break, then the hook as plain text. */
export const seedSearchText = (title: string, hook: Block[]) => `${title}\n${hookPlainText(hook)}`;

export type ParseSeedPackResult = { ok: true; document: AdventureSeedsDocument } | { ok: false; issues: string[] };

/** The reader-side check of a stored `skald/adventure-seeds/v1` payload. */
export function parseAdventureSeedsDocument(raw: unknown): ParseSeedPackResult {
  if (exceedsDepth(raw, SEED_LIMITS.blockDepth * 2 + 20)) return { ok: false, issues: ["nested too deep"] };
  if (hasProtoKey(raw)) return { ok: false, issues: ["__proto__ key"] };
  let bytes: number;
  try {
    bytes = new TextEncoder().encode(JSON.stringify(raw)).length;
  } catch {
    return { ok: false, issues: ["unreadable"] };
  }
  if (bytes > SEED_LIMITS.payloadBytes) return { ok: false, issues: [`too large: ${bytes} bytes`] };
  let parsed: ReturnType<typeof documentShape.safeParse>;
  try {
    parsed = documentShape.safeParse(raw);
  } catch {
    return { ok: false, issues: ["unreadable"] };
  }
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.slice(0, 20).map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
  }
  const document = parsed.data as AdventureSeedsDocument;
  const issues: string[] = [];
  const locales = Object.keys(document.locales);
  if (!document.locales[document.defaultLocale]) issues.push(`default locale ${document.defaultLocale} missing`);
  if (Object.keys(document.tagLabels).length > SEED_LIMITS.tagIds) issues.push("too many tags");
  for (const [id, labels] of Object.entries(document.tagLabels)) {
    if (locales.some((locale) => !Object.hasOwn(labels, locale))) issues.push(`tag ${id}: missing a locale`);
  }
  const keys = new Set<string>();
  const categoryOf = new Map<string, SeedTagCategory>();
  for (const seed of document.seeds) {
    if (keys.has(seed.key)) issues.push(`duplicate seed ${seed.key}`);
    keys.add(seed.key);
    const seedLocales = Object.keys(seed.locales);
    if (seedLocales.length !== locales.length || locales.some((locale) => !seedLocales.includes(locale))) issues.push(`${seed.key}: locales`);
    for (const category of SEED_TAG_CATEGORIES) {
      for (const tag of seed.tags[category]) {
        if (!Object.hasOwn(document.tagLabels, tag)) issues.push(`${seed.key}: unknown tag ${tag}`);
        const seen = categoryOf.get(tag);
        if (seen && seen !== category) issues.push(`${seed.key}: tag ${tag} in ${seen} and ${category}`);
        categoryOf.set(tag, category);
      }
    }
    for (const [locale, text] of Object.entries(seed.locales)) {
      if (!text) continue;
      const plain = hookPlainText(text.hook);
      if (plain.length === 0) issues.push(`${seed.key}/${locale}: empty hook`);
      if (plain.length > SEED_LIMITS.hookChars) issues.push(`${seed.key}/${locale}: hook too long`);
      if (text.searchText !== seedSearchText(text.title, text.hook)) issues.push(`${seed.key}/${locale}: searchText does not match title and hook`);
    }
  }
  return issues.length ? { ok: false, issues: issues.slice(0, 20) } : { ok: true, document };
}
