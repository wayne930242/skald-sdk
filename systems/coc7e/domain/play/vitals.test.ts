import { describe, expect, it } from "vitest";
import { withMaxOverrides, type PlayVitals } from "./vitals";

const vitals: PlayVitals = {
  hp: { current: 10, max: 10 },
  mp: { current: 15, max: 15 },
  san: { current: 70, max: 99 },
  luck: { current: 55, max: 99 },
};

// The play view reads the template's derived-value overrides.
describe("maxima with the card's derived-value overrides", () => {
  it("uses an overridden HP, MP or SAN maximum and marks it", () => {
    const next = withMaxOverrides(vitals, { hp_max: 14, mov: 9 }, {});
    expect(next.hp).toEqual({ current: 10, max: 14, maxOverridden: true });
    expect(next.mp).toEqual(vitals.mp);
    expect(next.luck).toEqual(vitals.luck);
  });

  it("doubles an overridden HP maximum under Pulp HP, as the template field does", () => {
    expect(withMaxOverrides(vitals, { hp_max: 14 }, { pulpSettings: { pulpHp: true } }).hp.max).toBe(28);
  });

  it("returns the same maxima when nothing is overridden", () => {
    expect(withMaxOverrides(vitals, {}, {})).toBe(vitals);
    expect(withMaxOverrides(vitals, undefined, {})).toBe(vitals);
  });
});
