/**
 * What a System's sheet calls the values it stores where its schema has no label for them (a rules
 * character under one key, a list of the plugin's own). The host asks when it has to name one value
 * outside the sheet: a field changed both offline and in the cloud.
 */

/** Object keys, and `{ id }` for the item of a list. */
export type StoredPath = readonly (string | { readonly id: string })[];

export interface StoredPart {
  path: StoredPath;
  value: unknown;
  /** The whole card, for names the card itself holds (its rules, its own rows). */
  data: Readonly<Record<string, unknown>>;
}

export interface StoredWords {
  /** The name of the value at `path`, its last key only; "" for a key the player never sees, undefined when it has none. */
  name(part: StoredPart): string | undefined;
  /** What the sheet shows for a stored id or code; undefined for a value shown as it is. */
  text?(part: StoredPart): string | undefined;
}

export interface StoredWordsInput {
  locale: string;
  /** A message of the page's catalog by its full key; undefined when it has none. */
  message(key: string): string | undefined;
  /** The values to be named, for a System that loads names by what is in them. */
  values: readonly unknown[];
}

export type StoredWordsLoader = (input: StoredWordsInput) => Promise<StoredWords>;

/** A name, or how to read it from the last key and the value there. */
type NameAt = string | undefined | ((key: string, part: StoredPart) => string | undefined);

const shape = (path: StoredPath) => path.map((part) => (typeof part === "string" ? part : "#"));

/**
 * Names by the shape of the path: keys joined with ">", `*` for any key and `#` for a list's item.
 * The first entry that fits gives the name.
 */
export function namesByShape(names: Readonly<Record<string, NameAt>>): StoredWords["name"] {
  const entries = Object.entries(names).map(([key, name]) => [key.split(">"), name] as const);
  return (part) => {
    const path = shape(part.path);
    const found = entries.find(([keys]) => keys.length === path.length && keys.every((key, index) => key === path[index] || (key === "*" && path[index] !== "#")));
    const last = part.path.at(-1);
    const name = found?.[1];
    return typeof name === "function" ? name(typeof last === "string" ? last : (last?.id ?? ""), part) : name;
  };
}

/** A message with its one placeholder filled, or left out where a sheet has a word only inside a phrase. */
export function fill(message: string | undefined, value: string): string | undefined {
  const text = message?.replace(/\{\w+\}/, value).trim();
  return text && text[0].toUpperCase() + text.slice(1);
}
