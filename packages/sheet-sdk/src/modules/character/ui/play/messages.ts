import type { AbstractIntlMessages } from "next-intl";
import { retryableLocaleLoad, type RetryableLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

export type PlayMessagesLocale = "zh-TW" | "en";

export function messagesLocale(locale: string): PlayMessagesLocale {
  return locale === "zh-TW" ? "zh-TW" : "en";
}

/**
 * A lazily imported message catalog, one chunk per locale, cached for the session. A failed load
 * stays until a retry (`retryableLoad`), so a play view's boundary sees it.
 */
export function createLazyMessages<Catalog = AbstractIntlMessages>(importFor: (locale: PlayMessagesLocale) => Promise<NoInfer<Catalog>>): RetryableLoad<Catalog, string> {
  return retryableLocaleLoad<Catalog>(importFor);
}

type Part = Record<string, unknown>;

/**
 * The shared play parts' labels (`sheetPlay.<part>`), one lazy chunk per locale: they load with a
 * play view, never with the first-load catalog. A system's play catalog loader loads them with its
 * own labels, so the view suspends once.
 */
const sheetPlay = createLazyMessages((locale) => {
  const parts = locale === "zh-TW"
    ? Promise.all([import("./messages/shell.zh-TW.json"), import("./messages/dock.zh-TW.json"), import("./messages/vitals.zh-TW.json"), import("./messages/skills.zh-TW.json"), import("./messages/weapons.zh-TW.json"), import("./messages/library.zh-TW.json")])
    : Promise.all([import("./messages/shell.en.json"), import("./messages/dock.en.json"), import("./messages/vitals.en.json"), import("./messages/skills.en.json"), import("./messages/weapons.en.json"), import("./messages/library.en.json")]);
  return parts.then(([shell, dock, vitals, skills, weapons, library]) => ({
    sheetPlay: { shell: shell.default as Part, dock: dock.default as Part, vitals: vitals.default as Part, skills: skills.default as Part, weapons: weapons.default as Part, library: library.default as Part },
  }) as AbstractIntlMessages);
});

export const loadSheetPlayMessages = sheetPlay;
