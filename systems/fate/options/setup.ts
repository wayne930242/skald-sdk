import { readSetupPolicy, type TableSetupConfig, type TableSetupItem, type TableSetupOptions, type TableSetupValue } from "@skald/sheet-sdk/modules/systems";
import { FATE_CUSTOM_OPTION, fateCustomValue, readFateAxisValue, type FateAxisValue } from "../domain/custom";
import { applyFateRecipe, FATE_PRESET_AXES, fateAxisOptions, resolveFateRules, type FatePresetAxis, type FatePresetCatalog, type FatePresetSelection } from "../domain/presets";
import { readFateSheetPreset } from "../sheet/presets/sheet-state";
import {
  FATE_NEW_ITEM_POLICY,
  FATE_TABLE_SETUP_ID,
  fateLegacyOptions,
  fateTableSetupItemKey,
  fateTableSetupItemScope,
  fateTableSetupOptionKey,
  parseFateTableSetup,
} from "../table-setup/config";
import { FATE_POINT_SLOTS, type FatePointSlot } from "./encoders";

/**
 * A table's Fate recipe as its setup gives it (ADR 0031, W3): each axis slot's value (a catalog
 * pick or a custom definition) and the point numbers, with their policies. An older setup's part
 * (`config.system["fate-condensed"]`) reads into the same items; values in `config.options` win.
 */
