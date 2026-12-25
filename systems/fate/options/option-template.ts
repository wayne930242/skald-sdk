import type { OptionTemplateAdapter, OptionTemplateLoadInput, SheetOptionSlot, TableSetupConfig, TableSetupValue } from "@skald/sheet-sdk/modules/systems";
import { fitsSlot } from "@skald/sheet-sdk/modules/sheet-options";
import { FATE_PRESET_AXES, type FatePresetAxis } from "../domain/presets";
import {
  FATE_POINT_OVERRIDES,
  FATE_TABLE_SETUP_ID,
  fateLegacyOptions,
  parseFateTableSetup,
  type FatePointOverride,
  type FateTableSetupConfig,
} from "../table-setup/config";

/**
 * Fate Condensed's option templates (ADR 0031, W5). The values are the built-in template's own
 * slots (the recipe's 7 axes and the point numbers), so the generic slots, check and load apply.
 * What Fate adds is the older setup part (`config.system["fate-condensed"]`, W3): the load reads it
 * into the slots first, as the setup drawer does, so the loaded values replace those items rather
 * than sit beside an older copy that says otherwise.
 */

type Writable<T> = { -readonly [K in keyof T]: T[K] };

const isAxis = (id: string): id is FatePresetAxis => (FATE_PRESET_AXES as readonly string[]).includes(id);
const isPoint = (id: string): id is FatePointOverride => (FATE_POINT_OVERRIDES as readonly string[]).includes(id);

function withSystemPart(config: TableSetupConfig, part: unknown): TableSetupConfig {
  const system: Record<string, unknown> = { ...config.system };
  if (part === undefined) delete system[FATE_TABLE_SETUP_ID];
  else system[FATE_TABLE_SETUP_ID] = part;
  const next: Writable<TableSetupConfig> = { ...config, system };
  if (Object.keys(system).length === 0) delete next.system;
  return next;
}

/**
 * The older part read into `config.options` when the slots take every item it gives (values
 * already in the options win), and dropped; the draft as it is otherwise. Same rule as the drawer.
 */
function readOlderPartWhole(config: TableSetupConfig, slots: readonly SheetOptionSlot[]): TableSetupConfig {
  const part = config.system?.[FATE_TABLE_SETUP_ID];
  if (part === undefined) return config;
  const legacy = fateLegacyOptions(parseFateTableSetup(part).config);
  const byId = new Map(slots.map((slot) => [slot.id, slot]));
  if (!Object.entries(legacy).every(([id, item]) => byId.has(id) && fitsSlot(byId.get(id)!, item.value))) return config;
  const values = { ...legacy, ...config.options?.values };
  const next = withSystemPart(config, undefined);
  return Object.keys(values).length > 0 ? { ...next, options: { ...config.options, values } } : next;
}

/**
 * An older part the slots cannot take whole: each item a loaded slot replaces leaves it, and its
 * policy goes to the slot, unless the options already give one. The rest of the part stays.
 */
function handOverReplacedItems(config: TableSetupConfig, replaced: readonly string[]): TableSetupConfig {
  const part = config.system?.[FATE_TABLE_SETUP_ID];
  if (part === undefined) return config;
  const older = parseFateTableSetup(part).config;
  const legacy = fateLegacyOptions(older);
  const moved = replaced.filter((id) => Object.hasOwn(legacy, id));
  if (moved.length === 0) return config;
  const selection: Partial<Record<FatePresetAxis, TableSetupValue<string>>> = { ...older.selection };
  const overrides: Partial<Record<FatePointOverride, TableSetupValue<number>>> = { ...older.overrides };
  const values: Record<string, TableSetupValue> = { ...config.options?.values };
  for (const id of moved) {
    if (!Object.hasOwn(values, id)) values[id] = legacy[id];
    if (isAxis(id)) delete selection[id];
    if (isPoint(id)) delete overrides[id];
  }
  const rest: FateTableSetupConfig = { ...(older.presetId ? { presetId: older.presetId } : {}), selection, overrides };
  const empty = !rest.presetId && Object.keys(selection).length === 0 && Object.keys(overrides).length === 0;
  return { ...withSystemPart(config, empty ? undefined : rest), options: { ...config.options, values } };
}

/** The ids of the values the generic load will take: a slot of that id takes the value. */
function replacedIds(input: Pick<OptionTemplateLoadInput, "values" | "slots">): string[] {
  const byId = new Map(input.slots.map((slot) => [slot.id, slot]));
  return Object.entries(input.values).flatMap(([id, value]) => (byId.has(id) && fitsSlot(byId.get(id)!, value) ? [id] : []));
}

export const fateOptionTemplate: OptionTemplateAdapter = {
  async load(input) {
    const read = readOlderPartWhole(input.config, input.slots);
    return input.loadValues(handOverReplacedItems(read, replacedIds(input)));
  },
};
