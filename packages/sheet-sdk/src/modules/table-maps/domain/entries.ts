/**
 * The entries of a map source (ADR 0023 §地圖來源契約): one file per locale with the text a reader
 * opens for a place. One reading panel shows every System's entries, so their shape is generic:
 * a name, an optional summary, titled sections, notable people and external links. `body`, `summary` and a
 * notable's text use the light Markdown the panel renders (emphasis and code). A System whose
 * own data has richer fields projects them into sections on the server.
 */
import { isPlaceId } from "./places";
import type { MapSourceIssue } from "./source-model";

export interface MapEntrySection {
  readonly title?: string;
  readonly body: string;
}

export interface MapEntryNotable {
  readonly name: string;
  readonly text: string;
  readonly traits?: string;
}

export interface MapEntryLink {
  readonly label: string;
  readonly url: string;
}

interface EntryName {
  readonly id: string;
  readonly name: string;
  /** Translations and alternate spellings, for matching only. */
  readonly aliases?: readonly string[];
}

/** A reading card, not a map target. Parents precede children in the catalogue. */
export interface UnplacedEntry extends EntryName {
  readonly parent?: string;
  readonly body: string;
  readonly source: string;
}

export interface MapEntry extends EntryName {
  readonly summary?: string;
  readonly sections: readonly MapEntrySection[];
  readonly notables?: readonly MapEntryNotable[];
  readonly links?: readonly MapEntryLink[];
}

export interface MapEntries {
  readonly entries: readonly MapEntry[];
  readonly unplaced?: readonly UnplacedEntry[];
}

export interface MapEntriesValidation {
  /** Null when the document is not an entries file at all. */
  readonly entries: MapEntries | null;
  readonly issues: readonly MapSourceIssue[];
}

const LINKS_MAX = 10;
const NAME_MAX = 200;
const TEXT_MAX = 20_000;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.trim() !== "" && value.length <= max;

function aliases(raw: unknown, path: string, issues: MapSourceIssue[]): Pick<EntryName, "aliases"> {
  if (raw === undefined) return {};
  if (Array.isArray(raw) && raw.every(name => text(name, NAME_MAX))) return { aliases: raw };
  issues.push({ path: `${path}/aliases`, code: "invalid_type" });
  return {};
}

function entryLinks(raw: unknown, path: string, issue: (path: string, code: MapSourceIssue["code"]) => void): MapEntryLink[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    issue(path, "invalid_type");
    return undefined;
  }
  if (raw.length > LINKS_MAX) issue(path, "too_many");
  const links: MapEntryLink[] = [];
  raw.slice(0, LINKS_MAX).forEach((link: unknown, index) => {
    const at = `${path}/${index}`;
    if (!isObject(link)) return issue(at, "invalid_type");
    if (!text(link.label, NAME_MAX)) return issue(`${at}/label`, "invalid_type");
    try {
      const url = typeof link.url === "string" ? new URL(link.url) : null;
      if (url?.protocol !== "https:") return issue(`${at}/url`, "invalid_url");
      links.push({ label: link.label, url: url.href });
    } catch {
      issue(`${at}/url`, "invalid_url");
    }
  });
  return links;
}

/**
 * Check an entries document. Never throws: a malformed entry is reported and left out, so the
 * reader still shows the rest.
 */
