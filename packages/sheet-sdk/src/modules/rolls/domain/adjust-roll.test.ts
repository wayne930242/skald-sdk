import { describe, expect, it } from "vitest";
import type { RollRulesDefinition } from "@skald/dice";
import {
  adjustRoll,
  buildRollAdjustment,
  effectiveStanding,
  isAdjustableRoll,
  rollAdjustments,
  rollStanding,
  sameAdjustment,
  withoutAdjustment,
  withStoredAdjustment,
  withUnsentAdjustment,
  type RollAdjustments,
} from "./adjust-roll";
import type { RollPanelEntry } from "./roll-panel";

const ladder = (totalRollDice?: string[]): RollRulesDefinition => ({
  default: "pbta",
  rules: {
    pbta: {
      type: "roll-over",
      dice: "2d6",
      modifier: "{{@stat}}",
      ...(totalRollDice && { totalRollDice }),
      successLevels: [
        { id: "strong", label: "10+", condition: "{{@total >= 10}}" },
        { id: "weak", label: "7–9", condition: "{{@total >= 7 && @total < 10}}" },
        { id: "miss", label: "6−", condition: "{{@total < 7}}" },
      ],
    },
  },
});
const rules = ladder(["2d6", "3d6kh2"]);
const who = { rollerId: "u1", rollerName: "Ada", characterId: "c1", characterName: "Holly" };

const entry = (over: Partial<RollPanelEntry> = {}): RollPanelEntry => ({
  id: "root",
  timestamp: 1,
  label: "Offer a gift",
  total: 6,
  rolls: [4, 4],
  notation: "2D6-2",
  successLevel: "miss",
  ruleId: "pbta",
  visibility: "all",
  sentToChat: true,
  ...over,
});

const build = (over: Partial<Parameters<typeof buildRollAdjustment>[0]> = {}) =>
  buildRollAdjustment({
    original: entry(),
    change: { label: "Gift +2", by: 2 },
    rules,
    who,
    id: "adj-1",
    timestamp: new Date("2026-12-22T00:00:00Z"),
    ...over,
  });

describe("buildRollAdjustment", () => {
  it("adds 2 on the same faces and grades the new total", () => {
    expect(build()).toEqual({
      ...who,
      id: "adj-1",
      timestamp: new Date("2026-12-22T00:00:00Z"),
      visibility: "all",
      type: "simple",
      notation: "2d6",
      rolls: [4, 4],
      total: 8,
      label: "Gift +2",
      successLevel: "weak",
      adjustment: { rollId: "root", before: { total: 6, successLevel: "miss" }, by: 2 },
    });
  });

  it("takes 2 off", () => {
    expect(build({ original: entry({ total: 8, notation: "2D6", successLevel: "weak" }), change: { label: "−2", by: -2 } }))
      .toMatchObject({ notation: "2d6-2", rolls: [4, 4], total: 6, successLevel: "miss", adjustment: { by: -2 } });
  });

  it("treats the roll as another tier and keeps its total", () => {
    const roll = build({ change: { label: "Nudge", treatAs: "strong" } });
    expect(roll).toMatchObject({ notation: "2d6-2", rolls: [4, 4], total: 6, successLevel: "strong" });
    expect(roll.adjustment).toEqual({ rollId: "root", before: { total: 6, successLevel: "miss" }, treatAs: "strong" });
  });

  it("starts a second change from what the roll counts as now, and still names the root", () => {
    const second = build({ id: "adj-2", change: { label: "Advantage +2", by: 2 }, before: { total: 8, successLevel: "weak" } });
    expect(second).toMatchObject({
      total: 10,
      notation: "2d6+2",
      successLevel: "strong",
      adjustment: { rollId: "root", before: { total: 8, successLevel: "weak" }, by: 2 },
    });
  });

  it.each(["gm", "self", "selected", "all"] as const)("copies the root's audience (%s)", (visibility) => {
    expect(build({ original: entry({ visibility }) }).visibility).toBe(visibility);
  });

  it("never carries a skill key, which would count as another check of that skill", () => {
    expect(build({ original: entry({ rollKey: "skill" }) })).not.toHaveProperty("skillKey");
  });

  it("marks the GM rolling from a teammate's card", () => {
    expect(build({ who: { ...who, onBehalf: true } }).onBehalf).toBe(true);
    expect(build()).not.toHaveProperty("onBehalf");
  });

  it("leaves the original entry as it was", () => {
    const original = Object.freeze(entry({ rolls: Object.freeze([4, 4]) as number[] }));
    build({ original });
    expect(original).toEqual(entry());
  });

  it("does not share the faces with the original", () => {
    const original = entry();
    expect(build({ original }).rolls).not.toBe(original.rolls);
  });
});

