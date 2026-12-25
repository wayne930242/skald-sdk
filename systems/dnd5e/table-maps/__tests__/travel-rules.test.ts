import { describe, expect, it } from "vitest";
import data from "@skald/system-dnd5e/data/dnd5e-2024/travel.json";
import { travelRulesProblems } from "@skald/sheet-sdk/modules/systems";
import { dnd5eTravelRules, KM_PER_MILE, loadDnd5eTravelRules, type Dnd5eTravelData } from "../travel-rules";

const rules = dnd5eTravelRules(data as Dnd5eTravelData);
const mode = (id: string) => rules.modes.find((m) => m.id === id)!;
const pace = (id: string) => rules.paces!.find((p) => p.id === id)!;
/** Daily miles implied by the plugin's published speed and pace. */
function milesPerDay(modeId: string, paceId: string) {
  const m = mode(modeId);
  return m.kmPerHour * m.hoursPerDay * pace(paceId).factor / KM_PER_MILE;
}

describe("D&D 2024 travel rules (SRD 5.2.1)", () => {
  it("parse into rules the panel accepts", async () => {
    expect(travelRulesProblems(rules)).toEqual([]);
    expect(await loadDnd5eTravelRules()).toEqual(rules);
    expect(rules.attribution).toMatchObject({ licence: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/legalcode" });
    expect(rules.attribution!.text.en).toContain("SRD 5.2.1");
  });

  it("match the Travel Pace table: 30, 24 and 18 miles in an 8-hour day, for travelers on foot, mounted or in a land vehicle", () => {
    expect(rules.defaultPace).toBe("normal");
    for (const id of ["onFoot", "mount", "landVehicle"]) {
      expect(mode(id).usesPace).toBe(true);
      expect(milesPerDay(id, "fast")).toBeCloseTo(30);
      expect(milesPerDay(id, "normal")).toBeCloseTo(24);
      expect(milesPerDay(id, "slow")).toBeCloseTo(18);
    }
    expect(data.paces.map((p) => [p.id, p.milesPerHour, p.milesPerDay])).toEqual([["fast", 4, 30], ["normal", 3, 24], ["slow", 2, 18]]);
    expect(mode("mount").note?.en).toMatch(/twice the distance for 1 hour/);
  });

  it("give the SRD's vehicle speeds, crewed ships sailing around the clock", () => {
    const mph = { airship: 8, galley: 4, keelboat: 1, longship: 3, rowboat: 1.5, sailingShip: 2, warship: 2.5 };
    for (const [id, speed] of Object.entries(mph)) {
      expect(mode(id).kmPerHour / KM_PER_MILE, id).toBeCloseTo(speed);
      expect(mode(id).usesPace, id).toBe(false);
    }
    for (const id of ["airship", "galley", "longship", "sailingShip", "warship"]) expect(mode(id)).toMatchObject({ overnight: false, hoursPerDay: 24 });
    for (const id of ["keelboat", "rowboat"]) expect(mode(id)).toMatchObject({ overnight: true, hoursPerDay: 8 });
    expect(mode("galley").note?.en).toMatch(/up to 24 hours per day/);
  });

  it("turn a special movement Speed into miles per hour (Speed ÷ 10)", () => {
    const m = mode("specialMovement");
    expect(m.speedInput).toBeDefined();
    expect(m.kmPerHour / KM_PER_MILE).toBeCloseTo(0.1);
  });

  it("summarize extended travel: up to 4 extra hours, a Constitution save against DC 10 + hours past 8, or Exhaustion", () => {
    expect(rules.extended!.maxExtraHours).toBe(4);
    expect(rules.extended!.summary.en).toMatch(/Constitution saving throw \(DC 10 plus 1 for each hour past 8 hours\).*Exhaustion/);
    expect(rules.extended!.summary["zh-TW"]).toMatch(/體質豁免.*力竭/);
  });
});
