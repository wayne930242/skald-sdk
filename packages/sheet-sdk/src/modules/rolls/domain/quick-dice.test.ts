import { describe, expect, it } from "vitest";
import { orderQuickDice } from "./quick-dice";

const defaults = ["d4", "d6", "d8", "d10", "d12", "d20", "d%", "2d6", "4dF"];

describe("quick dice order", () => {
  it("promotes only the available plain d6 pools, most recently used first", () => {
    const result = orderQuickDice(["2d6", "1d6+1", "3d6", "4dF"], [{ poolSides: 6 }], ["die:4", "shortcut:3d6", "shortcut:2d6"]);
    expect(result.map((chip) => chip.label)).toEqual(["3d6", "2d6", "d6", "d4", "d8", "d10", "d12", "d20", "d%", "1d6+1", "4dF"]);
  });

  it("promotes valid named d6 pools with an extra threat or a referenced rating, with the original notation intact", () => {
    const threat = "pool:threat:3d6+1d6";
    const action = "pool:action:{{@rating}}d6";
    const chips = orderQuickDice([action, "1d6+1", threat], [{ poolSides: 6 }], [`shortcut:${threat}`]);
    expect(chips.filter(chip => chip.common).map(chip => chip.notation)).toEqual([threat, "1d6", action]);
  });

  it("matches the percentile die by its roll, without changing labels or merging saved shortcuts", () => {
    const result = orderQuickDice(["4dF", "1d100"], ["1d100"], ["shortcut:1d100"]);
    expect(result.slice(0, 2)).toMatchObject([{ label: "1d100", notation: "1d100" }, { label: "d%", notation: "1d100" }]);
  });

  it("uses declaration order by default and ignores absent shortcuts", () => {
    expect(orderQuickDice(["2d6", "4dF"], ["4dF", "5dF", "2d6"], []).map((chip) => chip.label)).toEqual(["4dF", "2d6", ...defaults.slice(0, 7)]);
    expect(orderQuickDice([], ["4dF"], ["4dF"]).map((chip) => chip.label)).toEqual(defaults.slice(0, 7));
  });

  it("keeps today's entire order for a system with no declaration", () => {
    expect(orderQuickDice(defaults.slice(7), [], ["shortcut:4dF", "die:20"]).map((chip) => chip.label)).toEqual(defaults);
  });
});
