import type { RandomSource, RolledDie } from "./roll-tables";
import type { SystemExtensionsPort } from "./system-extensions";

// A System's table reference: the rules book and generator tables its table rules show at the
// table (規則書與產生器). A plugin that registers one (`plugins/registry.table-reference.ts`)
// gets the reads at every table of its Systems, in the session and for a table's agent alike, with
// no code of its own outside the plugin. Pure: what the plugin answers, never how it renders.

export type TableReferenceLocale = "en" | "zh-TW";

/** One section of a book: a chapter (level 1) or a section in it (level 2), its text as Markdown. */
export interface TableReferenceSection {
  /** Stable across locales: the same id opens the same section in either language. */
  readonly id: string;
  readonly title: string;
  readonly level: 1 | 2;
  /** The chapter a level 2 section belongs to; null for a chapter. */
  readonly parentId: string | null;
  /** The section's own text, without its heading or its subsections. */
  readonly markdown: string;
}

/** One book in one language, its sections in reading order. */
export interface TableReferenceBook {
  /** Stable across locales, e.g. `core`. */
  readonly id: string;
  readonly title: string;
  /** Credit and licence lines the reader must show with the text. */
  readonly notices: readonly string[];
  /** Where the text is published; null for text that is not public (an extension's). */
  readonly sourceUrl: string | null;
  readonly sections: readonly TableReferenceSection[];
}

/** A generator table, by group, as the panel lists it. */
export interface TableReferenceGeneratorGroup {
  readonly id: string;
  readonly title: string;
  readonly tables: readonly { readonly id: string; readonly title: string }[];
}

/** One roll of a generator table: its result as text and the dice it read. */
export interface TableReferenceGeneratorRoll {
  readonly tableId: string;
  /** The result as one line, in the requested language. */
  readonly text: string;
  /** Every die rolled, in order; a chat post shows the same faces. */
  readonly dice: readonly RolledDie[];
  /** The dice as an expression over the faces rolled (`2d6`), for a result-only chat roll. */
  readonly expression: string;
  /** The chat line's label for the roll (group, table and result), in the requested language. */
  readonly chatLabel: string;
}

export interface TableReferenceGenerators {
  groups(locale: TableReferenceLocale): Promise<readonly TableReferenceGeneratorGroup[]>;
  /** Rolls one table with `random`; null for a table id the plugin does not have. */
  roll(tableId: string, locale: TableReferenceLocale, random: RandomSource): Promise<TableReferenceGeneratorRoll | null>;
  /** Credit for the tables, shown with every result. */
  readonly credit: (locale: TableReferenceLocale) => Promise<string>;
}

export interface TableReference {
  /**
   * The books in `locale`: the System's own, then those of its extensions the caller reads
   * (`extensions` answers as the caller, after the same reader checks as the extension routes).
   */
  books(locale: TableReferenceLocale, extensions: SystemExtensionsPort): Promise<readonly TableReferenceBook[]>;
  /** The generator tables, when the plugin has any. */
  readonly generators?: TableReferenceGenerators;
}

/** A plugin's table reference: pure and server-safe, loaded on first use. */
export interface TableReferenceRegistration {
  /** The table-rules registration the reference belongs to (`registry.table-rules.ui.ts`). */
  readonly pluginId: string;
  readonly systemSlugs: readonly string[];
  /** What it is, in English, for an agent with no Skald knowledge. */
  readonly title: string;
  readonly hasGenerators: boolean;
  load(): Promise<TableReference>;
}
