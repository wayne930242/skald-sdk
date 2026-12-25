import { useLayoutEffect } from "react";
import type { RollFollowUpCharacter } from "@skald/sheet-sdk/modules/rolls/ui/roll-panel/roll-follow-ups";


type LiveCharacter = Pick<RollFollowUpCharacter, "data" | "setField">;
type Data = Record<string, unknown>;

export function readPath(data: Data, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) =>
    value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Data)[key] : undefined, data);
}

function setValueByPath(data: Data, path: string, value: unknown): Data {
  const parts = path.split(".");
  const result = { ...data };
  let current = result;
  for (const part of parts.slice(0, -1)) {
    const child = current[part];
    const copy = typeof child === "object" ? { ...(child as Data) } : {};
    current[part] = copy;
    current = copy;
  }
  current[parts[parts.length - 1]] = value;
  return result;
}

interface LiveEntry {
  /** The character as its latest render handed it to a follow-up. */
  rendered: LiveCharacter;
  /**
   * The data after this plugin's own writes, while the render it was written over is still the
   * latest one: `setField` writes the sheet at once, the next render's data comes later.
   */
  written?: { over: Data; data: Data };
}

// One entry per sheet: the runtime's `setField` stays the same across its renders
const live = new WeakMap<LiveCharacter["setField"], LiveEntry>();

function entryOf(character: LiveCharacter): LiveEntry {
  let entry = live.get(character.setField);
  if (!entry) {
    entry = { rendered: character };
    live.set(character.setField, entry);
  }
  return entry;
}

/** Keeps the sheet's latest render where a follow-up's write in flight reads it (`liveData`). */
export function useLiveSheet(character: LiveCharacter | null) {
  useLayoutEffect(() => {
    if (character) entryOf(character).rendered = character;
  });
}

/**
 * The sheet's data now: the latest render's, with the writes a follow-up made since it on top. A
 * follow-up that awaited a roll reads this rather than the data it rendered with, so two follow-ups
 * applying in turn each apply against what the other left.
 */
export function liveData(character: LiveCharacter): Data {
  const { rendered, written } = entryOf(character);
  const data = rendered.data;
  return written && written.over === data ? written.data : data;
}

/** Writes one path through the sheet's `setField` and keeps `liveData` in step with it. */
export function writeLive(character: LiveCharacter, path: string, value: unknown) {
  const entry = entryOf(character);
  const over = entry.rendered.data;
  const current = liveData(character);
  const next = typeof value === "function" ? (value as (prev: unknown) => unknown)(readPath(current, path)) : value;
  character.setField(path, value);
  entry.written = { over, data: setValueByPath(current, path, next) };
}
