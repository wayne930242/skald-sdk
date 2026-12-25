/**
 * Roll tables (SDK, pure): a table rolls one die (d6, d66 or dN) and reads the row whose range holds
 * the result. Rows may span several results (`min`–`max`), which is how a table weights them.
 * No randomness of its own: callers pass `random` (`Math.random` in play, a fixed sequence in tests).
 */

/** The die a table rolls: a d66 reads two d6 as tens and units (11–66). */
export type RollTableDie = { kind: "d6" } | { kind: "d66" } | { kind: "dN"; sides: number };

export interface RollTableRow<T> {
  /** Lowest and highest result the row covers, inclusive (d66: 11–66, units 1–6). */
  min: number;
  max: number;
  value: T;
}

export interface RollTable<T> {
  die: RollTableDie;
  rows: readonly RollTableRow<T>[];
}

/** A die as rolled: its sides and the face it shows. */
export interface RolledDie {
  sides: number;
  face: number;
}

export interface RollTableResult<T> {
  /** The table's result: the face, or tens and units read as one number for a d66. */
  result: number;
  /** The dice in the order they were rolled (a d66: tens, then units). */
  dice: RolledDie[];
  row: RollTableRow<T>;
}

export type RandomSource = () => number;

/** One face of a die with `sides` sides from `random` in [0, 1). */
export function rollDie(sides: number, random: RandomSource): number {
  if (!Number.isInteger(sides) || sides < 1) throw new RangeError(`A die needs a whole number of sides, not ${sides}`);
  const value = random();
  if (!(value >= 0 && value < 1)) throw new RangeError(`random() must be in [0, 1), not ${value}`);
  return Math.floor(value * sides) + 1;
}

/** Every result the die can show, in order (a d66: 11…16, 21…66). */
export function dieResults(die: RollTableDie): number[] {
  if (die.kind === "d66") return Array.from({ length: 36 }, (_, index) => (Math.floor(index / 6) + 1) * 10 + (index % 6) + 1);
  const sides = die.kind === "d6" ? 6 : die.sides;
  return Array.from({ length: sides }, (_, index) => index + 1);
}

/**
 * What is wrong with the table, or an empty list: every result the die can show must fall in
 * exactly one row, and no row may cover a result the die cannot show.
 */
export function rollTableProblems(table: RollTable<unknown>): string[] {
  const problems: string[] = [];
  if (table.die.kind === "dN" && (!Number.isInteger(table.die.sides) || table.die.sides < 1)) {
    return [`a die needs a whole number of sides, not ${table.die.sides}`];
  }
  const results = dieResults(table.die);
  const possible = new Set(results);
  table.rows.forEach((row, index) => {
    if (row.min > row.max) problems.push(`row ${index + 1}: ${row.min} is above ${row.max}`);
  });
  for (const result of results) {
    const rows = table.rows.filter((row) => row.min <= result && result <= row.max);
    if (rows.length === 0) problems.push(`${result} reads no row`);
    if (rows.length > 1) problems.push(`${result} reads ${rows.length} rows`);
  }
  table.rows.forEach((row, index) => {
    const covered = results.filter((result) => row.min <= result && result <= row.max);
    if (covered.length === 0) problems.push(`row ${index + 1} (${row.min}–${row.max}) covers no result`);
    for (const end of [row.min, row.max]) if (!possible.has(end)) problems.push(`row ${index + 1}: ${end} is not a result of the die`);
  });
  return problems;
}

/** The row a result reads; throws when the table has none (a table `rollTableProblems` rejects). */
export function readRollTable<T>(table: RollTable<T>, result: number): RollTableRow<T> {
  const row = table.rows.find((candidate) => candidate.min <= result && result <= candidate.max);
  if (!row) throw new RangeError(`No row of the table covers ${result}`);
  return row;
}

/** Rolls the table's die and reads its row. */
export function rollTable<T>(table: RollTable<T>, random: RandomSource): RollTableResult<T> {
  let dice: RolledDie[];
  let result: number;
  if (table.die.kind === "d66") {
    const tens = rollDie(6, random);
    const units = rollDie(6, random);
    dice = [{ sides: 6, face: tens }, { sides: 6, face: units }];
    result = tens * 10 + units;
  } else {
    const sides = table.die.kind === "d6" ? 6 : table.die.sides;
    const face = rollDie(sides, random);
    dice = [{ sides, face }];
    result = face;
  }
  return { result, dice, row: readRollTable(table, result) };
}

/** The chance of each row, in row order: the share of the die's results it covers. */
export function rowChances(table: RollTable<unknown>): number[] {
  const results = dieResults(table.die);
  return table.rows.map((row) => results.filter((result) => row.min <= result && result <= row.max).length / results.length);
}