export interface FateSetupItems {
  readonly axes: Readonly<Partial<Record<FatePresetAxis, TableSetupValue<FateAxisValue>>>>;
  readonly points: Readonly<Partial<Record<FatePointSlot, TableSetupValue<number>>>>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const positiveInteger = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;

/** The Fate items of option values: the slots Fate knows, with values that read; others are left out. */
export function readFateOptionItems(values: unknown): FateSetupItems {
  const axes: Partial<Record<FatePresetAxis, TableSetupValue<FateAxisValue>>> = {};
  const points: Partial<Record<FatePointSlot, TableSetupValue<number>>> = {};
  if (!isRecord(values)) return { axes, points };
  for (const axis of FATE_PRESET_AXES) {
    const item = Object.hasOwn(values, axis) ? values[axis] : undefined;
    const policy = isRecord(item) ? readSetupPolicy(item.policy) : undefined;
    const value = isRecord(item) ? readFateAxisValue(axis, item.value) : null;
    if (policy && value) axes[axis] = { value, policy };
  }
  for (const key of FATE_POINT_SLOTS) {
    const item = Object.hasOwn(values, key) ? values[key] : undefined;
    const policy = isRecord(item) ? readSetupPolicy(item.policy) : undefined;
    if (policy && isRecord(item) && positiveInteger(item.value)) points[key] = { value: item.value, policy };
  }
  return { axes, points };
}

/** The recipe a table's setup gives, whichever form it is stored in. */
export function readFateSetupItems(config: TableSetupConfig | null | undefined): FateSetupItems {
  if (!config) return { axes: {}, points: {} };
  const legacy = config.system?.[FATE_TABLE_SETUP_ID];
  const older = legacy === undefined ? {} : fateLegacyOptions(parseFateTableSetup(legacy).config);
  return readFateOptionItems({ ...older, ...config.options?.values });
}

export interface FateSetupLocks {
  readonly axes: Readonly<Partial<Record<FatePresetAxis, FateAxisValue>>>;
  readonly overrides: Readonly<Partial<Record<FatePointSlot, number>>>;
}

/** The locked items and their values (D1, D2): what a table copy's recipe dialog cannot change. */
export function fateSetupLocks(items: FateSetupItems): FateSetupLocks {
  const axes: Partial<Record<FatePresetAxis, FateAxisValue>> = {};
  const overrides: Partial<Record<FatePointSlot, number>> = {};
  for (const axis of FATE_PRESET_AXES) if (items.axes[axis]?.policy === "locked") axes[axis] = items.axes[axis].value;
  for (const key of FATE_POINT_SLOTS) if (items.points[key]?.policy === "locked") overrides[key] = items.points[key].value;
  return { axes, overrides };
}

/** The items for the invite page and the sheet's prompt: axes in catalog order, then the points. */
export function summarizeFateSetupItems(items: FateSetupItems): TableSetupItem[] {
  const summary: TableSetupItem[] = [];
  for (const axis of FATE_PRESET_AXES) {
    const item = items.axes[axis];
    if (!item) continue;
    summary.push({
      id: axis, labelKey: fateTableSetupItemKey(axis), valueLabelKey: fateTableSetupOptionKey(axis, item.value.option),
      policy: item.policy, scope: fateTableSetupItemScope(axis),
    });
  }
  for (const key of FATE_POINT_SLOTS) {
    const item = items.points[key];
    if (!item) continue;
    summary.push({
      id: key, labelKey: fateTableSetupItemKey(key), valueLabelKey: "fateTableSetup.points", values: { value: item.value },
      policy: item.policy, scope: fateTableSetupItemScope(key),
    });
  }
  return summary;
}

/** The option values with one item set (its policy kept, else a new item's) or left to the player. */
function withItem(config: TableSetupOptions, id: string, value: unknown): TableSetupOptions {
  const values = { ...config.values };
  if (value === undefined) delete values[id];
  else values[id] = { value, policy: config.values?.[id]?.policy ?? FATE_NEW_ITEM_POLICY };
  return { ...config, values };
}

/** The recipe the setup gives a new card: the default preset's axes with the set items over them. */
export function fateSetupSelection(items: FateSetupItems, catalog: FatePresetCatalog): FatePresetSelection {
  const preset = catalog.presets.find((entry) => entry.id === catalog.defaultPreset) ?? catalog.presets[0];
  const selection = { ...preset.axes };
  for (const axis of FATE_PRESET_AXES) {
    const item = items.axes[axis];
    if (item) selection[axis] = item.value.option;
  }
  return selection;
}

/**
 * A recipe shortcut (`catalog.recipes`) over the option values: each axis it moves is set to the
 * catalog option, keeping the item's policy; the rest stay. Null when the recipe does not apply.
 */
export function applyFateRecipeToOptions(config: TableSetupOptions, recipeId: string, catalog: FatePresetCatalog): TableSetupOptions | null {
  const current = fateSetupSelection(readFateOptionItems(config.values), catalog);
  // A custom axis stays itself unless the recipe moves it; the catalog check skips it.
  const result = applyFateRecipe(current, recipeId, catalog);
  if (!result.ok) return null;
  let next = config;
  for (const axis of FATE_PRESET_AXES) {
    if (result.selection[axis] !== current[axis]) next = withItem(next, axis, { option: result.selection[axis] });
  }
  return next;
}

/**
 * A card's recipe (`fateV2.preset`) as the table's option values: every axis as the card plays it
 * (its catalog option or its own definition) and the point numbers it uses, policies kept where
 * the setup had the item. Point numbers the card does not use are cleared, not carried over.
 */
export function importFateCardOptions(config: TableSetupOptions, recipe: unknown, catalog: FatePresetCatalog): TableSetupOptions {
  const preset = readFateSheetPreset({ fateV2: { preset: recipe } });
  const { rules } = resolveFateRules(catalog, preset);
  let next = config;
  for (const axis of FATE_PRESET_AXES) {
    const option = rules.selection[axis];
    const value = option === FATE_CUSTOM_OPTION ? fateCustomValue(axis, rules[axis]) : { option };
    if (value && (option === FATE_CUSTOM_OPTION || fateAxisOptions(catalog, axis).some((entry) => entry.id === option))) next = withItem(next, axis, value);
  }
  for (const key of FATE_POINT_SLOTS) {
    const value = preset.overrides?.[key];
    next = withItem(next, key, rules.allocation.kind === "pointBuy" && positiveInteger(value) ? value : undefined);
  }
  return next;
}
