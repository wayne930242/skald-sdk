import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

/**
 * The play view's own labels (`play.*`). They live beside the tier A catalog, not in it: that
 * catalog is near its 64 KB budget and every D&D sheet, wizard and session reads it, while these
 * load only with the play view (one small lazy chunk per locale).
 */
type Messages = Record<string, unknown>;

/** One load per locale for the session: React's `use` needs the same promise on every render. A failed one stays until a retry. */
export const loadPlayMessages = retryableLocaleLoad<Messages>((locale) =>
  locale === "zh-TW"
    ? import("@skald/system-dnd5e/data/dnd5e-2024/messages/play/zh-TW.json").then((module) => module.default as Messages)
    : import("@skald/system-dnd5e/data/dnd5e-2024/messages/play/en.json").then((module) => module.default as Messages));
