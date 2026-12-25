/** What the sheet or wizard already says about the character being named (its field values). */
export type NameSheet = Readonly<Record<string, unknown>>;

/** A provider proposes a name; only the calling field can accept or persist it. */
export interface NameProvider {
  (locale: string, seed: number, sheet?: NameSheet): Promise<string>;
}

/** One entry of the dice's select. Its names load with the first roll. */
export interface NameSet {
  readonly id: string;
  /** A System's own set carries its title; a language's label is in this module's messages. */
  readonly title?: { readonly en: string; readonly 'zh-TW': string };
  readonly roll: NameProvider;
}

export { LANGUAGE_NAME_SETS } from './domain/human-name';
export { seededRandom } from './domain/seeded-random';
