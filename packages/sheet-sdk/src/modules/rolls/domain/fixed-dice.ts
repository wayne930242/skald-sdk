import type { FixedDie } from "./roll-context-types";

/**
 * A random source that lands each die on the next given face, in order (`rollSingleDie` maps
 * [0, 1) to a face: `floor(r * sides) + 1`, or `floor(r * 3) - 1` for Fudge dice): a result-only
 * roll on faces already rolled. Past the given faces it throws: a result-only roll that asks for
 * more dice than it names is a bug.
 */
export function fixedDiceRandom(dice: readonly FixedDie[]): () => number {
  let index = 0;
  return () => {
    const die = dice[index++];
    if (!die) throw new RangeError("A result-only roll rolled more dice than it gave faces for");
    return die.sides === "F" ? (die.face + 1.5) / 3 : (die.face - 0.5) / die.sides;
  };
}
