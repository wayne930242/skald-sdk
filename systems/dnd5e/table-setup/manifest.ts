import type { TableSetupProvider } from "@skald/sheet-sdk/modules/systems";
import { parseSources, sources, sourcesLabelKey } from "./sources";

export const dndTableSetup: TableSetupProvider<string[]> = {
  id: "dnd5e-2024",
  protocolVersion: 1,
  systemSlugs: ["dnd5e-2024"],
  configSlot: "sources",
  listSources: () => sources,
  parse: (raw) => ({ config: parseSources(raw), issues: [] }),
  summarize: (config) => [{ id: "sources", labelKey: "dndSources.label", valueLabelKey: sourcesLabelKey(config), policy: "locked", scope: "creation" }],
  loadCharacterRules: async () => ({}),
  loadEditor: () => import("./editor").then((m) => m.SourceEditor),
  loadAfterSaveSteps: () => import("./gm-homebrew-step").then((m) => [m.gmHomebrewStep]),
  loadMessages: async (locale) => (locale === "zh-TW" ? await import("./zh-TW.json") : await import("./en.json")).default,
};
