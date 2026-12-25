import { loadEnglishIndex, loadLocalizedIndex } from "./load-corpus";

/**
 * The lazy creature and magic item indexes (plan T2b §2.6, §2.8) and the creature filters the
 * monster browser and the bestiary share. Pure: no React, so the server's bestiary check reads it too.
 */

/** A lazy index: what the monster browser, the item tab, refLists and the bestiary list. */
export type IndexName = "creature" | "item-magic";

export interface IndexRow {
  id: string;
  /** Name in the viewer's locale, English where it has none. */
  name: string;
  english: string;
  row: Record<string, unknown>;
}

/** Challenge ratings low to high, as the CR filter offers them. */
export const CR_STEPS = ["0", "1/8", "1/4", "1/2", ...Array.from({ length: 30 }, (_, index) => String(index + 1))];
/** Size codes small to large. */
export const SIZES = ["T", "S", "M", "L", "H", "G"];

const loaded = new Map<string, Promise<IndexRow[]>>();

/** The rows of a lazy index in `locale`, loaded once per index and locale. */
export function loadIndexRows(index: IndexName, locale: string): Promise<IndexRow[]> {
  const key = `${index}:${locale}`;
  let found = loaded.get(key);
  if (!found) {
    const pending = Promise.all([loadEnglishIndex(index), loadLocalizedIndex(locale, index)]).then(([english, localized]) =>
      Object.entries(english ?? {}).map(([id, row]) => {
        const englishName = typeof row.name === "string" ? row.name : id;
        const local = localized?.[id]?.name;
        return { id, name: typeof local === "string" && local ? local : englishName, english: englishName, row };
      }),
    );
    found = pending;
    loaded.set(key, pending);
    pending.catch(() => {
      if (loaded.get(key) === pending) loaded.delete(key);
    });
  }
  return found;
}

/** A creature's CR as a number for comparisons (`"1/4"` → 0.25); null for none. */
export function crValue(cr: unknown): number | null {
  if (typeof cr === "number") return cr;
  if (typeof cr !== "string" || !cr) return null;
  const [top, bottom] = cr.split("/");
  const value = bottom ? Number(top) / Number(bottom) : Number(top);
  return Number.isFinite(value) ? value : null;
}

/** A creature's types: a plain type, a list, `{type}` or `{type: {choose}}`. */
export function typesOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (value && typeof value === "object") {
    const base = (value as { type?: unknown }).type;
    if (typeof base === "string") return [base];
    const choose = (base as { choose?: unknown } | undefined)?.choose;
    return Array.isArray(choose) ? choose.filter((item): item is string => typeof item === "string") : [];
  }
  return [];
}
