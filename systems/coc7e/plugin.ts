import { STANDARD_SESSION_TABS } from "@skald/sheet-sdk/modules/systems";
import type { SystemConfig } from "@skald/types/system";
import type { SystemPlugin } from "@skald/sheet-sdk/modules/systems";
import classicConfig from "@skald/system-coc7e/data/coc7e/system.json";
import { loadCoc7eFamilyData } from "./data-access/builtin-local-data";
import { getCoc7eFamilyMessages } from "./data-access/family-messages";
import { HOST_EDITION_SYSTEMS } from "./data-access/host-edition/system";
import { localizeSkillKey } from "./data-access/skill-label";

export const coc7eFamilyPlugin: SystemPlugin = {
  systems: {
    coc7e: {
      config: classicConfig as SystemConfig,
      recommendedSessionTabs: [...STANDARD_SESSION_TABS, "map", "calendar"],
      commonQuickDice: ["1d100"],
      presentation: { icon: "glasses", hue: 250, coverUrl: "/assets/system-covers/coc7e.webp" },
      loadBuiltinData: () => loadCoc7eFamilyData("coc7e"),
      messages: (locale) => getCoc7eFamilyMessages("coc7e", locale),
      skillLabel: (locale, label) => localizeSkillKey("coc7e", locale, label),
    },
    ...HOST_EDITION_SYSTEMS,
  },
};