describe("a treated roll keeps its tier (the book counts the roll as that result)", () => {
  /** Applies the changes in order and gives what the roll counts as after each. */
  const run = (original: RollPanelEntry, ...changes: ({ by: number } | { treatAs: string })[]) => {
    let standing = rollStanding(original, rules);
    return changes.map((change) => {
      standing = adjustRoll(original, standing, change, rules);
      return [standing.total, standing.successLevel];
    });
  };
  const five = entry({ notation: "2D6-3", total: 5 });
  const ten = entry({ notation: "2D6+2", total: 10, successLevel: "strong" });

  it("a 5 treated as strong stays strong at 7, and at 9", () => {
    expect(run(five, { treatAs: "strong" }, { by: 2 }, { by: 2 })).toEqual([[5, "strong"], [7, "strong"], [9, "strong"]]);
  });

  it("a 10 treated as a miss stays a miss at 12", () => {
    expect(run(ten, { treatAs: "miss" }, { by: 2 })).toEqual([[10, "miss"], [12, "miss"]]);
  });

  it("the latest treatment wins, also after an amount", () => {
    expect(run(five, { treatAs: "strong" }, { treatAs: "miss" })).toEqual([[5, "strong"], [5, "miss"]]);
    expect(run(five, { treatAs: "strong" }, { by: 2 }, { treatAs: "miss" }, { by: 6 }))
      .toEqual([[5, "strong"], [7, "strong"], [7, "miss"], [13, "miss"]]);
  });

  it("an amount before the treatment is graded from the total", () => {
    expect(run(five, { by: 2 }, { treatAs: "strong" }, { by: -4 })).toEqual([[7, "weak"], [7, "strong"], [3, "strong"]]);
  });

  it("the message says the tier was fixed before it, never the roll itself", () => {
    const before = { total: 5, successLevel: "strong", tierFixed: true } as const;
    const roll = build({ original: five, before });
    expect(roll).toMatchObject({ total: 7, successLevel: "strong", adjustment: { before, by: 2 } });
    expect(roll).not.toHaveProperty("tierFixed");
  });
});

