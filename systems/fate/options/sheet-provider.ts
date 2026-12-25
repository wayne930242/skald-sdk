import type { TableSetupProvider } from "@skald/sheet-sdk/modules/systems";
import { readFateOptionItems, summarizeFateSetupItems, type FateSetupItems } from "./setup";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The Fate sheet's reading of a table's recipe in the template's option slots (ADR 0031, W3), for
 * the host's apply prompt (D5). Its part is `config.options`; it reads only Fate's own slots, and
 * its `apply` goes through the recipe dialog's guard instead of writing the values straight onto
 * the card. The drawer edits the slots through the host's generic provider, never this one.
 */
export const fateOptionsSheetProvider: TableSetupProvider<FateSetupItems> = {
  id: "fate-condensed-options",
  configSlot: "options",
  protocolVersion: 1,
  systemSlugs: [],
  parse: (raw) => ({ config: readFateOptionItems(isRecord(raw) ? raw.values : undefined), issues: [] }),
  summarize: summarizeFateSetupItems,
  loadEditor: async () => function FateOptionsSheetEditor() {
    return null;
  },
  loadCharacterRules: () => import("./character-rules").then((module) => module.loadFateOptionsRules()),
  loadMessages: (locale) => import("../table-setup/messages").then((module) => module.loadFateTableSetupMessages(locale)),
};
