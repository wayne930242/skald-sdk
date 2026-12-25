import { describe, expect, it } from "vitest";
import { dieResults, readRollTable, rollDie, rollTable, rollTableProblems, rowChances, type RollTable } from "./roll-tables";

/** A random source that yields the faces given (for a die of `sides`), in order. */
const faces = (sides: number, ...values: number[]) => {
  let index = 0;
  return () => (values[index++] - 0.5) / sides;
};

describe("roll tables", () => {
  it("rolls a d6 table and reads the row of the face", () => {
    const table: RollTable<string> = { die: { kind: "d6" }, rows: [1, 2, 3, 4, 5, 6].map((n) => ({ min: n, max: n, value: `row ${n}` })) };
    expect(rollTableProblems(table)).toEqual([]);
    const rolled = rollTable(table, faces(6, 4));
    expect(rolled).toMatchObject({ result: 4, dice: [{ sides: 6, face: 4 }], row: { value: "row 4" } });
  });

  it("weights rows by the range they cover", () => {
    const table: RollTable<string> = {
      die: { kind: "d6" },
      rows: [
        { min: 1, max: 3, value: "common" },
        { min: 4, max: 5, value: "uncommon" },
        { min: 6, max: 6, value: "rare" },
      ],
    };
    expect(rollTableProblems(table)).toEqual([]);
    expect(rowChances(table)).toEqual([3 / 6, 2 / 6, 1 / 6]);
    expect(rollTable(table, faces(6, 2)).row.value).toBe("common");
    expect(rollTable(table, faces(6, 5)).row.value).toBe("uncommon");
    expect(rollTable(table, faces(6, 6)).row.value).toBe("rare");
  });

  it("reads a d66 as tens and units", () => {
    const rows = dieResults({ kind: "d66" }).map((n) => ({ min: n, max: n, value: n }));
    expect(rows).toHaveLength(36);
    expect(rows[0].min).toBe(11);
    expect(rows[35].min).toBe(66);
    const table: RollTable<number> = { die: { kind: "d66" }, rows };
    expect(rollTableProblems(table)).toEqual([]);
    const rolled = rollTable(table, faces(6, 3, 5));
    expect(rolled.result).toBe(35);
    expect(rolled.dice).toEqual([{ sides: 6, face: 3 }, { sides: 6, face: 5 }]);
    expect(rolled.row.value).toBe(35);
  });

  it("weights d66 rows over spans of results", () => {
    const table: RollTable<string> = {
      die: { kind: "d66" },
      rows: [
        { min: 11, max: 36, value: "low" },
        { min: 41, max: 66, value: "high" },
      ],
    };
    expect(rollTableProblems(table)).toEqual([]);
    expect(rowChances(table)).toEqual([0.5, 0.5]);
    expect(rollTable(table, faces(6, 4, 1)).row.value).toBe("high");
  });

  it("reports a dN die that cannot be rolled", () => {
    for (const sides of [0, 2.5]) {
      const table: RollTable<string> = { die: { kind: "dN", sides }, rows: [] };
      expect(rollTableProblems(table)).toEqual([`a die needs a whole number of sides, not ${sides}`]);
    }
  });

  it("rolls a dN list", () => {
    const table: RollTable<string> = { die: { kind: "dN", sides: 3 }, rows: ["a", "b", "c"].map((value, i) => ({ min: i + 1, max: i + 1, value })) };
    expect(rollTable(table, faces(3, 3)).row.value).toBe("c");
  });

  it("reports gaps, overlaps and results the die cannot show", () => {
    const table: RollTable<string> = {
      die: { kind: "d6" },
      rows: [
        { min: 1, max: 3, value: "a" },
        { min: 3, max: 4, value: "b" },
        { min: 6, max: 7, value: "c" },
      ],
    };
    expect(rollTableProblems(table)).toEqual(["3 reads 2 rows", "5 reads no row", "row 3: 7 is not a result of the die"]);
    expect(() => readRollTable(table, 5)).toThrow(RangeError);
    const d66: RollTable<string> = { die: { kind: "d66" }, rows: [{ min: 11, max: 66, value: "x" }, { min: 17, max: 19, value: "y" }] };
    expect(rollTableProblems(d66)).toContain("row 2 (17–19) covers no result");
  });

  it("rejects a random source outside [0, 1)", () => {
    expect(() => rollDie(6, () => 1)).toThrow(RangeError);
    expect(() => rollDie(0, () => 0)).toThrow(RangeError);
    expect(rollDie(6, () => 0)).toBe(1);
    expect(rollDie(6, () => 0.9999)).toBe(6);
  });
});
