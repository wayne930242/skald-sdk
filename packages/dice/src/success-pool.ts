import { MAX_DICE_COUNT } from "./limits";
import { dieFaces, type DiceSource } from "./roller";

export interface TaggedDie {
  dieId: string;
  source: string;
  sides: number;
  originId?: string;
}
export interface PoolFace {
  face: number;
  /** Carried unchanged from an earlier roll. Both kept and freshly drawn faces count. */
  kept: boolean;
}
/** Wire evidence only. The consumer computes successes using its own pinned rules. */
export interface SuccessPoolResult {
  version: 1;
  dice: (TaggedDie & PoolFace)[];
}

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const tag = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 160;
const integer = (v: unknown, max: number): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 1 && v <= max;
function validDie(d: unknown): d is TaggedDie {
  return record(d) && tag(d.dieId) && tag(d.source) && integer(d.sides, 1000) && (d.originId === undefined || tag(d.originId));
}
export function rollSourcePool<T extends TaggedDie>(specs: readonly T[], rng: DiceSource = Math.random): (T & PoolFace)[] {
  if (specs.length > MAX_DICE_COUNT) throw new RangeError("pool-size");
  const ids = new Set<string>();
  for (const d of specs) {
    if (!validDie(d) || ids.has(d.dieId)) throw new RangeError("invalid-pool-die");
    ids.add(d.dieId);
  }
  const source = typeof rng === "function" ? dieFaces(rng) : rng;
  return specs.map((d) => {
    const face = source.draw(d.sides);
    if (!integer(face, d.sides)) throw new RangeError("invalid-pool-face");
    return { ...d, face, kept: false };
  });
}

export function decodeSuccessPoolResult(raw: unknown): SuccessPoolResult | null {
  if (!record(raw) || raw.version !== 1 || Object.keys(raw).length !== 2 || !Array.isArray(raw.dice) || raw.dice.length > MAX_DICE_COUNT) return null;
  const dice: SuccessPoolResult["dice"] = [], ids = new Set<string>();
  for (const v of raw.dice as unknown[]) {
    if (!record(v) || !validDie(v) || ids.has(v.dieId) || !integer(v.face, v.sides) || typeof v.kept !== "boolean" ||
      Object.keys(v).some((k) => !["dieId", "source", "sides", "originId", "face", "kept"].includes(k))) return null;
    ids.add(v.dieId);
    dice.push({ dieId: v.dieId, source: v.source, sides: v.sides, face: v.face, kept: v.kept, ...(v.originId !== undefined && { originId: v.originId }) });
  }
  return { version: 1, dice };
}
export function encodeSuccessPoolResult(dice: readonly (TaggedDie & PoolFace)[]): SuccessPoolResult {
  const result = decodeSuccessPoolResult({ version: 1, dice });
  if (!result) throw new RangeError("invalid-pool-result");
  return result;
}

/** Successes one face scores in a success pool: 6–9 one, 10–12 two, anything lower none. */
export function successPoolFaceScore(face: number): number {
  return Number(face >= 6) + Number(face >= 10);
}

/**
 * A success-pool roll as a chat row stores it: the ordered die evidence and what counts beside it.
 * A reader tallies successes from the faces itself (`successPoolTally`) and never reads a total.
 */
export interface SuccessPoolRow extends SuccessPoolResult {
  /** Successes that come without a die (an automatic success). */
  bonus?: number;
  /** Sources whose faces are shown but score nothing on this roll (ammunition dice). */
  uncounted?: string[];
}

const MAX_BONUS = 9;

/** The row's pool, or null when anything in it is malformed or unexpected. */
export function decodeSuccessPoolRow(raw: unknown): SuccessPoolRow | null {
  if (!record(raw)) return null;
  const { bonus, uncounted, ...evidence } = raw;
  const pool = decodeSuccessPoolResult(evidence);
  if (!pool) return null;
  if (bonus !== undefined && !(typeof bonus === "number" && Number.isSafeInteger(bonus) && bonus >= 0 && bonus <= MAX_BONUS)) return null;
  if (uncounted !== undefined && !(Array.isArray(uncounted) && uncounted.length <= 16 && uncounted.every(tag))) return null;
  return {
    ...pool,
    ...(typeof bonus === "number" && bonus > 0 && { bonus }),
    ...(Array.isArray(uncounted) && uncounted.length > 0 && { uncounted: [...new Set(uncounted as string[])] }),
  };
}

/** Successes (faces plus `bonus`) and banes (ones) of the counted dice. */
export function successPoolTally(row: SuccessPoolRow): { successes: number; banes: number } {
  const skip = new Set(row.uncounted ?? []);
  let successes = row.bonus ?? 0;
  let banes = 0;
  for (const die of row.dice) {
    if (skip.has(die.source)) continue;
    successes += successPoolFaceScore(die.face);
    if (die.face === 1) banes += 1;
  }
  return { successes, banes };
}

/**
 * The success pool of a stored simple roll, only when its faces and successes agree with what the
 * row's `rolls` and `total` say (old readers show those); null for anything else.
 */
export function readSuccessPoolRoll(
  raw: unknown,
  rolls: readonly unknown[],
  total: unknown,
): { pool: SuccessPoolRow; successes: number; banes: number } | null {
  const pool = decodeSuccessPoolRow(raw);
  if (!pool || rolls.length !== pool.dice.length || pool.dice.some((die, index) => rolls[index] !== die.face)) return null;
  const tally = successPoolTally(pool);
  return tally.successes === total ? { pool, ...tally } : null;
}
