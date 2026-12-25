/**
 * Press-and-hold speed for number controls, shared by the − / + buttons and ↑ / ↓.
 * A hold repeats one step every 80 ms (12.5 a second: each value is still readable). After
 * 1.4 s held it moves in fives every 150 ms (about 33 a second), after 2.9 s in tens.
 * Accelerated steps land on multiples of their size, so the numbers that fly past are round.
 */
export const HOLD_STAGES = [
  { from: 0, size: 1, interval: 80 },
  { from: 1400, size: 5, interval: 150 },
  { from: 2900, size: 10, interval: 150 },
] as const;

export type HoldStage = (typeof HOLD_STAGES)[number];

export function holdStage(heldMs: number): HoldStage {
  let stage: HoldStage = HOLD_STAGES[0];
  for (const candidate of HOLD_STAGES) if (heldMs >= candidate.from) stage = candidate;
  return stage;
}

/** Shift + ↑/↓ moves this many steps at once. */
export const SHIFT_STEP = 10;

/** How far a value moves for one arrow key event: `units` steps, snapped to a multiple of `units`. */
export type ArrowMove = { direction: 1 | -1; units: number; snap: boolean };

type KeyLike = {
  key: string;
  repeat: boolean;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
};

type HoldState = { key: string; startedAt: number; steppedAt: number };

const holds = new WeakMap<object, HoldState>();

/**
 * Reads one ↑/↓ key event on `target`. Holding the key down makes the operating system send
 * repeats at its own rate; this paces them to HOLD_STAGES so a held key speeds up exactly as a
 * held button does. Returns the move to take, `"skip"` for a repeat that comes before its
 * stage's interval (the caller still prevents the default, so nothing else steps), or `null`
 * for a key that is not a plain or Shift ↑/↓.
 */
export function readArrowHold(
  target: object,
  event: KeyLike,
  now: number = performance.now(),
): ArrowMove | "skip" | null {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return null;
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  const direction = event.key === "ArrowUp" ? 1 : -1;
  const held = holds.get(target);
  if (!event.repeat || !held || held.key !== event.key) {
    holds.set(target, { key: event.key, startedAt: now, steppedAt: now });
    return event.shiftKey ? { direction, units: SHIFT_STEP, snap: true } : { direction, units: 1, snap: false };
  }
  const stage = holdStage(now - held.startedAt);
  if (now - held.steppedAt < stage.interval) return "skip";
  held.steppedAt = now;
  const units = event.shiftKey ? Math.max(SHIFT_STEP, stage.size) : stage.size;
  return { direction, units, snap: units > 1 };
}

/** `value` moved `units` steps of `step`; with `snap`, only as far as the next multiple of `units` steps. */
export function arrowTarget(value: number, step: number, move: ArrowMove): number {
  const span = step * move.units;
  if (!move.snap || move.units <= 1) return value + move.direction * span;
  const ratio = value / span;
  const snapped = move.direction > 0 ? Math.floor(ratio + 1e-9) + 1 : Math.ceil(ratio - 1e-9) - 1;
  return Number((snapped * span).toFixed(10));
}
