import type { TableSetupProvider } from "@skald/sheet-sdk/modules/systems";
import { FATE_TABLE_SETUP_ID, fateLegacyOptions, parseFateTableSetup, summarizeFateTableSetup, type FateTableSetupConfig } from "./config";

/**
 * Fate Condensed's table setup provider (ADR 0016 S2). Only `parse` and `summarize` load with the
 * registry; the editor, the character rules (with the preset catalog) and the catalog of names
 * load when used. Since ADR 0031 (W3) the recipe lives in the template's option slots: this
 * provider still reads an older setup's part (`config.system["fate-condensed"]`) for the invite
 * summary, a blank card and the sheet, and gives the drawer the recipe shortcuts over the slots.
 */
export const fateTableSetupProvider: TableSetupProvider<FateTableSetupConfig> = {
  id: FATE_TABLE_SETUP_ID,
  protocolVersion: 1,
  systemSlugs: ["fate-condensed"],
  parse: parseFateTableSetup,
  summarize: summarizeFateTableSetup,
  // ADR 0031: the recipe's axes are the template's option slots now; an older part reads as their values.
  legacyOptions: (part) => fateLegacyOptions(parseFateTableSetup(part).config),
  loadEditor: () => import("./editor").then((module) => module.FateTableSetupEditor),
  loadCharacterRules: () => import("./character-rules").then((module) => module.loadFateTableSetupRules()),
  loadMessages: (locale) => import("./messages").then((module) => module.loadFateTableSetupMessages(locale)),
};
