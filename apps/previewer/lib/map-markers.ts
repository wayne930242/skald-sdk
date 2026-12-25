import { lstatSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { scenarioMarkers, type ScenarioMarker } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import { isMap, isScalar, isSeq, parseDocument, type Document, type Scalar, type YAMLMap, type YAMLSeq } from "yaml";
import { withLineEnds, YAML_READ, YAML_STYLE } from "./yaml-text";

export type MarkersSaved = { ok: true; text: string } | { ok: false; reason: "unreadable" | "no-map" | "changed" };

const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** One marker as an author would write it: its place and each language on a line of their own. */
function markerNode(document: Document, marker: ScenarioMarker): YAMLMap {
  const node = document.createNode(plain(marker)) as YAMLMap;
  const flow = (value: unknown) => { if (isMap(value) || isSeq(value)) value.flow = true; };
  flow(node.get("at"));
  const locales = node.get("locales");
  if (isMap(locales)) for (const { value } of locales.items) flow(value);
  return node;
}

/** Writes only the values that changed into `kept`, so that the comments beside the others stay. */
function update(kept: YAMLMap, next: YAMLMap, before: Record<string, unknown>, after: Record<string, unknown>): void {
  for (const field of Object.keys(before)) if (!(field in after)) kept.delete(field);
  for (const [field, value] of Object.entries(after)) {
    const old = before[field];
    if (isDeepStrictEqual(old, value)) continue;
    const node = kept.get(field, true) as unknown;
    if (isMap(node)) update(node, next.get(field, true) as unknown as YAMLMap, old as Record<string, unknown>, value as Record<string, unknown>);
    else if (isSeq(node) && Array.isArray(value) && node.items.length === value.length && node.items.every(isScalar)) {
      node.items.forEach((item, index) => { if ((item as Scalar).value !== value[index]) (item as Scalar).value = value[index]; });
    } else if (isScalar(node)) node.value = value;
    else kept.set(field, next.get(field, true));
  }
}

/** The `markers` part alone, from its present text when it has one, so that comments inside it stay. */
function markersText(present: string, markers: readonly ScenarioMarker[]): string {
  const document = parseDocument(present || "markers: []", YAML_READ);
  const list = document.get("markers") as YAMLSeq;
  const nodes = list.items;
  list.flow = false;
  list.items = markers.map((marker) => {
    const next = markerNode(document, marker);
    const kept = nodes.find((node) => isMap(node) && node.get("key") === marker.key) as YAMLMap | undefined;
    if (!kept) return next;
    update(kept, next, kept.toJS(document) as Record<string, unknown>, plain(marker) as Record<string, unknown>);
    return kept;
  });
  return document.toString(YAML_STYLE).trimEnd().replace(/^( *(?:- )?at:) \[ ([\d.]+, [\d.]+) \](?=$| +#)/gm, "$1 [$2]");
}

const indented = (block: string, column: number) => block.replace(/\n(?=.)/g, `\n${" ".repeat(column)}`);

/**
 * `scenario.yaml` with other markers on one map: the rest of the file stays letter for letter. `was` is what the page
 * started from. When the file says something else by now, nothing is written over it.
 */
export function withMarkers(source: string, map: string, was: readonly ScenarioMarker[], markers: readonly ScenarioMarker[]): MarkersSaved {
  const text = source.replaceAll("\r\n", "\n");
  const document = parseDocument(text);
  if (document.errors.length) return { ok: false, reason: "unreadable" };
  const inventory = document.get("inventory");
  const item = isSeq(inventory) ? inventory.items.find((entry) => isMap(entry) && entry.get("kind") === "map" && entry.get("key") === map) : undefined;
  if (!isMap(item) || !item.range) return { ok: false, reason: "no-map" };
  const pair = item.items.find(({ key }) => isScalar(key) && key.value === "markers");
  const present = pair && (item.toJS(document) as { markers: unknown }).markers;
  if (!isDeepStrictEqual(present ?? [], plain(was))) return { ok: false, reason: "changed" };
  const column = (at: number) => at - (text.lastIndexOf("\n", at - 1) + 1);
  /** The end of what is written up to `at`, without the blank lines and comments that follow it. */
  const written = (at: number) => text.slice(0, at).trimEnd().length;
  const put = (from: number, to: number, block: string): MarkersSaved => {
    return { ok: true, text: withLineEnds(source, text.slice(0, from) + block + text.slice(to)) };
  };

  if (isDeepStrictEqual(plain(was), plain(markers))) return { ok: true, text: source };
  if (item.flow && isSeq(inventory) && inventory.flow) {
    // The whole list is between brackets, so the markers must be too.
    const [from, end] = item.range;
    const own = parseDocument(text.slice(from, end), YAML_READ);
    const entry = own.contents as YAMLMap;
    if (markers.length) entry.set("markers", own.createNode(plain(markers)));
    else entry.delete("markers");
    return put(from, end, own.toString(YAML_STYLE).trimEnd());
  }
  if (item.flow) {
    // A map on one line has no room for a list: this entry alone is written out.
    const [from, end] = item.range;
    const own = parseDocument(text.slice(from, end), YAML_READ);
    const entry = own.contents as YAMLMap;
    const before = pair ? `markers: ${JSON.stringify(present)}` : "";
    entry.delete("markers");
    entry.flow = false;
    const block = own.toString(YAML_STYLE).trimEnd() + (markers.length ? `\n${markersText(before, markers)}` : "");
    return put(from, end, indented(block, column(from)));
  }
  const first = (item.items[0].key as Scalar).range![0];
  if (!pair) {
    const last = written(item.range[1]);
    const line = text.indexOf("\n", last);
    const at = line === -1 ? text.length : line;
    return put(at, at, indented(`\n${markersText("", markers)}`, column(first)));
  }
  const from = (pair.key as Scalar).range![0];
  const to = written((pair.value as YAMLSeq).range![1]);
  if (markers.length) {
    const margin = column(from);
    const own = text.slice(from, to).replaceAll(`\n${" ".repeat(margin)}`, "\n");
    return put(from, to, indented(markersText(own, markers), margin));
  }
  // The whole of its lines, or what stands after the dash when it is the entry's first.
  if (from === first) return put(from, text.length - text.slice(to).trimStart().length, "");
  const line = text.indexOf("\n", to);
  return put(text.lastIndexOf("\n", from - 1), line === -1 ? text.length : line, "");
}

/** The markers a page sent, or null when they are not what a scenario takes. */
export function readMarkers(value: unknown): ScenarioMarker[] | null {
  const { data } = scenarioMarkers.safeParse(value);
  return data && new Set(data.map(({ key }) => key)).size === data.length ? data : null;
}

/** Whether only that map's markers differ between the two files. */
function onlyMarkersChanged(before: string, after: string, map: string, markers: readonly ScenarioMarker[]): boolean {
  if (parseDocument(after).errors.length) return false;
  const parts = (text: string) => {
    const manifest = parseDocument(text).toJS() as { inventory: { kind: string; key: string; markers?: unknown }[] };
    const item = manifest.inventory.find(({ kind, key }) => kind === "map" && key === map)!;
    const { markers: marked = [] } = item;
    delete item.markers;
    return { manifest, marked };
  };
  const next = parts(after);
  return isDeepStrictEqual(next.marked, plain(markers)) && isDeepStrictEqual(next.manifest, parts(before).manifest);
}

export function saveMarkers(folder: string, map: string, was: readonly ScenarioMarker[], markers: readonly ScenarioMarker[]): MarkersSaved {
  const file = join(folder, "scenario.yaml");
  if (!lstatSync(file).isFile()) return { ok: false, reason: "unreadable" };
  const present = readFileSync(file, "utf8");
  const saved = withMarkers(present, map, was, markers);
  if (saved.ok) {
    if (!onlyMarkersChanged(present, saved.text, map, markers)) return { ok: false, reason: "unreadable" };
    // Whole or not at all; the folder's reader skips a hidden name.
    const draft = join(folder, ".scenario.yaml.saving");
    writeFileSync(draft, saved.text);
    renameSync(draft, file);
  }
  return saved;
}
