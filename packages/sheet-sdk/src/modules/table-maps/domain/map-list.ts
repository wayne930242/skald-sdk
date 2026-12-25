/**
 * The maps a 地圖 tab offers (ADR 0023 §多張地圖, §預設地圖不必先建立): the table's maps the caller
 * sees, in the server's order, then every source the caller reads that the table has no map for
 * yet (shown at once, without a row; the first GM write sends `map.ensure`), except the sources
 * whose table map the GM made GM-only (`hidden`, a non-GM's view only). A map of an
 * extension the caller does not read is locked; a map whose source the caller's host no longer
 * lists (a source renamed or retired) is kept as missing, with its data untouched. A GM's uploaded
 * map is its own entry, in the server's order. A source keeps
 * its key when the table's map for it is created, so a selection survives the first write.
 */
import type { MapSourceRef, TableMapSourceSummary } from "@skald/sheet-sdk/modules/systems/domain/table-map-sources";
import { isMapSourceRef, mapSourceKey } from "./source-ref";
import type { OpenTableMap, TableMapRow } from "./view";

export type TableMapEntry =
  /** A table map (row) whose source the caller reads. */
  | { readonly kind: "table"; readonly key: string; readonly ref: MapSourceRef; readonly map: OpenTableMap }
  /** A source without a row at this table yet. */
  | { readonly kind: "source"; readonly key: string; readonly ref: MapSourceRef }
  /** A GM-uploaded map: its image and places come with the row. */
  | { readonly kind: "custom"; readonly key: string; readonly map: OpenTableMap }
  /** A map of an extension the caller does not read. */
  | { readonly kind: "locked"; readonly key: string }
  /** A table map whose source is not among the caller's sources (or a kind not served yet). */
  | { readonly kind: "missing"; readonly key: string; readonly map: OpenTableMap };

export function rowRef(map: OpenTableMap): MapSourceRef | null {
  if (map.origin === "custom" || !map.sourceOwner || !map.sourceMap) return null;
  return { origin: map.origin, owner: map.sourceOwner, map: map.sourceMap };
}

export function tableMapEntries(
  rows: readonly TableMapRow[],
  sources: readonly TableMapSourceSummary[],
  hidden: readonly MapSourceRef[] = [],
  includeArchived = false,
): TableMapEntry[] {
  // Custom sources are represented only by their visible row, never as an uncreated map.
  const listed = new Map(sources.filter(({ ref }) => ref.origin !== "custom").map((source) => [mapSourceKey(source.ref), source.ref]));
  const used = new Set<string>(hidden.map(mapSourceKey));
  const entries: TableMapEntry[] = rows.map((row): TableMapEntry => {
    if (row.locked) return { kind: "locked", key: `row:${row.id}` };
    if (row.origin === "custom") return row.custom ? { kind: "custom", key: `custom:${row.id}`, map: row } : { kind: "missing", key: `row:${row.id}`, map: row };
    const ref = rowRef(row);
    const sourceKey = ref ? mapSourceKey(ref) : null;
    const known = sourceKey ? listed.get(sourceKey) : undefined;
    // A shared map is never listed (any table may add one): its row alone names it.
    const found = known ?? (ref?.origin === "shared" && isMapSourceRef(ref) ? ref : undefined);
    if (!found || !sourceKey) return { kind: "missing", key: `row:${row.id}`, map: row };
    used.add(sourceKey);
    return { kind: "table", key: `source:${sourceKey}`, ref: found, map: row };
  });
  for (const [sourceKey, ref] of listed) {
    if (!used.has(sourceKey)) entries.push({ kind: "source", key: `source:${sourceKey}`, ref });
  }
  // Suppress the row *after* consuming its source, so it cannot reappear as an unsaved map.
  return includeArchived ? entries : entries.filter((entry) => !("map" in entry && entry.map.archivedAt));
}
