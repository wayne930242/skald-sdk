import { parseDiceExpression } from "./parser";

/** The caller supplies die faces; the play domain never generates randomness. */
export type RollDie = (sides: number) => number;

interface DiceGroup {
  count: number;
  sides: number;
  sign: 1 | -1;
}

export interface BoundedDice {
  constant: number;
  dice: DiceGroup[];
  min: number;
  max: number;
}

/** Only bounded, additive numeric dice are meaningful for these rules. */
export function parseBoundedDice(input: string): BoundedDice | null {
  const flat = input.trim();
  if (/^[+-]?\d+$/.test(flat)) {
    const value = Number(flat);
    return Number.isSafeInteger(value) ? { constant: value, dice: [], min: value, max: value } : null;
  }
  const parsed = parseDiceExpression(flat.replace(/^\+/, ""));
  if (!parsed || parsed.multiplier !== 1) return null;
  const dice: DiceGroup[] = [];
  let min = parsed.modifier;
  let max = parsed.modifier;
  for (const die of parsed.dice) {
    if (die.sides === "F" || die.modifiers) return null;
    const sign = die.sign === -1 ? -1 : 1;
    dice.push({ count: die.count, sides: die.sides, sign });
    min += sign === 1 ? die.count : -die.count * die.sides;
    max += sign === 1 ? die.count * die.sides : -die.count;
  }
  return Number.isSafeInteger(min) && Number.isSafeInteger(max)
    ? { constant: parsed.modifier, dice, min, max }
    : null;
}

export function dieFace(rollDie: RollDie, sides: number): number {
  const face = rollDie(sides);
  if (!Number.isInteger(face) || face < 1 || face > sides) {
    throw new RangeError(`Expected a d${sides} face, got ${face}`);
  }
  return face;
}

export function totalDice(expression: BoundedDice, rollDie: RollDie): number {
  let total = expression.constant;
  for (const { sides, count, sign } of expression.dice) {
    for (let i = 0; i < count; i += 1) total += sign * dieFace(rollDie, sides);
  }
  return total;
}

export function assertNonnegativeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`Invalid ${label}: ${value}`);
}
