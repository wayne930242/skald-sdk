// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import type { SheetOptionSlot } from "@skald/sheet-sdk/modules/systems";
import { fitsSlot, readSheetOptions, validateSheetOptions, writeOptionTargets } from "@skald/sheet-sdk/modules/sheet-options";
import type { JsonObject } from "@skald/sheet-sdk/modules/sheet-schema";
import { fatePlugin } from "@skald/system-fate/plugin";
import zhMessages from "@skald/system-fate/data/fate-condensed/messages/zh-TW.json";
import enMessages from "@skald/system-fate/data/fate-condensed/messages/en.json";
import { FATE_BOOK_SKILL_IDS, FATE_CUSTOM_OPTION, fateCustomValue, readFateAxisValue, type FateAxisValue } from "../domain/custom";
import { FATE_PRESET_AXES, fateAxisOptions, loadFatePresetCatalog, loadFatePresetLabels, type FatePresetAxis, type FatePresetCatalog } from "../domain/presets";
import { projectFateSheet } from "../sheet/presets/sheet-state";
import { fateSheetOptions } from "./entry";
import { fateCustomStart, withSystemSkillNames } from "./start";

// ADR 0031: Fate's 7 recipe axes and the point-buy numbers are option slots of the
// built-in template. Each axis is a catalog pick or 「自訂」, a whole definition the card keeps.

const loadPlugin = async (namespace: string) => (namespace === "fate" ? fateSheetOptions : undefined);
let catalog: FatePresetCatalog;
let source: JsonObject;
let slots: SheetOptionSlot[];
beforeAll(async () => {
  catalog = await loadFatePresetCatalog();
  // The parts of the built-in template's source the options check reads (`buildBuiltinTemplateSource`).
  const builtin = await fatePlugin.systems["fate-condensed"].loadBuiltinData!();
  source = { schema: builtin.schema, options: builtin.options } as unknown as JsonObject;
  slots = readSheetOptions(source.options).slots;
});

const slot = (id: string) => slots.find((each) => each.id === id)!;
const encoders = () => {
  const found = new Map(Object.entries(fateSheetOptions.encoders!).map(([name, encoder]) => [`fate/${name}`, encoder]));
  return found;
};
/** A blank card with one slot's value written, as the server's seedCreated writes it. */
const seed = (id: string, value: unknown, data: Record<string, unknown> = {}) => writeOptionTargets(slot(id), value, data, encoders());
const rulesOf = (data: Record<string, unknown>) => projectFateSheet(data, catalog);

const message = (messages: unknown, key: string) =>
  key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages);

describe("the built-in template's option slots", () => {
  it("declares the 7 axes and the two point numbers, and passes publish validation", async () => {
    expect(slots.map((each) => each.id)).toEqual([...FATE_PRESET_AXES, "pointBudget", "pointCap"]);
    expect(await validateSheetOptions(source, { loadPlugin })).toEqual([]);
    for (const axis of FATE_PRESET_AXES) {
      expect(slot(axis)).toMatchObject({ kind: "record", editor: `fate/${axis}` });
      expect(slot(axis).scope).toBe(axis === "allocation" ? "creation" : "ongoing");
    }
    expect(slot("pointBudget")).toMatchObject({ kind: "number", scope: "creation" });
  });

  it("offers every catalog option of each axis and 自訂, named in both languages", () => {
    for (const axis of FATE_PRESET_AXES) {
      const field = slot(axis).kind === "record" ? (slot(axis).shape as { fields: { id: string; shape: { options?: { value: string; label: string }[] } }[] }).fields[0] : null;
      expect(field?.id).toBe("option");
      expect(field?.shape.options?.map((option) => option.value)).toEqual([...fateAxisOptions(catalog, axis).map((option) => option.id), FATE_CUSTOM_OPTION]);
      for (const option of field?.shape.options ?? []) {
        const key = /^\{\{i18n:(.+)\}\}$/.exec(option.label)?.[1];
        expect(key, option.label).toBeTruthy();
        expect(typeof message(zhMessages, key!), key).toBe("string");
        expect(typeof message(enMessages, key!), key).toBe("string");
      }
    }
  });

  it("starts each axis at the default recipe's option", () => {
    const preset = catalog.presets.find((entry) => entry.id === catalog.defaultPreset)!;
    for (const axis of FATE_PRESET_AXES) expect(slot(axis).default).toEqual({ option: preset.axes[axis] });
  });
});

describe("a catalog pick", () => {
  it("writes the axis's selection and no definition", () => {
    const data = seed("stress", { option: "unified" }, { fateV2: { refresh: { base: 3 }, preset: { custom: { stress: { stale: true } } } } });
    expect(data).toMatchObject({ fateV2: { refresh: { base: 3 }, preset: { selection: { stress: "unified" } } } });
    expect((data.fateV2 as { preset: { custom: Record<string, unknown> } }).preset.custom.stress).toBeUndefined();
    expect(rulesOf(data).rules.stress.id).toBe("unified");
  });

  it("writes the point numbers as overrides", () => {
    const data = seed("pointCap", 3, seed("pointBudget", 15, seed("allocation", { option: "point-buy" })));
    expect(rulesOf(data).rules.allocation).toMatchObject({ kind: "pointBuy", budget: 15, cap: 3 });
  });
});

