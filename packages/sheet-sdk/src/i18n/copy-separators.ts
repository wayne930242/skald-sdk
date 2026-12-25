/** Punctuation for a compact display list, not a serialized value. */
export function copyListSeparator(locale: string): string {
  return locale.toLowerCase().startsWith("zh") ? "、" : ", ";
}

/** Punctuation between two related clauses in a compact display. */
export function copyClauseSeparator(locale: string): string {
  return locale.toLowerCase().startsWith("zh") ? "，" : ", ";
}
