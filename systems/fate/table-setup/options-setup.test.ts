// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { TABLE_SETUP_SCHEMA, type TableSetupConfig, type TableSetupOptions } from "@skald/sheet-sdk/modules/systems";
import { fitsSlot, readSheetOptions } from "@skald/sheet-sdk/modules/sheet-options";
import optionsJson from "@skald/system-fate/data/fate-condensed/options.json";
import { FATE_CUSTOM_OPTION, fateCustomDefinition, type FateAxisValue } from "../domain/custom";
import { loadFatePresetCatalog, type FatePresetCatalog } from "../domain/presets";
import { fateOptionsRules } from "../options/character-rules";
import { fateOptionsSheetProvider } from "../options/sheet-provider";
import { applyFateRecipeToOptions, fateSetupLocks, importFateCardOptions, readFateSetupItems } from "../options/setup";
import { projectFateSheet } from "../sheet/presets/sheet-state";
import type { FateTableSetupConfig } from "./config";
import { fateTableSetupProvider } from "./manifest";

// ADR 0031: the recipe moved into the template's option slots. An older setup's
// `config.system["fate-condensed"]` keeps working and reads into `config.options` (the drawer's
// side: tests/unit/table-setup/fate-legacy-options.test.ts); the sheet's locks and apply prompt
// read both, and the drawer's shortcuts write the slots.

let catalog: FatePresetCatalog;
beforeAll(async () => { catalog = await loadFatePresetCatalog(); });
const slots = readSheetOptions(optionsJson).slots;
/** Every value set fits its slot, as the setup's parse checks it. */
const fitsSlots = (config: TableSetupOptions) =>
  Object.entries(config.values ?? {}).every(([id, item]) => fitsSlot(slots.find((slot) => slot.id === id)!, item.value));

const legacy: FateTableSetupConfig = {
  presetId: "condensed-standard",
  selection: { stress: { value: "unified", policy: "locked" }, allocation: { value: "point-buy", policy: "default" } },
  overrides: { pointBudget: { value: 25, policy: "locked" } },
};
const legacyConfig = (extra: Partial<TableSetupConfig> = {}): TableSetupConfig =>
  ({ schema: TABLE_SETUP_SCHEMA, system: { "fate-condensed": legacy, other: { keep: 1 } }, ...extra });

const customStress: FateAxisValue<"stress"> = { option: FATE_CUSTOM_OPTION, tracks: "split", thresholds: [{ min: 0, boxes: 2 }, { min: 2, boxes: 5 }] };

describe("an older setup's Fate part", () => {
  it("reads as the slots' values with the same policies, nothing else lost", () => {
    expect(fateTableSetupProvider.legacyOptions!(legacy)).toEqual({
      stress: { value: { option: "unified" }, policy: "locked" },
      allocation: { value: { option: "point-buy" }, policy: "default" },
      pointBudget: { value: 25, policy: "locked" },
    });
  });

  it("gives values the built-in template's slots take", () => {
    expect(fitsSlots({ values: fateTableSetupProvider.legacyOptions!(legacy) as TableSetupOptions["values"] })).toBe(true);
  });

  it("locks the sheet's recipe dialog like the slots do, and the slots win over it", () => {
    const config = legacyConfig({ options: { values: { stress: { value: customStress, policy: "locked" } } } });
    expect(fateSetupLocks(readFateSetupItems(config))).toEqual({ axes: { stress: customStress }, overrides: { pointBudget: 25 } });
    expect(fateSetupLocks(readFateSetupItems(legacyConfig()))).toEqual({ axes: { stress: { option: "unified" } }, overrides: { pointBudget: 25 } });
    expect(fateSetupLocks(readFateSetupItems(null))).toEqual({ axes: {}, overrides: {} });
  });
});

