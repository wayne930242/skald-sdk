import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

type Messages = Record<string, unknown>;

/** The roll options dialogs' labels (`d20Roll.*`): a small chunk per locale, loaded with a dialog. */
export const loadD20RollMessages = retryableLocaleLoad<Messages>((locale) =>
  locale === "zh-TW"
    ? import("@skald/system-dnd5e/data/dnd5e-2024/messages/roll/zh-TW.json").then((module) => module.default as Messages)
    : import("@skald/system-dnd5e/data/dnd5e-2024/messages/roll/en.json").then((module) => module.default as Messages));
