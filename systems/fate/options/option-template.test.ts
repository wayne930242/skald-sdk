// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  TABLE_SETUP_SCHEMA,
  type OptionTemplateLoadResult,
  type OptionTemplateValues,
  type TableSetupConfig,
  type TableSetupOptions,
} from "@skald/sheet-sdk/modules/systems";
import { fitsSlot, readSheetOptions } from "@skald/sheet-sdk/modules/sheet-options";
import optionsJson from "@skald/system-fate/data/fate-condensed/options.json";
import { FATE_CUSTOM_OPTION, type FateAxisValue } from "../domain/custom";
import { fateSheetOptions } from "./entry";
import { fateOptionTemplate } from "./option-template";

// ADR 0031: loading an option template into a Fate table. An older setup's
// `config.system["fate-condensed"]` is read into the slots first, then the values load over it,
// and only the parts of the older setup the loaded slots replace leave the draft.

const slots = readSheetOptions(optionsJson).slots;
const from = { templateId: "tpl-1", versionId: "ver-1", name: "Split stress" };
const target = { templateVersionId: "fate-v2", rules: {}, options: optionsJson };
const customStress: FateAxisValue<"stress"> = { option: FATE_CUSTOM_OPTION, tracks: "split", thresholds: [{ min: 0, boxes: 2 }, { min: 2, boxes: 5 }] };

/**
 * A stand-in for the host's generic load (`modules/table-setup`): each value its slot takes joins `config.options`, keeping the draft's policy, else 預設.
 */
function genericLoad(values: OptionTemplateValues) {
  return (config: TableSetupConfig): OptionTemplateLoadResult => {
    const next: Record<string, NonNullable<TableSetupOptions["values"]>[string]> = { ...config.options?.values };
    const loaded: string[] = [];
    for (const [id, value] of Object.entries(values)) {
      const slot = slots.find((each) => each.id === id);
      if (!slot || !fitsSlot(slot, value)) continue;
      next[id] = { value, policy: config.options?.values?.[id]?.policy ?? "default" };
      loaded.push(id);
    }
    return { config: { ...config, options: { ...config.options, from, values: next } }, issues: [], loaded };
  };
}

const load = (config: TableSetupConfig, values: OptionTemplateValues) =>
  fateOptionTemplate.load({ config, values, from, target, slots, loadValues: genericLoad(values) });

const draft = (fate: unknown, extra: Partial<TableSetupConfig> = {}): TableSetupConfig =>
  ({ schema: TABLE_SETUP_SCHEMA, system: { "fate-condensed": fate, other: { keep: 1 } }, ...extra });

describe("Fate's option template adapter", () => {
  it("is registered for the Fate Condensed System and checks with the template's own slots", async () => {
    const adapter = await fateSheetOptions.optionTemplates!["fate-condensed"]();
    expect(adapter).toBe(fateOptionTemplate);
    // Fate's option slots are the template's: the generic slots and check apply.
    expect(adapter.slots).toBeUndefined();
    expect(adapter.validate).toBeUndefined();
  });

  it("reads an older part whole into the slots when they take all of it, and loads over it", async () => {
    const result = await load(draft({
      presetId: "condensed-standard",
      selection: { stress: { value: "unified", policy: "locked" }, allocation: { value: "point-buy", policy: "default" } },
      overrides: { pointBudget: { value: 25, policy: "locked" } },
    }), { stress: customStress });
    expect(result.issues).toEqual([]);
    expect(result.loaded).toEqual(["stress"]);
    expect(result.config.system).toEqual({ other: { keep: 1 } });
    expect(result.config.options?.values).toEqual({
      stress: { value: customStress, policy: "locked" },
      allocation: { value: { option: "point-buy" }, policy: "default" },
      pointBudget: { value: 25, policy: "locked" },
    });
  });

  it("removes from an older part it cannot read whole only the items the loaded slots replace, keeping their policy", async () => {
    // A point budget of 200 is more than the slot takes, so the drawer keeps the older part as it is.
    const older = {
      presetId: "condensed-standard",
      selection: { stress: { value: "unified", policy: "locked" }, allocation: { value: "point-buy", policy: "default" } },
      overrides: { pointBudget: { value: 200, policy: "locked" } },
    };
    const result = await load(draft(older), { stress: customStress, pointCap: 3 });
    expect(result.config.system).toEqual({
      "fate-condensed": {
        presetId: "condensed-standard",
        selection: { allocation: { value: "point-buy", policy: "default" } },
        overrides: { pointBudget: { value: 200, policy: "locked" } },
      },
      other: { keep: 1 },
    });
    expect(result.config.options?.values).toEqual({
      stress: { value: customStress, policy: "locked" },
      pointCap: { value: 3, policy: "default" },
    });

    const budget = await load(draft(older), { pointBudget: 30 });
    expect(budget.config.system?.["fate-condensed"]).toEqual({
      presetId: "condensed-standard",
      selection: older.selection,
      overrides: {},
    });
    expect(budget.config.options?.values).toEqual({ pointBudget: { value: 30, policy: "locked" } });
  });

  it("drops an older part left with nothing, and leaves one the load does not touch", async () => {
    const older = { selection: { stress: { value: "unified", policy: "default" } }, overrides: { pointBudget: { value: 200, policy: "locked" } } };
    const both = await load(draft(older), { stress: customStress, pointBudget: 30 });
    expect(both.config.system).toEqual({ other: { keep: 1 } });
    const none = await load(draft(older), { pointCap: 3 });
    expect(none.config.system?.["fate-condensed"]).toEqual(older);
  });

  it("loads a draft without an older part as the generic load does, each new item 預設", async () => {
    const config: TableSetupConfig = { schema: TABLE_SETUP_SCHEMA };
    const result = await load(config, { stress: customStress });
    expect(result).toEqual(genericLoad({ stress: customStress })(config));
    expect(result.config.options?.values).toEqual({ stress: { value: customStress, policy: "default" } });
  });
});
