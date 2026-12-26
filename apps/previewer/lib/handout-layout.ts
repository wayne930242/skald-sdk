import { lstatSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { isMap, isScalar, isSeq, parseDocument, type Pair } from "yaml";
import type { HandoutLayout } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import { parseYaml } from "@skald/sheet-sdk/modules/scenarios/domain/source";

const comma = (pair: Pair | undefined) => pair?.srcToken?.start.find((token) => token.type === "comma")?.offset;

/** Edit the scalar itself, not a serialization of its neighbours. Offsets include CRs, so even mixed line ends survive. */
function setField(text: string, handout: string, field: keyof HandoutLayout, next: HandoutLayout[keyof HandoutLayout]): string | null {
  const doc = parseDocument(text, { keepSourceTokens: true });
  const inventory = doc.get("inventory");
  if (doc.errors.length || !isSeq(inventory)) return null;
  const item = inventory.items.find((node) => isMap(node) && node.get("kind") === "handout" && node.get("key") === handout);
  if (!isMap(item) || typeof item.get("image") !== "string") return null;
  const index = item.items.findIndex(({ key }) => isScalar(key) && key.value === field);
  const pair = item.items[index];
  const splice = (from: number, to: number, replacement = "") => text.slice(0, from) + replacement + text.slice(to);
  if (!pair) {
    if (next === undefined) return text;
    const image = item.get("image", true);
    const first = item.items[0].key;
    if (!isScalar(image) || !image.range || !isScalar(first) || !first.range) return null;
    const end = image.range[1];
    if (item.flow) {
      const quoted = first.type === "QUOTE_DOUBLE";
      const entry = quoted ? `${JSON.stringify(field)}: ${JSON.stringify(next)}` : `${field}: ${next}`;
      return splice(end, end, `, ${entry}`);
    }
    const column = first.range[0] - text.lastIndexOf("\n", first.range[0] - 1) - 1;
    const line = text.indexOf("\n", end);
    const at = line < 0 ? text.length : line - Number(text[line - 1] === "\r");
    const newline = (line < 0 ? text.includes("\r\n") : at !== line) ? "\r\n" : "\n";
    return splice(at, at, `${newline}${" ".repeat(column)}${field}: ${next}`);
  }
  const { key, value } = pair;
  if (!isScalar(key) || !key.range || !isScalar(value) || !value.range) return null;
  if (value.value === next) return text;
  const [from, end] = value.range;
  if (next !== undefined) {
    const quote = value.type === "QUOTE_DOUBLE" ? '"' : value.type === "QUOTE_SINGLE" ? "'" : "";
    return splice(from, end, `${quote}${next}${quote}`);
  }
  const start = key.range[0];
  if (item.flow) {
    // Keep any comments between the comma and the key. The first pair has a comma only on its right.
    const before = comma(pair);
    if (before !== undefined) {
      const between = text.slice(before + 1, start);
      return splice(before, end, /^[ \t]*$/.test(between) ? "" : between);
    }
    const after = comma(item.items[1]);
    return after === undefined ? null : splice(start, after + 1, text.slice(end, after));
  }
  const line = text.lastIndexOf("\n", start - 1) + 1;
  const rest = text.slice(end).match(/^[ \t]*(?:\r?\n|$)/)?.[0];
  if (rest !== undefined && !text.slice(line, start).trim()) {
    if (end + rest.length === text.length && !rest.endsWith("\n")) return text.slice(0, line).replace(/\r?\n$/, "");
    return splice(line, end + rest.length);
  }
  // A leading dash or an end-of-line comment still belongs to the author.
  return splice(start, end);
}

/** Verify with the compiler's own YAML reader that only this picture changed. */
export function withLayout(source: string, handout: string, layout: HandoutLayout): string | null {
  const before = parseYaml(source);
  if (!before.ok || !before.value || typeof before.value !== "object" || !("inventory" in before.value) || !Array.isArray(before.value.inventory)) return null;
  const inventory: unknown[] = before.value.inventory;
  const matches = inventory.filter((item): item is Record<string, unknown> => !!item && typeof item === "object"
    && "kind" in item && item.kind === "handout" && "key" in item && item.key === handout);
  if (matches.length !== 1 || typeof matches[0].image !== "string" || !matches[0].image.startsWith("images/")) return null;
  let text = source;
  for (const field of ["imageAlign", "imageWidth"] as const) {
    const edited = setField(text, handout, field, layout[field]);
    if (edited === null) return null;
    text = edited;
    if (layout[field] === undefined) delete matches[0][field];
    else matches[0][field] = layout[field];
  }
  const after = parseYaml(text);
  return after.ok && isDeepStrictEqual(before.value, after.value) ? text : null;
}

/** Compare the whole file, not just the layout. A last good preview may outlive a failed compile. */
export function saveLayout(folder: string, handout: string, was: string, layout: HandoutLayout): boolean {
  const file = join(folder, "scenario.yaml");
  const current = () => lstatSync(file).isFile() && readFileSync(file, "base64") === was;
  if (!current()) return false;
  const source = Buffer.from(was, "base64").toString("utf8");
  const text = withLayout(source, handout, layout);
  if (text === null) return false;
  if (text === source) return true;
  const draft = join(folder, ".scenario.yaml.saving");
  try {
    // One that a killed server left is taken away first, never written through: it may be a link.
    rmSync(draft, { force: true });
    writeFileSync(draft, text, { flag: "wx" });
    if (!current()) return false;
    renameSync(draft, file);
    return true;
  } finally {
    rmSync(draft, { force: true });
  }
}
