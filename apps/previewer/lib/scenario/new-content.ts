import type { ScenarioImportItem } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import type { NewNpc } from "../scenario-add";
import type { Locale } from "../systems";

export const NEW_KINDS = ["handout", "npc", "encounter", "deck", "roll-table"] as const;
export type NewKind = (typeof NEW_KINDS)[number];
export type Field = "title" | "body" | "back" | "summary" | "text" | "publicTitle" | "gmNote" | "lines";

/** What the form asks for each kind, in each language, and which of it can stay empty. */
export const FIELDS: Readonly<Record<NewKind, readonly { field: Field; optional?: true; long?: true }[]>> = {
  handout: [{ field: "title" }, { field: "body", long: true }, { field: "back", long: true, optional: true }],
  npc: [{ field: "title" }, { field: "summary", optional: true }, { field: "text", long: true, optional: true }],
  encounter: [{ field: "title" }, { field: "publicTitle", optional: true }, { field: "gmNote", long: true, optional: true }, { field: "lines", long: true, optional: true }],
  deck: [{ field: "title" }, { field: "lines", long: true }],
  "roll-table": [{ field: "title" }, { field: "lines", long: true }],
};

export interface Person {
  id: string;
  names: Partial<Record<Locale, string>>;
  /** It has a sheet in the import list, so the encounter can point at it. */
  listed: boolean;
  count: number;
  hidden: boolean;
}

export interface Form {
  kind: NewKind;
  key: string;
  texts: Partial<Record<Locale, Partial<Record<Field, string>>>>;
  style: string;
  image: string;
  creature: boolean;
  /** The sides of one die, or "d66". */
  die: number | "d66";
  people: readonly Person[];
}

export type Problem = "id" | "taken" | "fill" | "both" | "lines" | "cards" | "tooMany" | "nobody";
export type Made = { entry: ScenarioImportItem } | { npc: NewNpc } | { problem: Problem };

const lines = (text = "") => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const D66 = [1, 2, 3, 4, 5, 6].flatMap((ten) => [1, 2, 3, 4, 5, 6].map((one) => ten * 10 + one));

/** The numbers of the die that each of `count` results takes, spread as evenly as they go. */
export function ranges(die: Form["die"], count: number): { min: number; max: number }[] {
  const faces = die === "d66" ? D66 : Array.from({ length: die }, (_, index) => index + 1);
  if (count > faces.length) return [];
  return Array.from({ length: count }, (_, index) => ({
    min: faces[Math.floor(index * faces.length / count)], max: faces[Math.floor((index + 1) * faces.length / count) - 1],
  }));
}

/** "The Lamp: take a bonus die" is a card with its text. */
const card = (line: string) => {
  const [, title, explanation] = /^([^:：]+)[:：]\s*(.+)$/.exec(line) ?? [];
  return title ? { title: title.trim(), explanation } : { title: line };
};
/** "Sailor x2" is two of them. A name's own last letter is not the sign: neither "Phoenix 3" nor "Agent X9" is a group. */
export const others = (line: string) => {
  const [, name, count] = /^(.+?)(?:[×*]|(?<![A-Za-z])x)\s*([1-9]\d?)$/.exec(line) ?? [];
  return name?.trim() ? { name: name.trim(), count: Number(count) } : { name: line, count: 1 };
};

/** The entry or the NPC a filled-in form stands for, or what is still wrong with it. */
export function make(form: Form, locales: readonly Locale[], taken: ReadonlySet<string>): Made {
  const { kind, key, texts, style, image, die, people } = form;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) return { problem: "id" };
  if (taken.has(key)) return { problem: "taken" };
  const written = (locale: Locale, field: Field) => texts[locale]?.[field]?.trim() || undefined;
  for (const { field, optional } of FIELDS[kind]) {
    const count = locales.filter((locale) => written(locale, field)).length;
    if (!optional && count < locales.length) return { problem: "fill" };
    // A handout's back and an NPC's summary may be missing in one language; an encounter's texts may not.
    if (kind === "encounter" && count > 0 && count < locales.length) return { problem: "both" };
  }
  const each = <T>(read: (locale: Locale) => T) => Object.fromEntries(locales.map((locale) => [locale, read(locale)]));
  const some = (locale: Locale, ...fields: Field[]) => Object.fromEntries(fields.flatMap((field) => {
    const value = written(locale, field);
    return value ? [[field, value]] : [];
  }));
  const title = (locale: Locale) => written(locale, "title")!;
  if (kind === "npc") {
    return { npc: { id: key, role: form.creature ? "creature" : "npc", locales: each((locale) => ({ name: title(locale), ...some(locale, "summary", "text") })) } };
  }
  if (kind === "handout") {
    return { entry: { kind, key, ...(style ? { style } : {}), ...(image ? { image } : {}),
      locales: each((locale) => ({ title: title(locale), ...some(locale, "body", "back") })) } as ScenarioImportItem };
  }
  const listed = each((locale) => lines(texts[locale]?.lines));
  const total = listed[locales[0]].length;
  if (locales.some((locale) => listed[locale].length !== total)) return { problem: "lines" };
  if (kind === "encounter") {
    const participants = [
      ...people.filter(({ count }) => count > 0).map(({ id, names, listed: linked, count, hidden }) => ({
        ...(linked ? { npc: id } : {}), count, ...(hidden ? { hidden } : {}), locales: each((locale) => ({ name: names[locale] ?? id })),
      })),
      ...Array.from({ length: total }, (_, index) => ({
        count: others(listed[locales[0]][index]).count, locales: each((locale) => ({ name: others(listed[locale][index]).name })),
      })),
    ];
    if (!participants.length) return { problem: "nobody" };
    return { entry: { kind, key, locales: each((locale) => ({ title: title(locale), ...some(locale, "publicTitle", "gmNote") })), participants } as ScenarioImportItem };
  }
  const named = each((locale) => ({ title: title(locale) }));
  if (kind === "deck") {
    const cards = Array.from({ length: total }, (_, index) => ({ id: `card-${index + 1}`, locales: each((locale) => card(listed[locale][index])) }));
    const told = cards.map(({ locales: texts }) => locales.filter((locale) => "explanation" in texts[locale]).length);
    if (told.some((count) => count > 0 && count < locales.length)) return { problem: "cards" };
    return { entry: { kind, key, locales: named, cards } as ScenarioImportItem };
  }
  const spread = ranges(die, total);
  if (!spread.length) return { problem: "tooMany" };
  return { entry: {
    kind, key, locales: named, die: die === "d66" ? { kind: "d66" } : die === 6 ? { kind: "d6" } : { kind: "dN", sides: die },
    rows: spread.map((range, index) => ({ ...range, value: each((locale) => listed[locale][index]) })),
  } as ScenarioImportItem };
}
