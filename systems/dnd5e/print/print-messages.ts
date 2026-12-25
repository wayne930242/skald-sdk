import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

/**
 * The print's own labels (`dndPrint.*`, data/dnd5e-2024/messages/print): one small chunk per
 * locale, loaded with the print document, never with the sheet.
 */
type Messages = Record<string, unknown>;

/** One load per locale for the session: React's `use` needs the same promise on every render. A failed one stays until a retry. */
export const loadPrintMessages = retryableLocaleLoad<Messages>((locale) =>
  (locale === "zh-TW"
    ? import("@skald/system-dnd5e/data/dnd5e-2024/messages/print/zh-TW.json")
    : import("@skald/system-dnd5e/data/dnd5e-2024/messages/print/en.json")
  ).then((module) => module.default as Messages));