describe("a custom definition", () => {
  const skills: FateAxisValue<"skills"> = {
    option: FATE_CUSTOM_OPTION,
    skills: [
      { id: "c-drive", name: "駕駛", link: "physical" },
      { id: "c-magic", name: "魔法", link: "mental" },
      { id: "c-talk", name: "交涉" },
    ],
  };

  it("fits its slot and becomes the card's own skill list, links and names", () => {
    expect(fitsSlot(slot("skills"), skills)).toBe(true);
    const data = seed("skills", skills);
    expect(data).toMatchObject({ fateV2: { preset: { selection: { skills: "custom" }, custom: { skills: { id: "custom", skills: ["c-drive", "c-magic", "c-talk"] } } } } });
    const sheet = rulesOf({ ...data, skills: { skills: [{ id: "c-drive", level: 3 }] } });
    expect(sheet.issues).toEqual([]);
    expect(sheet.rules.skills).toMatchObject({ trackLinks: { physical: "c-drive", mental: "c-magic" }, names: { "c-talk": "交涉" } });
    expect(sheet.roster.active.map((skill) => [skill.id, skill.rating, skill.custom])).toEqual([["c-drive", 3, false], ["c-magic", 0, false], ["c-talk", 0, false]]);
    // Drive +3 lengthens the physical track as Physique does.
    expect(sheet.harm.stress.find((track) => track.id === "physical")?.capacity).toBe(6);
  });

  it("puts a custom list's rated skills to sleep when the card leaves it, like a catalog list", () => {
    const data = { ...seed("skills", skills), skills: { skills: [{ id: "c-drive", level: 3 }] } };
    const back = seed("skills", { option: "condensed" }, data);
    const sheet = rulesOf(back);
    expect(sheet.roster.active.some((skill) => skill.id === "c-drive")).toBe(false);
    expect(sheet.roster.dormant.map((skill) => skill.id)).toContain("c-drive");
  });

  it("takes a skill shape, a point buy, stress thresholds and consequences", () => {
    let data = seed("allocation", { option: FATE_CUSTOM_OPTION, method: "shape", ranks: [{ rank: 1, count: 3 }, { rank: 2, count: 2 }], cap: 2 });
    data = seed("stress", { option: FATE_CUSTOM_OPTION, tracks: "unified", thresholds: [{ min: 0, boxes: 4 }, { min: 2, boxes: 5 }] }, data);
    data = seed("injuries", { option: FATE_CUSTOM_OPTION, model: "consequences", mild: 2, severe: 6, extraMild: 4 }, data);
    const { rules, harm } = rulesOf({ ...data, skills: { skills: [{ id: "physique", level: 4 }] } });
    expect(rules.allocation).toEqual({ id: "custom", kind: "shape", slots: [{ rank: 2, count: 2 }, { rank: 1, count: 3 }], cap: 2 });
    expect(harm.stress.map((track) => [track.id, track.capacity])).toEqual([["unified", 5]]);
    expect(harm.slots.map((each) => [each.id, each.value])).toEqual([["mild", 2], ["severe", 6], ["extraMild-physical", 2]]);
    const pointBuy = seed("allocation", { option: FATE_CUSTOM_OPTION, method: "pointBuy", budget: 12, cap: 3 });
    expect(rulesOf(pointBuy).rules.allocation).toEqual({ id: "custom", kind: "pointBuy", budget: 12, cap: 3 });
  });

  it("takes named conditions, an extreme value, gear ratings and scale tiers", () => {
    let data = seed("injuries", {
      option: FATE_CUSTOM_OPTION, model: "conditions",
      conditions: [{ id: "bruised", name: "瘀青", severity: "mild", value: 1, boxes: 2, track: "physical" }, { id: "broken", name: "骨折", severity: "severe", value: 4, boxes: 1 }],
    });
    data = seed("extreme", { option: FATE_CUSTOM_OPTION, value: 10 }, data);
    data = seed("ratings", { option: FATE_CUSTOM_OPTION, min: 0, max: 2, weaponOnTie: false, armorZeroBoost: true }, data);
    data = seed("scale", { option: FATE_CUSTOM_OPTION, tiers: [{ id: "small", name: "小" }, { id: "big", name: "大" }], beforeRoll: 2, afterSuccess: 0, freeInvokes: 1 }, data);
    const { rules, harm, issues } = rulesOf(data);
    expect(issues).toEqual([]);
    expect(harm.conditions.map((condition) => [condition.id, condition.value, condition.boxes.length])).toEqual([["bruised", 1, 2], ["broken", 4, 1]]);
    expect(rules.injuries).toMatchObject({ kind: "conditions", names: { bruised: "瘀青", broken: "骨折" } });
    expect(rules.extreme).toMatchObject({ enabled: true, value: 10 });
    expect(rules.ratings).toMatchObject({ enabled: true, min: 0, max: 2, weaponOnTie: false, armorZeroBoost: true });
    expect(rules.scale).toMatchObject({ enabled: true, tiers: ["small", "big"], names: { small: "小", big: "大" } });
    expect(rules.scale.modes.map((mode) => [mode.id, mode.perTier])).toEqual([["beforeRoll", 2], ["freeInvokes", 1]]);
  });

  it("reads back from storage in another key order", () => {
    const data = seed("skills", skills);
    const stored = (data.fateV2 as { preset: { custom: { skills: Record<string, unknown> } } }).preset.custom.skills;
    const reordered = Object.fromEntries(Object.entries(stored).reverse());
    expect(fateCustomValue("skills", reordered)).toEqual(skills);
  });

  it("falls back to the recipe's option and says so when the stored definition does not read", () => {
    const sheet = rulesOf({ fateV2: { preset: { selection: { stress: "custom" }, custom: { stress: { id: "custom", tracks: [], thresholds: [], defaultBoxes: 99 } } } } });
    expect(sheet.rules.stress.id).toBe("split");
    expect(sheet.issues).toEqual([{ reason: "invalidCustom", axis: "stress" }]);
  });

  it("writes no definition for a custom value the form could not have made", () => {
    const broken = { option: FATE_CUSTOM_OPTION, skills: [{ id: "c-a", name: "" }] };
    const data = seed("skills", broken);
    expect(rulesOf(data).rules.skills.id).toBe("condensed");
    expect(rulesOf(data).issues).toEqual([]);
  });
});

