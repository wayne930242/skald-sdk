/** Locales Library content may be written in: the app's locales (`i18n/routing.ts`). */
export const LIBRARY_LOCALES = ["zh-TW", "en"] as const;
export type LibraryLocale = (typeof LIBRARY_LOCALES)[number];

export function isLibraryLocale(value: unknown): value is LibraryLocale {
  return (LIBRARY_LOCALES as readonly unknown[]).includes(value);
}