describe("what cannot be changed", () => {
  it.each<[string, Partial<RollPanelEntry>]>([
    ["no dice", { rolls: [] }],
    ["no notation", { notation: undefined }],
    ["a check against a target", { targetValue: 40 }],
    ["percentile dice", { tensDice: [40], unitsDice: [2] }],
    ["a result read from the faces", { faceResult: "Peril" }],
    ["a desk total that is not the dice's", { labelIsResult: true }],
  ])("refuses %s", (_name, over) => {
    expect(isAdjustableRoll(entry(over))).toBe(false);
    expect(() => build({ original: entry(over) })).toThrow();
  });

  it("refuses a tier the roll's rules do not name", () => {
    expect(() => build({ change: { label: "?", treatAs: "regular" } })).toThrow(/tier/);
    expect(() => build({ change: { label: "?", treatAs: "strong" }, rules: undefined })).toThrow(/tier/);
  });

  it("refuses a tier for dice the rules do not grade", () => {
    const damage = entry({ notation: "1D6", rolls: [3], total: 3, successLevel: undefined });
    expect(() => build({ original: damage, change: { label: "?", treatAs: "strong" } })).toThrow(/tier/);
    expect(build({ original: damage })).toMatchObject({ total: 5, notation: "1d6+2" });
    expect(build({ original: damage })).not.toHaveProperty("successLevel");
  });

  it.each([0, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("refuses a change by %s", (by) => {
    expect(() => build({ change: { label: "?", by } })).toThrow();
  });
});

describe("grading", () => {
  it("counts only the kept faces of an advantage roll", () => {
    const original = entry({ notation: "3D6KH2", rolls: [2, 5, 5], total: 10, successLevel: "strong" });
    expect(build({ original, change: { label: "−2", by: -2 } })).toMatchObject({
      notation: "3d6kh2-2", rolls: [2, 5, 5], total: 8, successLevel: "weak",
    });
  });

  // A ladder without `totalRollDice` is graded only for the chat row, so the desk entry holds no level.
  it("grades the original as its chat row was when the desk holds no level", () => {
    const original = entry({ successLevel: undefined });
    expect(rollStanding(original, ladder())).toEqual({ total: 6, successLevel: "miss" });
  });

  it("reads the dice without a rule prefix, whatever its case", () => {
    expect(build({ original: entry({ notation: "PBTA:2D6-2" }) })).toMatchObject({ notation: "2d6", successLevel: "weak" });
  });

  it("grades only what the chat graded: a second dice group takes a roll off the ladder", () => {
    const original = entry({ notation: "2D6+1D4", rolls: [4, 4, 3], total: 11, successLevel: undefined });
    expect(rollStanding(original, rules)).toEqual({ total: 11 });
    expect(build({ original })).toMatchObject({ total: 13, adjustment: { before: { total: 11 } } });
    expect(build({ original })).not.toHaveProperty("successLevel");
    expect(() => build({ original, change: { label: "?", treatAs: "strong" } })).toThrow(/tier/);
  });

  it("gives no tier without rules", () => {
    expect(adjustRoll(entry({ successLevel: undefined }), { total: 6 }, { by: 2 }, undefined)).toEqual({ total: 8 });
  });
});

describe("the desk's record", () => {
  const original = { total: 6, successLevel: "miss" };
  const plusTwo = build();
  const minusTwo = build({ id: "adj-2", change: { label: "Trouble −2", by: -2 }, before: { total: 8, successLevel: "weak" } });
  const empty: RollAdjustments = { original, applied: [] };
  const sending: RollAdjustments = { ...empty, pending: { change: { label: "Gift +2", by: 2 }, roll: plusTwo, sending: true } };
  const both = withStoredAdjustment(withStoredAdjustment(sending, plusTwo), minusTwo);

  it("shows both what was rolled and what it counts as", () => {
    expect(effectiveStanding(empty)).toEqual(original);
    expect(both.original).toEqual(original);
    expect(both.applied.map((step) => step.after.total)).toEqual([8, 6]);
    expect(effectiveStanding(both)).toEqual({ total: 6, successLevel: "miss" });
  });

  it("is read from the entry's follow-up state", () => {
    expect(rollAdjustments({ xp: "marked", adjustments: both })).toBe(both);
    expect(rollAdjustments({})).toBeUndefined();
    expect(rollAdjustments(undefined)).toBeUndefined();
  });

  it("counts a stored change once, however often it hears of it", () => {
    const once = withStoredAdjustment(sending, plusTwo);
    expect(once).toEqual({ original, applied: [expect.objectContaining({ id: "adj-1", change: { label: "Gift +2", by: 2 } })] });
    expect(withStoredAdjustment(once, plusTwo)).toBe(once);
  });

  it("counts a change it had given up, when chat has it after all", () => {
    expect(effectiveStanding(withStoredAdjustment(empty, plusTwo)).total).toBe(8);
  });

  it("ignores a stored change that does not start from what the roll counts as, or beside another on its way", () => {
    expect(withStoredAdjustment(empty, minusTwo)).toBe(empty);
    expect(withStoredAdjustment(sending, { ...plusTwo, id: "other" })).toBe(sending);
  });

  it("releases a failed change to be sent again, unless chat had it first", () => {
    expect(withUnsentAdjustment(sending, "adj-1").pending).toMatchObject({ sending: false, roll: plusTwo });
    const stored = withStoredAdjustment(sending, plusTwo);
    expect(withUnsentAdjustment(stored, "adj-1")).toBe(stored);
  });

  it("gives up a discarded change", () => {
    expect(withoutAdjustment(withUnsentAdjustment(sending, "adj-1"), "adj-1")).toEqual(empty);
    expect(withoutAdjustment(both, "unknown")).toBe(both);
  });

  it("takes back a deleted change and those built on it, as the chat does", () => {
    expect(effectiveStanding(withoutAdjustment(both, "adj-2")).total).toBe(8);
    expect(withoutAdjustment(both, "adj-1")).toMatchObject(empty);
  });

  it("never counts a change taken back that way again, even when a new one makes it fit", () => {
    const remade = withStoredAdjustment(withoutAdjustment(both, "adj-1"), { ...plusTwo, id: "adj-3" });
    expect(remade.applied.map((step) => step.id)).toEqual(["adj-3"]);
    expect(withStoredAdjustment(remade, minusTwo)).toBe(remade);
    expect(withStoredAdjustment(remade, plusTwo)).toBe(remade);
  });

  it("nor one still on its way when the change under it was deleted", () => {
    const once = withStoredAdjustment(sending, plusTwo);
    const next = { ...once, pending: { change: { label: "Trouble −2", by: -2 }, roll: minusTwo, sending: true } };
    const remade = withStoredAdjustment(withoutAdjustment(next, "adj-1"), { ...plusTwo, id: "adj-3" });
    expect(withStoredAdjustment(remade, minusTwo)).toBe(remade);
  });

  it("tells one change from another", () => {
    expect(sameAdjustment({ label: "+2", by: 2 }, { label: "+2", by: 2 })).toBe(true);
    expect(sameAdjustment({ label: "+2", by: 2 }, { label: "+2", by: -2 })).toBe(false);
    expect(sameAdjustment({ label: "A", by: 2 }, { label: "B", by: 2 })).toBe(false);
    expect(sameAdjustment({ label: "A", treatAs: "strong" }, { label: "A", treatAs: "miss" })).toBe(false);
  });
});
