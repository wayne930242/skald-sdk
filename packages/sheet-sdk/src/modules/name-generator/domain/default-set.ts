import type { NameSet } from '../index';

/** The set a field starts from when this person chose none: the table's, the System's own, the site's language. */
export function defaultNameSet(sets: readonly NameSet[], tableDefault: string | null, locale: string): NameSet {
  return sets.find((entry) => entry.id === tableDefault)
    ?? sets.find((entry) => entry.title)
    ?? sets.find((entry) => entry.id === locale)
    ?? sets[0];
}
