import type { RollFollowUpCharacter } from "../roll-follow-ups";
import { liveData, readPath, writeLive } from "../live-sheet";

/** One write a follow-up made, so its undo puts it back. */
export interface AppliedChange {
  path: string;
  before: unknown;
  after: unknown;
}

/**
 * Writes through the sheet's own write path (`setField` → Yjs). Records each path's value before,
 * as the sheet holds it now (`liveData`: another follow-up may have written since this render), so
 * the undo restores it.
 */
export function applyWrites(
  character: Pick<RollFollowUpCharacter, "data" | "setField">,
  writes: object,
): AppliedChange[] {
  const data = liveData(character);
  const changes = Object.entries(writes as Record<string, unknown>).map(([path, after]) => ({
    path,
    before: readPath(data, path),
    after,
  }));
  for (const change of changes) writeLive(character, change.path, change.after);
  return changes;
}

/** Marks a list item the undo removes. */
const ABSENT = Symbol("absent");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Plain-data equality (sheet values are JSON from Yjs), with object keys in any order. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, index) => sameValue(item, b[index]));
  if (isRecord(a) && isRecord(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((key) => sameValue(a[key], b[key]));
  }
  return false;
}

/** Identify a list item by its string id when present, otherwise by its whole value. */
function itemKey(item: unknown): string {
  return isRecord(item) && typeof item.id === "string" ? `id:${item.id}` : `value:${JSON.stringify(sortedValue(item))}`;
}

function sortedValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedValue);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedValue(value[key])]));
}

/**
 * Takes one list change back off the current list: an item the change added is removed (when it is
 * still as added), an item it changed is reverted field by field, an item it removed comes back.
 * Every other item, and every edit made since, is kept.
 */
function revertList(before: readonly unknown[], after: readonly unknown[], current: readonly unknown[]): unknown[] {
  const beforeByKey = new Map(before.map((item) => [itemKey(item), item]));
  const afterByKey = new Map(after.map((item) => [itemKey(item), item]));
  const next = current.flatMap((item) => {
    const key = itemKey(item);
    const was = beforeByKey.get(key);
    const made = afterByKey.get(key);
    if (made === undefined || (was !== undefined && sameValue(was, made))) return [item];
    const reverted = revertValue(was === undefined ? ABSENT : was, made, item);
    return reverted === ABSENT ? [] : [reverted];
  });
  // An item the change removed comes back where it stood: before the next item that followed it
  const order = [...beforeByKey.keys()];
  order.forEach((key, index) => {
    if (afterByKey.has(key) || next.some((item) => itemKey(item) === key)) return;
    const following = new Set(order.slice(index + 1));
    const at = next.findIndex((item) => following.has(itemKey(item)));
    next.splice(at < 0 ? next.length : at, 0, beforeByKey.get(key));
  });
  return next;
}

/**
 * The value a path goes back to on undo, from its value now: a number moves back by what the
 * follow-up changed, a list loses only what the follow-up did to it,
 * an object reverts key by key, and anything else (a flag) is restored only while it still holds
 * what the follow-up wrote: a flag someone changed since is theirs.
 */
function revertValue(before: unknown, after: unknown, current: unknown): unknown {
  if (typeof before === "number" && typeof after === "number") {
    return (typeof current === "number" && Number.isFinite(current) ? current : after) + (before - after);
  }
  if (Array.isArray(after) && (before === undefined || before === ABSENT || Array.isArray(before)) && Array.isArray(current)) {
    const next = revertList(Array.isArray(before) ? before : [], after, current);
    return !Array.isArray(before) && next.length === 0 ? before : next;
  }
  if (isRecord(before) && isRecord(after) && isRecord(current)) {
    const next: Record<string, unknown> = { ...current };
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (sameValue(before[key], after[key])) continue;
      const value = revertValue(before[key], after[key], current[key]);
      if (value === undefined) delete next[key];
      else next[key] = value;
    }
    return next;
  }
  return sameValue(current, after) ? before : current;
}

/**
 * Undoes changes, last first, reverting only what each change did (see `revertValue`): an edit
 * made since the apply survives the undo.
 */
export function revertChanges(character: Pick<RollFollowUpCharacter, "data" | "setField">, changes: readonly AppliedChange[]) {
  for (const change of [...changes].reverse()) {
    const { before, after } = change;
    writeLive(character, change.path, (current: unknown) => revertValue(before, after, current));
  }
}
