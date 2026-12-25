import { describe, expect, it } from "vitest";
import { isMalfunction, malfunctionNumber, readAmmo, reload, setRounds, spendRound } from "../ammo";

describe("weapon ammunition", () => {
  it("tracks only whole counts; the load comes from the row, then the catalog, then the count", () => {
    expect(readAmmo({ ammo: "-" })).toBeNull();
    expect(readAmmo({ ammo: "20/30/50" }, "20/30/50")).toBeNull();
    expect(readAmmo({ ammo: "disposable" })).toBeNull();
    expect(readAmmo({ ammo: "4" }, "6")).toEqual({ current: 4, max: 6 });
    expect(readAmmo({ ammo: "4", ammoMax: "5" }, "6")).toEqual({ current: 4, max: 5 });
    expect(readAmmo({ ammo: "30" }, "20/30/50")).toEqual({ current: 30, max: 30 });
    // a count typed above the recorded load is the new load
    expect(readAmmo({ ammo: "8", ammoMax: "6" })).toEqual({ current: 8, max: 8 });
  });

  it("spends one round and records the load; an empty or untracked row is left as is", () => {
    const rows = [{ id: "a", ammo: "6" }, { id: "b", ammo: "-" }, { id: "c", ammo: "0", ammoMax: "2" }];
    expect(spendRound(rows, "a")).toEqual([{ id: "a", ammo: "5", ammoMax: "6" }, rows[1], rows[2]]);
    expect(spendRound(rows, "b")).toBe(rows);
    expect(spendRound(rows, "c")).toBe(rows);
    expect(spendRound(rows, "missing")).toBe(rows);
  });

  it("reloads to the load and sets a count back", () => {
    const rows = [{ id: "a", ammo: "1", ammoMax: "6" }];
    expect(reload(rows, "a")).toEqual([{ id: "a", ammo: "6", ammoMax: "6" }]);
    expect(reload([{ id: "a", ammo: "2" }], "a", "6")).toEqual([{ id: "a", ammo: "6", ammoMax: "6" }]);
    expect(setRounds([{ id: "a", ammo: "6", ammoMax: "6" }], "a", 1)).toEqual(rows);
    expect(setRounds([{ id: "a", ammo: "6", ammoMax: "6" }], "a", 9)).toEqual([{ id: "a", ammo: "6", ammoMax: "6" }]);
  });

  it("reads a malfunction number from 1 to 100 only", () => {
    expect(malfunctionNumber("100")).toBe(100);
    expect(malfunctionNumber(" 98 ")).toBe(98);
    for (const value of ["N/A", "-", "25/200", "400", "0", undefined]) expect(malfunctionNumber(value)).toBeUndefined();
    expect(isMalfunction(97, "98")).toBe(false);
    expect(isMalfunction(98, "98")).toBe(true);
    expect(isMalfunction(100, "N/A")).toBe(false);
  });
});