describe("starting 自訂 from a catalog option", () => {
  it.each(FATE_PRESET_AXES)("gives a %s definition that reads and plays like the option", async (axis: FatePresetAxis) => {
    const labels = await loadFatePresetLabels("zh-TW");
    for (const option of fateAxisOptions(catalog, axis)) {
      const value = fateCustomStart(axis, option.id, catalog, labels);
      expect(fitsSlot(slot(axis), value), `${axis}.${option.id}`).toBe(true);
      const { rules, issues } = rulesOf(seed(axis, value));
      expect(issues, `${axis}.${option.id}`).toEqual([]);
      expect(rules.selection[axis]).toBe(FATE_CUSTOM_OPTION);
    }
  });

  it("keeps the standard list's skills, names, links and counts", async () => {
    const labels = withSystemSkillNames(await loadFatePresetLabels("zh-TW"), zhMessages.skill);
    const value = fateCustomStart("skills", "condensed", catalog, labels);
    expect(value.skills?.map((skill) => skill.id)).toEqual(catalog.skillLists.find((list) => list.id === "condensed")!.skills);
    const { rules } = rulesOf(seed("skills", value));
    expect(rules.skills.skills).toHaveLength(19);
    expect(rules.skills.names?.physique).toBe("體魄");
    expect(rules.skills.trackLinks).toEqual({ physical: "physique", mental: "will" });
  });

  it("keeps a card's book ratings and stress links when its list becomes a custom list started from the book", async () => {
    const labels = withSystemSkillNames(await loadFatePresetLabels("zh-TW"), zhMessages.skill);
    const start = fateCustomStart("skills", "condensed", catalog, labels);
    // The GM renames one book skill and adds a new one; the new row gets its own `c-` id.
    const value: FateAxisValue<"skills"> = {
      ...start,
      skills: [...start.skills!.map((skill) => (skill.id === "athletics" ? { ...skill, name: "跑酷" } : skill)), { id: "c-magic", name: "魔法" }],
    };
    expect(fitsSlot(slot("skills"), value)).toBe(true);
    const card = { skills: { skills: [{ id: "athletics", level: 3 }, { id: "physique", level: 2 }] } };
    const sheet = rulesOf({ ...card, ...seed("skills", value, card) });
    expect(sheet.issues).toEqual([]);
    const active = new Map(sheet.roster.active.map((skill) => [skill.id, skill]));
    expect(active.get("athletics")).toMatchObject({ rating: 3, custom: false });
    expect(active.get("c-magic")).toMatchObject({ rating: 0, custom: false });
    expect(sheet.roster.dormant).toEqual([]);
    expect(sheet.rules.skills.names).toMatchObject({ athletics: "跑酷", "c-magic": "魔法" });
    // Physique +2 still lengthens the physical track.
    expect(sheet.harm.stress.find((track) => track.id === "physical")?.capacity).toBe(4);
  });
});

describe("a custom list's skill ids", () => {
  it("are the book's ids, or `c-` ids for the GM's own skills", () => {
    const read = (id: string) => readFateAxisValue("skills", { option: FATE_CUSTOM_OPTION, skills: [{ id, name: "x" }] });
    expect(read("athletics")).not.toBeNull();
    expect(read("approach-careful")).not.toBeNull();
    expect(read("c-athletics")).not.toBeNull();
    expect(read("magic")).toBeNull();
    expect(read("Athletics")).toBeNull();
  });

  it("know every skill of the book's lists", () => {
    expect([...FATE_BOOK_SKILL_IDS].sort()).toEqual([...new Set(catalog.skillLists.flatMap((list) => list.skills))].sort());
  });
});
