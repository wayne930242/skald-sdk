// A field changed on both sides is named as its sheet names it.
import { expect, it } from "vitest";
import type { LoadedSystem } from "@skald/types/system";
import schema from "@skald/system-fate/data/fate-condensed/schema.json";
import en from "@skald/system-fate/data/fate-condensed/messages/en.json";
import zh from "@skald/system-fate/data/fate-condensed/messages/zh-TW.json";
import { sheetWords } from "@skald/sheet-sdk/modules/systems/ui/__tests__/stored-words-reader";
import { useFateSheetAdapter } from "./fate-sheet-adapter";

const system = {
  config: { id: "fate-condensed", sheetComponent: "fate" },
  runtime: { systemId: "s", templateVersionId: "v", builtinTemplate: true },
  schema, defaultData: {},
} as unknown as LoadedSystem;
const data = {
  aspects: { format: 2, aspects: [{ id: "highConcept", kind: "highConcept", text: "Last smith of Ys", freeInvokes: 0, secret: false }, { id: "a1", kind: "boost", text: "Off balance", freeInvokes: 1, secret: false }] },
  skills: { skills: [{ id: "lore", level: 3 }, { id: "custom-1", name: "Tides", isCustomName: true, level: 1 }] },
  stunts: { stunts: [{ id: "s1", type: "custom", title: "Hammer song", customText: "+2" }] },
  fateV2: { refresh: { base: 3, earned: 0 }, gear: { armor: 1 }, harm: { unifiedStress: [] }, bankedSkillRanks: 1, preset: { id: "condensed-standard", selection: { stress: "unified" }, overrides: { pointBudget: 20 } } },
};

it.each([
  ["en", en, ["Skills · Lore · Rating", "Skills · Tides · Rating", "Aspects · High Concept · Text", "Aspects · Off balance · Free invokes", "Stunts · Hammer song · Stunt text", "Refresh", "Gear and scale · Armor rating", "Stress"], "Boost"],
  ["zh-TW", zh, ["技能 · 傳說 · 等級", "技能 · Tides · 等級", "形象 · 高概念 · 內容", "形象 · Off balance · 免費援引", "絕技 · Hammer song · 絕技內容", "重振", "裝備與規模 · 護甲評級", "壓力"], "推助"],
] as const)("names what a Fate sheet stores (%s)", async (locale, messages, names, boost) => {
  const { name, text } = await sheetWords({ useAdapter: useFateSheetAdapter }, system, locale, messages, data);
  expect([
    name("skills", "skills", { id: "lore" }, "level"),
    name("skills", "skills", { id: "custom-1" }, "level"),
    name("aspects", "aspects", { id: "highConcept" }, "text"),
    name("aspects", "aspects", { id: "a1" }, "freeInvokes"),
    name("stunts", "stunts", { id: "s1" }, "customText"),
    name("fateV2", "refresh", "base"),
    name("fateV2", "gear", "armor"),
    name("fateV2", "harm", "unifiedStress"),
  ]).toEqual(names);
  expect(text(["aspects", "aspects", { id: "a1" }, "kind"], "boost")).toBe(boost);
});

it.each([
  ["en", en, ["Banked skill points", "Rules recipe", "Rules recipe · Stress", "Rules recipe · Point budget", "Rules recipe · Rank cap", "Rules recipe · Scale"], ["Unified track", "Conditions", "Fate Condensed standard"]],
  ["zh-TW", zh, ["保留技能點", "規則配方", "規則配方 · 壓力", "規則配方 · 點數預算", "規則配方 · 等級上限", "規則配方 · 規模"], ["合軌", "條件", "濃縮版標準"]],
] as const)("names the rules recipe and the points not spent yet (%s)", async (locale, messages, names, options) => {
  const { name, text } = await sheetWords({ useAdapter: useFateSheetAdapter }, system, locale, messages, data);
  const preset = ["fateV2", "preset"];
  expect([
    name("fateV2", "bankedSkillRanks"),
    name(...preset, "id"),
    name(...preset, "selection", "stress"),
    name(...preset, "overrides", "pointBudget"),
    name(...preset, "overrides", "pointCap"),
    name(...preset, "custom", "scale"),
  ]).toEqual(names);
  expect([text([...preset, "selection", "stress"], "unified"), text([...preset, "selection", "injuries"], "conditions"), text([...preset, "id"], "condensed-standard")]).toEqual(options);
});
