import { describe, expect, it } from "vitest";
import { parseBoundedDice, totalDice } from "../bounded-dice";

describe("bounded additive dice", () => {
  it("accepts flat adjustments", () => {
    expect(parseBoundedDice(" -2 ")).toEqual({ constant: -2, dice: [], min: -2, max: -2 });
  });

  it("accounts for subtracted dice when finding bounds and totals", () => {
    const expression = parseBoundedDice("2d6-1d4+2");
    expect(expression).toMatchObject({ min: 0, max: 13 });
    expect(totalDice(expression!, sides => sides)).toBe(10);
  });

  it.each(["1dF", "2d6kh1", "invalid"])("rejects %s", input => {
    expect(parseBoundedDice(input)).toBeNull();
  });
});
