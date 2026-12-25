import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { ScenarioImportItem } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import { scenarioManifestSchema } from "@skald/sheet-sdk/modules/scenarios/domain/source";
import { isMap, isScalar, isSeq, parseDocument, stringify, visit, type Document, type Scalar } from "yaml";
import { withLineEnds, YAML_READ, YAML_STYLE as STYLE } from "./yaml-text";

export type Added = { ok: true } | { ok: false; reason: "invalid" | "taken" | "unreadable" };
type Text = { ok: true; text: string } | Extract<Added, { ok: false }>;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const refuse = (reason: Extract<Added, { ok: false }>["reason"]) => ({ ok: false, reason }) as const;
const indented = (block: string, column: number) => block.replace(/\n(?=.)/g, `\n${" ".repeat(column)}`);
const locales = (manifest: unknown) => (manifest as { locales?: unknown } | null)?.locales;

/** The list with short groups on one line, as an author would write them. */
function listText(document: Document): string {
  visit(document, {
    Map(_, node, path) {
      if (path.length < 3) return;
      const short = node.items.every(({ value }) => isScalar(value) && !String(value.value).includes("\n"));
      if (short && JSON.stringify(node).length < 90) node.flow = true;
    },
  });
  return document.toString(STYLE).trimEnd();
}

/** `scenario.yaml` with one more entry at the end of its import list. The rest of the file stays letter for letter. */
export function withEntry(source: string, entry: ScenarioImportItem): Text {
  const checked = scenarioManifestSchema.safeParse({ inventory: [entry] });
  if (checked.error?.issues.some(({ path }) => path[0] === "inventory")) return refuse("invalid");
  const text = source.replaceAll("\r\n", "\n");
  const document = parseDocument(text);
  const root = document.contents;
  if (document.errors.length || !isMap(root) || root.flow) return refuse("unreadable");
  const before = document.toJS() as { inventory?: ScenarioImportItem[] | null };
  if ("locales" in entry && !isDeepStrictEqual(Object.keys(entry.locales).sort(), [...locales(before) as string[]].sort())) return refuse("invalid");
  if (before.inventory?.some(({ key }) => key === entry.key)) return refuse("taken");

  const pair = root.items.find(({ key }) => isScalar(key) && key.value === "inventory");
  const list = pair?.value;
  const added = listText(parseDocument(stringify([entry], YAML_READ), YAML_READ));
  let next: string;
  if (!pair) {
    next = `${text.trimEnd()}\ninventory:\n  ${indented(added, 2)}\n`;
  } else if (isSeq(list) && list.items.length && !list.flow) {
    const last = list.items.at(-1) as Scalar;
    const line = text.indexOf("\n", text.slice(0, last.range![1]).trimEnd().length);
    const at = line === -1 ? text.length : line;
    const column = list.range![0] - (text.lastIndexOf("\n", list.range![0] - 1) + 1);
    next = `${text.slice(0, at)}\n${" ".repeat(column)}${indented(added, column)}${text.slice(at) || "\n"}`;
  } else {
    // An empty list, or one between brackets, is written out one entry below the other.
    const start = (pair.key as Scalar).range![1] + 1;
    const end = isSeq(list) ? list.range![1] : start;
    const present = isSeq(list) && list.items.length ? parseDocument(text.slice(list.range![0], end), YAML_READ) : undefined;
    if (present && isSeq(present.contents)) present.contents.flow = false;
    const block = present ? `${present.toString(STYLE).trimEnd()}\n${added}` : added;
    const line = text.indexOf("\n", end);
    const at = line === -1 ? text.length : line;
    // What stood after the list on its line, such as a comment, stays with the field's name.
    next = `${text.slice(0, start)}${text.slice(end, at)}\n  ${indented(block, 2)}${text.slice(at) || "\n"}`;
  }
  const after = parseDocument(next);
  if (after.errors.length || !isDeepStrictEqual(after.toJS(), { ...before, inventory: [...before.inventory ?? [], JSON.parse(JSON.stringify(entry))] })) return refuse("unreadable");
  return { ok: true, text: withLineEnds(source, next) };
}

function readManifest(folder: string): string | null {
  const file = join(folder, "scenario.yaml");
  return lstatSync(file).isFile() ? readFileSync(file, "utf8") : null;
}

export function addEntry(folder: string, entry: ScenarioImportItem): Added {
  const present = readManifest(folder);
  if (present === null) return refuse("unreadable");
  const next = withEntry(present, entry);
  if (!next.ok) return next;
  // Whole or not at all; the folder's reader skips a hidden name.
  const draft = join(folder, ".scenario.yaml.saving");
  writeFileSync(draft, next.text);
  renameSync(draft, join(folder, "scenario.yaml"));
  return { ok: true };
}

export interface NewNpc {
  id: string;
  role: "npc" | "creature";
  locales: Record<string, { name: string; summary?: string; text?: string }>;
}

/** An NPC is a file of its own in each language. */
export function addNpc(folder: string, { id, role, locales: texts }: NewNpc): Added {
  const present = readManifest(folder);
  const languages = present === null ? undefined : locales(parseDocument(present).toJS());
  if (!Array.isArray(languages)) return refuse("unreadable");
  const word = (value: unknown, max: number) => typeof value === "string" && value.trim() !== "" && value.length <= max && !value.includes("\0");
  const valid = typeof id === "string" && id.length <= 64 && ID.test(id) && (role === "npc" || role === "creature") && languages.every((language) => {
    const { name, summary, text } = texts?.[language] ?? {};
    return ["en", "zh-TW"].includes(language) && word(name, 120) && (summary === undefined || word(summary, 500)) && (text === undefined || word(text, 20_000));
  });
  if (!valid) return refuse("invalid");
  const files = languages.map((language: string) => ({ path: join(folder, language, "npcs", `${id}.md`), ...texts[language] }));
  if (files.some(({ path }) => existsSync(path))) return refuse("taken");
  // A link would take the file out of the author's folder.
  const linked = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === false;
  if (files.some(({ path }) => linked(dirname(path)) || linked(dirname(dirname(path))))) return refuse("unreadable");
  const written: string[] = [];
  try {
    for (const { path, name, summary, text = "" } of files) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, `---\n${stringify({ name, role, ...(summary ? { summary } : {}) }, { ...STYLE, ...YAML_READ })}---\n\n${text.trim()}\n`, { flag: "wx" });
      written.push(path);
    }
  } catch {
    // In every language or in none.
    for (const path of written) rmSync(path);
    return refuse("unreadable");
  }
  return { ok: true };
}