describe("the sheet's apply prompt for the slots", () => {
  const items = (values: TableSetupOptions["values"]) => fateOptionsSheetProvider.parse({ values }).config;

  it("summarizes the set axes and points, reading only Fate's own slots", () => {
    const config = items({
      stress: { value: customStress, policy: "locked" },
      pointCap: { value: 3, policy: "default" },
      creditRating: { value: {}, policy: "locked" },
      skills: { value: { option: FATE_CUSTOM_OPTION, skills: [] }, policy: "locked" },
    });
    expect(fateOptionsSheetProvider.summarize(config).map((item) => [item.id, item.valueLabelKey, item.scope])).toEqual([
      ["stress", "fateTableSetup.options.stress.custom", "ongoing"],
      ["pointCap", "fateTableSetup.points", "creation"],
    ]);
  });

  it("brings a custom definition onto a card through the dialog's guard", () => {
    const result = fateOptionsRules(catalog).apply!(items({ stress: { value: customStress, policy: "locked" } }), { keep: 1 });
    expect(result.changes.map((change) => [change.itemId, change.fromLabelKey, change.toLabelKey])).toEqual([
      ["stress", "fateTableSetup.options.stress.split", "fateTableSetup.options.stress.custom"],
    ]);
    const sheet = projectFateSheet(result.data, catalog);
    expect(sheet.rules.stress).toEqual(fateCustomDefinition("stress", customStress));
    expect(result.data.keep).toBe(1);
    // Applied once, it has nothing more to offer.
    expect(fateOptionsRules(catalog).apply!(items({ stress: { value: customStress, policy: "locked" } }), result.data).changes).toEqual([]);
  });

  it("offers a changed definition of an axis the card already has as custom", () => {
    const first = fateOptionsRules(catalog).apply!(items({ stress: { value: customStress, policy: "locked" } }), {}).data;
    const wider = { ...customStress, thresholds: [{ min: 0, boxes: 3 }] };
    const result = fateOptionsRules(catalog).apply!(items({ stress: { value: wider, policy: "default" } }), first);
    expect(result.changes.map((change) => change.itemId)).toEqual(["stress"]);
    expect(projectFateSheet(result.data, catalog).harm.stress.map((track) => track.capacity)).toEqual([3, 3]);
  });

  it("reports a stress change while boxes are marked, applying the other axes", () => {
    const result = fateOptionsRules(catalog).apply!(items({
      stress: { value: customStress, policy: "locked" },
      injuries: { value: { option: "conditions" }, policy: "default" },
      allocation: { value: { option: "diamond" }, policy: "locked" },
    }), { physicalStress: [1, 2, 3] });
    expect(result.blocked).toEqual([{ itemId: "stress", labelKey: "fateTableSetup.items.stress", reasonKey: "fateTableSetup.blocked.stress" }]);
    expect(result.changes.map((change) => change.itemId)).toEqual(["injuries"]);
    expect(projectFateSheet(result.data, catalog).rules.selection).toMatchObject({ stress: "split", injuries: "conditions", allocation: "pyramid" });
  });
});

describe("the drawer's shortcuts over the slots", () => {
  it("sets the axes a recipe moves, keeping each item's policy; a new item starts locked", () => {
    const next = applyFateRecipeToOptions({ values: { stress: { value: { option: "split" }, policy: "default" } } }, "approaches", catalog);
    expect(next?.values).toEqual({
      stress: { value: { option: "split" }, policy: "default" },
      skills: { value: { option: "short-approaches" }, policy: "locked" },
    });
    expect(applyFateRecipeToOptions({}, "unified", catalog)?.values).toEqual({ stress: { value: { option: "unified" }, policy: "locked" } });
    expect(applyFateRecipeToOptions({}, "nope", catalog)).toBeNull();
  });

  it("brings a card's recipe in, custom definitions included", () => {
    const card = fateOptionsRules(catalog).apply!(items2({ stress: customStress }), {}).data;
    const recipe = (card.fateV2 as { preset: unknown }).preset;
    const next = importFateCardOptions({ values: { pointCap: { value: 3, policy: "locked" } } }, recipe, catalog);
    expect(next.values?.stress).toEqual({ value: customStress, policy: "locked" });
    expect(next.values?.skills).toEqual({ value: { option: "condensed" }, policy: "locked" });
    // The card does not buy points: the old cap is cleared, not carried over.
    expect(next.values?.pointCap).toBeUndefined();
    expect(fitsSlots(next)).toBe(true);
  });
});

function items2(values: Record<string, unknown>) {
  return fateOptionsSheetProvider.parse({ values: Object.fromEntries(Object.entries(values).map(([id, value]) => [id, { value, policy: "locked" }])) }).config;
}
