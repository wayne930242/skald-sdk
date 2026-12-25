import { z } from "zod";
import { CR_STEPS, crValue, loadIndexRows, SIZES, typesOf } from "../reference/creature-index";
import { DND_SRD_CATALOG_ID } from "./domain/creature";

interface CatalogLabels {
  label: string;
  cr: string;
  type: string;
  size: string;
  summary: string;
  attribution: string;
}

interface StatBlockLabels {
  type: Record<string, string>;
  size: Record<string, string>;
}

const zh = (locale: string) => locale === "zh-TW";

function loadLabels(locale: string): Promise<CatalogLabels> {
  return (zh(locale)
    ? import("@skald/system-dnd5e/data/dnd5e-2024/messages/play/zh-TW.json")
    : import("@skald/system-dnd5e/data/dnd5e-2024/messages/play/en.json")
  ).then((module) => (module.default as unknown as { creature: { catalog: CatalogLabels } }).creature.catalog);
}

function loadStatBlockLabels(locale: string): Promise<StatBlockLabels> {
  return (zh(locale)
    ? import("@skald/system-dnd5e/data/dnd5e-2024/messages/reference/zh-TW.json")
    : import("@skald/system-dnd5e/data/dnd5e-2024/messages/reference/en.json")
  ).then((module) => (module.default as unknown as { referenceUi: { statBlock: StatBlockLabels } }).referenceUi.statBlock);
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
}

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);
const text = z.string().min(1).max(200);

/** The bestiary document the D&D card checks before the bestiary lists it. */
export const dndBestiarySchema = z.strictObject({
  version: z.literal(1),
  id: z.literal(DND_SRD_CATALOG_ID),
  label: text,
  attribution: z.string().min(1).max(400),
  facets: z.array(z.strictObject({
    id,
    label: text,
    kind: z.enum(["max", "oneOf"]),
    values: z.array(z.strictObject({ value: z.string().min(1).max(40), label: text })).max(64),
  })).max(4),
  entries: z.array(z.strictObject({
    id,
    name: text,
    altName: text.optional(),
    summary: z.string().max(200),
    facets: z.record(z.string(), z.array(z.string().max(40)).max(8)),
  })).min(1).max(1000),
});
export type DndBestiary = z.infer<typeof dndBestiarySchema>;

export function parseDndBestiary(raw: unknown): DndBestiary {
  const catalog = dndBestiarySchema.parse(raw);
  const ids = catalog.entries.map((entry) => entry.id);
  if (new Set(ids).size !== ids.length) throw new Error("duplicate-entry");
  return catalog;
}

/**
 * The SRD 5.2.1 creatures as a bestiary in `locale`, from the lazy creature index the monster
 * browser reads: names in the reader's language with the English one for search, CR, type and
 * size facets, sorted by CR then name.
 */
export async function loadDndBestiary(locale: string): Promise<DndBestiary> {
  const [rows, labels, statBlock] = await Promise.all([loadIndexRows("creature", locale), loadLabels(locale), loadStatBlockLabels(locale)]);
  const typeLabel = (value: string) => statBlock.type[value] ?? value;
  const sizeLabel = (value: string) => statBlock.size[value] ?? value;
  const entries = rows
    .filter((row) => row.row.srd52 !== false)
    .map(({ id: entryId, name, english, row }) => {
      const cr = typeof row.cr === "string" ? row.cr : "";
      const types = typesOf(row.type);
      const sizes = Array.isArray(row.size) ? row.size.filter((size): size is string => typeof size === "string") : [];
      const summary = cr
        ? fill(labels.summary, { cr, size: sizes.map(sizeLabel).join("／"), type: types.map(typeLabel).join("／") })
        : types.map(typeLabel).join("／");
      return {
        id: entryId,
        name,
        ...(english !== name && { altName: english }),
        summary,
        facets: { cr: cr ? [cr] : [], type: types, size: sizes },
      };
    })
    .sort((a, b) => (crValue(a.facets.cr[0]) ?? -1) - (crValue(b.facets.cr[0]) ?? -1) || a.name.localeCompare(b.name, locale));
  const types = [...new Set(entries.flatMap((entry) => entry.facets.type))].sort();
  return {
    version: 1,
    id: DND_SRD_CATALOG_ID,
    label: labels.label,
    attribution: labels.attribution,
    facets: [
      { id: "cr", label: labels.cr, kind: "max", values: CR_STEPS.map((value) => ({ value, label: value })) },
      { id: "type", label: labels.type, kind: "oneOf", values: types.map((value) => ({ value, label: typeLabel(value) })) },
      { id: "size", label: labels.size, kind: "oneOf", values: SIZES.map((value) => ({ value, label: sizeLabel(value) })) },
    ],
    entries,
  };
}
