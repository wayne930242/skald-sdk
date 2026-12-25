import { createLazyMessages } from "@skald/sheet-sdk/modules/character/ui/play/messages";

/**
 * The B play view's own labels (`fatePlay.*`). They load with the view, one small chunk per
 * locale, and stay out of the Fate core catalog that field-only hosts (wizard, editor) read.
 */
type Messages = Record<string, unknown>;

/** One load per locale (React's `use` needs the same promise); a failed one stays until a retry. */
export const loadFatePlayMessages = createLazyMessages<Messages>((locale) =>
  locale === "zh-TW"
    ? import("@skald/system-fate/data/fate-condensed/messages/v2-play/zh-TW.json").then((module) => module.default as Messages)
    : import("@skald/system-fate/data/fate-condensed/messages/v2-play/en.json").then((module) => module.default as Messages));
