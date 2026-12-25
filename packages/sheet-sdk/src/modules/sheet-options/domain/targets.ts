import {
  sheetOptionRef,
  type SheetOptionEncoder,
  type SheetOptionPreset,
  type SheetOptionSlot,
  type SheetOptionsPluginLoader,
} from "@skald/sheet-sdk/modules/systems";
import { dataTargets } from "./read";
import { isRecord } from "./values";

/** Keys a data path may never name: they reach an object's prototype. */
const FORBIDDEN = new Set(["__proto__", "prototype", "constructor"]);

function segments(path: string): string[] {
  const parts = path.split(".");
  if (parts.some((part) => part === "" || FORBIDDEN.has(part))) throw new Error(`Invalid data path "${path}"`);
  return parts;
}

/** The value at a dotted path of a card's data; undefined when any step is missing. */
export function readDataPath(data: Record<string, unknown>, path: string): unknown {
  let current: unknown = data;
  for (const part of path.split(".")) {
    if (FORBIDDEN.has(part) || !isRecord(current) || !Object.hasOwn(current, part)) return undefined;
    current = current[part];
  }
  return current;
}

/** A copy of `data` with `value` at the dotted path; objects on the way are copied, never shared. */
export function writeDataPath(data: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
  const [head, ...rest] = segments(path);
  if (rest.length === 0) return { ...data, [head]: value };
  const child = Object.hasOwn(data, head) && isRecord(data[head]) ? data[head] : {};
  return { ...data, [head]: writeDataPath(child, rest.join("."), value) };
}

/** Every encoder the slots name, by reference, loaded from their plugins; unknown ones are left out. */
export async function loadSlotEncoders(
  slots: readonly SheetOptionSlot[],
  loadPlugin: SheetOptionsPluginLoader,
): Promise<Map<string, SheetOptionEncoder>> {
  const refs = new Set(slots.flatMap((slot) => dataTargets(slot).flatMap((target) => (target.encode ? [target.encode] : []))));
  const found = new Map<string, SheetOptionEncoder>();
  await Promise.all([...refs].map(async (ref) => {
    const parts = sheetOptionRef(ref);
    const encoder = parts ? (await loadPlugin(parts.namespace))?.encoders?.[parts.name] : undefined;
    if (encoder) found.set(ref, encoder);
  }));
  return found;
}

/**
 * The presets each slot can start from, by slot id, from the System catalogs the slots name; a
 * catalog that is missing or fails to load offers none (the slot's default still is).
 */
export async function loadSlotPresets(
  slots: readonly SheetOptionSlot[],
  loadPlugin: SheetOptionsPluginLoader,
  systemSlug: string,
): Promise<Record<string, readonly SheetOptionPreset[]>> {
  const found: Record<string, readonly SheetOptionPreset[]> = {};
  await Promise.all(slots.map(async (slot) => {
    const parts = slot.presets ? sheetOptionRef(slot.presets.catalog) : null;
    if (!parts) return;
    try {
      const catalog = (await loadPlugin(parts.namespace))?.catalogs?.[parts.name];
      if (catalog) found[slot.id] = await catalog(systemSlug);
    } catch {
      // A catalog that fails to load offers no presets; the slot's default is still there.
    }
  }));
  return found;
}

/**
 * What a value writes onto a card: one entry per `data` target, encoded when it names an
 * encoder, and the table itself at each lookup target's `data` (the copy `resolveLookups` reads).
 * Wizard targets are the wizard's. Throws when a named encoder was not loaded, so a card never
 * gets a value in the wrong shape.
 */
export function encodeOptionTargets(
  slot: SheetOptionSlot,
  value: unknown,
  encoders: ReadonlyMap<string, SheetOptionEncoder>,
): { path: string; value: unknown }[] {
  return slot.targets.flatMap((target): { path: string; value: unknown }[] => {
    if (!("data" in target)) return [];
    if ("lookup" in target || !target.encode) return [{ path: target.data, value }];
    const encoder = encoders.get(target.encode);
    if (!encoder) throw new Error(`Sheet option encoder ${target.encode} is not loaded`);
    return [{ path: target.data, value: encoder.encode(value) }];
  });
}

/** `data` with the slot's value written at every data and lookup target. */
export function writeOptionTargets(
  slot: SheetOptionSlot,
  value: unknown,
  data: Record<string, unknown>,
  encoders: ReadonlyMap<string, SheetOptionEncoder>,
): Record<string, unknown> {
  return encodeOptionTargets(slot, value, encoders).reduce((card, target) => writeDataPath(card, target.path, target.value), data);
}
