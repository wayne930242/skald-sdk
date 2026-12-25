import { describe, expect, it } from "vitest";
import {
  accountQuickRolls,
  adoptTableQuickRolls,
  hasQuickRoll,
  MAX_ACCOUNT_QUICK_ROLLS,
  tableQuickRollsOffer,
  toggleQuickRoll,
} from "./account-quick-rolls";

describe("account quick rolls", () => {
  it("shows 2d6 and 4dF before the account has a list, or when the list is empty", () => {
    expect(accountQuickRolls(null)).toEqual(["2d6", "4dF"]);
    expect(accountQuickRolls({ formulas: [] })).toEqual(["2d6", "4dF"]);
  });

  it("shows the account's list in its order, without duplicates or invalid entries", () => {
    expect(accountQuickRolls({ formulas: ["1d20+3", "4dF", "4df", "nope"] })).toEqual(["1d20+3", "4dF"]);
  });

  it("offers this table's old list once, only while the account has none", () => {
    expect(tableQuickRollsOffer(null, ["1d20+5", "4dF"])).toEqual(["1d20+5", "4dF"]);
    expect(tableQuickRollsOffer({ formulas: [] }, ["1d20+5"])).toBeNull();
    expect(tableQuickRollsOffer(null, ["2d6", "4dF"])).toBeNull();
    expect(tableQuickRollsOffer(null, undefined)).toBeNull();
    expect(tableQuickRollsOffer(null, [42, "1d8"])).toEqual(["1d8"]);
  });

  it("adopts the picks, or the defaults when nothing was picked", () => {
    expect(adoptTableQuickRolls(["1d20+5"])).toEqual(["1d20+5"]);
    expect(adoptTableQuickRolls([])).toEqual(["2d6", "4dF"]);
  });

  it("saves a formula at the end, and takes out one already saved", () => {
    const list = ["2d6", "4dF"];
    expect(toggleQuickRoll(list, "4dF + 2")).toEqual(["2d6", "4dF", "4dF + 2"]);
    expect(hasQuickRoll(["4dF+2"], "4dF + 2")).toBe(true);
    expect(toggleQuickRoll(["2d6", "4dF+2"], "4dF + 2")).toEqual(["2d6"]);
  });

  it("keeps the list inside the database bound", () => {
    const full = Array.from({ length: MAX_ACCOUNT_QUICK_ROLLS }, (_, i) => `${i + 1}d6`);
    expect(toggleQuickRoll(full, "1d20")).toHaveLength(MAX_ACCOUNT_QUICK_ROLLS);
    expect(accountQuickRolls({ formulas: [`1d6+${"1".repeat(80)}`, "1d8"] })).toEqual(["1d8"]);
  });
});
