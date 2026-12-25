import { retryableLocaleLoad } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

type Messages = Record<string, unknown>;

/**
 * The lazy `play.*` labels (`messages/play-tabs`): what only the lazy tabs and dialogs read, and
 * what shows only after an action, damage type names included (the wizard reads those too).
 */
export const loadPlayTabsMessages = retryableLocaleLoad<Messages>((locale) =>
  locale === "zh-TW"
    ? import("@skald/system-dnd5e/data/dnd5e-2024/messages/play-tabs/zh-TW.json").then((module) => module.default as Messages)
    : import("@skald/system-dnd5e/data/dnd5e-2024/messages/play-tabs/en.json").then((module) => module.default as Messages));