export function validateMapEntries(raw: unknown): MapEntriesValidation {
  const issues: MapSourceIssue[] = [];
  const issue = (path: string, code: MapSourceIssue["code"]) => issues.push({ path, code });
  if (!isObject(raw) || !Array.isArray(raw.entries)) {
    issue("/entries", "invalid_type");
    return { entries: null, issues };
  }
  for (const key of Object.keys(raw)) if (key !== "entries" && key !== "unplaced") issue(`/${key}`, "unknown_property");
  const seen = new Set<string>();
  const entries: MapEntry[] = [];
  raw.entries.forEach((item: unknown, index: number) => {
    const at = `/entries/${index}`;
    if (!isObject(item)) return issue(at, "invalid_type");
    if (!isPlaceId(item.id)) return issue(`${at}/id`, "invalid_place_id");
    if (seen.has(item.id)) return issue(`${at}/id`, "duplicate_id");
    if (!text(item.name, NAME_MAX)) return issue(`${at}/name`, "required");
    if (item.summary !== undefined && !text(item.summary, TEXT_MAX)) return issue(`${at}/summary`, "invalid_type");
    if (!Array.isArray(item.sections)) return issue(`${at}/sections`, "required");
    const sections: MapEntrySection[] = [];
    for (const [sectionIndex, section] of item.sections.entries()) {
      const sectionAt = `${at}/sections/${sectionIndex}`;
      if (!isObject(section) || !text(section.body, TEXT_MAX)) return issue(`${sectionAt}/body`, "required");
      if (section.title !== undefined && !text(section.title, NAME_MAX)) return issue(`${sectionAt}/title`, "invalid_type");
      sections.push(section.title === undefined ? { body: section.body } : { title: section.title, body: section.body });
    }
    let notables: MapEntryNotable[] | undefined;
    if (item.notables !== undefined) {
      if (!Array.isArray(item.notables)) return issue(`${at}/notables`, "invalid_type");
      notables = [];
      for (const [notableIndex, notable] of item.notables.entries()) {
        const notableAt = `${at}/notables/${notableIndex}`;
        if (!isObject(notable) || !text(notable.name, NAME_MAX) || !text(notable.text, TEXT_MAX)) return issue(notableAt, "required");
        if (notable.traits !== undefined && !text(notable.traits, NAME_MAX)) return issue(`${notableAt}/traits`, "invalid_type");
        notables.push({ name: notable.name, text: notable.text, ...(notable.traits === undefined ? {} : { traits: notable.traits }) });
      }
    }
    const links = entryLinks(item.links, `${at}/links`, issue);
    seen.add(item.id);
    entries.push({
      id: item.id,
      name: item.name,
      ...aliases(item.aliases, at, issues),
      ...(item.summary === undefined ? {} : { summary: item.summary }),
      sections,
      ...(notables === undefined ? {} : { notables }),
      ...(links === undefined ? {} : { links }),
    });
  });
  if (raw.unplaced === undefined) return { entries: { entries }, issues };
  if (!Array.isArray(raw.unplaced)) {
    issue("/unplaced", "invalid_type");
    return { entries: { entries }, issues };
  }
  const unplaced: UnplacedEntry[] = [];
  raw.unplaced.forEach((item: unknown, index: number) => {
    const at = `/unplaced/${index}`;
    if (!isObject(item)) return issue(at, "invalid_type");
    if (!isPlaceId(item.id)) return issue(`${at}/id`, "invalid_place_id");
    if (seen.has(item.id)) return issue(`${at}/id`, "duplicate_id");
    if (!text(item.name, NAME_MAX)) return issue(`${at}/name`, "required");
    if (!text(item.body, TEXT_MAX)) return issue(`${at}/body`, "required");
    if (!text(item.source, NAME_MAX)) return issue(`${at}/source`, "required");
    if (item.parent !== undefined && (!isPlaceId(item.parent) || !seen.has(item.parent))) return issue(`${at}/parent`, "invalid_place_id");
    seen.add(item.id);
    unplaced.push({ id: item.id, name: item.name, body: item.body, source: item.source,
      ...aliases(item.aliases, at, issues), ...(item.parent === undefined ? {} : { parent: item.parent }) });
  });
  return { entries: { entries, unplaced }, issues };
}

/** Entries by place id. */
export function entryIndex(entries: MapEntries): ReadonlyMap<string, MapEntry> {
  return new Map(entries.entries.map((entry) => [entry.id, entry]));
}

/** The place ids of `placeIds` that have no entry. */
export function placesWithoutEntries(placeIds: readonly string[], entries: MapEntries): string[] {
  const index = entryIndex(entries);
  return placeIds.filter((id) => !index.has(id));
}
