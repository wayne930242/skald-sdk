/**
 * The adventure seed source package (`skald/seed-pack-src/v1`, plan §7). Built-ins in
 * `data/adventure-seeds/<key>/` and uploaded zips share this layout:
 *
 *   pack.yaml                       schema, key, system?, locales, title, summary, licence,
 *                                   derivedFrom?, credits?, sources?, tagLabels
 *   README.md                       (optional notes, kept in the source, not compiled)
 *   <locale>/seeds/NN-<key>.md      frontmatter: key, title, location, faction, theme, system?, source?
 *                                   body: the hook
 *
 * `tagLabels` groups tag ids by category (`location`, `faction`, `theme`), so each id has exactly
 * one category; a seed lists ids per category.
 */
import { z } from "zod";
import { derivedFromSchema, LIBRARY_LOCALES, OUTGOING_LICENCES, type LibraryLocale } from "@skald/sheet-sdk/modules/library/licensing";
import { idSchema } from "../blocks-schema";
import { SEED_KEY_PATTERN, SEED_LIMITS, SEED_PACK_SOURCE_SCHEMA, SEED_TAG_CATEGORIES } from "./document";

const unique = <T>(values: T[]) => new Set(values).size === values.length;
const localeRecord = <T extends z.ZodType>(value: T) => z.partialRecord(z.enum(LIBRARY_LOCALES), value);

export const SEED_PACK_MANIFEST_PATH = "pack.yaml";

export const seedPackManifestSchema = z.strictObject({
  schema: z.literal(SEED_PACK_SOURCE_SCHEMA),
  /** Built-ins only; an upload's identity is its Library item. */
  key: idSchema.optional(),
  system: idSchema.optional(),
  defaultLocale: z.enum(LIBRARY_LOCALES),
  locales: z.array(z.enum(LIBRARY_LOCALES)).min(1).refine(unique, "duplicate locale"),
  title: localeRecord(z.string().trim().min(1).max(120)),
  summary: localeRecord(z.string().trim().max(1000)),
  licence: z.enum(OUTGOING_LICENCES),
  derivedFrom: derivedFromSchema.optional(),
  credits: localeRecord(z.array(z.string().trim().min(1).max(300)).max(50)).optional(),
  /** Pinned inputs of a translation, such as the source PDF's hash. */
  sources: z.array(z.strictObject({ file: z.string().min(1).max(200), sha256: z.string().regex(/^[0-9a-f]{64}$/) })).max(20).optional(),
  /** Category → tag id → label per locale. Categories are checked by the compiler. */
  tagLabels: z.record(z.string().max(64), z.record(z.string().max(64), localeRecord(z.string().trim().min(1).max(SEED_LIMITS.tagLabelChars)))).optional(),
});
export type SeedPackManifest = z.infer<typeof seedPackManifestSchema>;

const tagList = z.array(idSchema).max(SEED_LIMITS.tagsPerCategory);

export const SEED_FRONTMATTER_KEYS = ["key", "title", ...SEED_TAG_CATEGORIES, "system", "source"] as const;

export const seedFrontmatterSchema = z.strictObject({
  key: z.string().max(100).regex(SEED_KEY_PATTERN),
  title: z.string().trim().min(1).max(SEED_LIMITS.titleChars),
  location: tagList.optional(),
  faction: tagList.optional(),
  theme: tagList.optional(),
  /** Defaults to the pack's. */
  system: idSchema.optional(),
  source: z.string().trim().min(1).max(SEED_LIMITS.sourceNoteChars).optional(),
});
export type SeedFrontmatter = z.infer<typeof seedFrontmatterSchema>;

export type SeedPackFile =
  | { kind: "manifest" }
  | { kind: "readme" }
  | { kind: "seed"; locale: LibraryLocale; order: string; key: string };

const SEED_FILE = new RegExp(`^(${LIBRARY_LOCALES.join("|")})/seeds/(\\d{2,3})-([a-z0-9.-]+)\\.md$`);

/** Where a path sits in the seed pack layout, or null when the package has no such place. */
export function classifySeedPackPath(path: string): SeedPackFile | null {
  if (path === SEED_PACK_MANIFEST_PATH) return { kind: "manifest" };
  if (path === "README.md") return { kind: "readme" };
  const seed = SEED_FILE.exec(path);
  if (seed && SEED_KEY_PATTERN.test(seed[3])) return { kind: "seed", locale: seed[1] as LibraryLocale, order: seed[2], key: seed[3] };
  return null;
}
