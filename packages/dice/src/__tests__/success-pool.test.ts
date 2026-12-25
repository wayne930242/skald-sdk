import { expect, test } from "bun:test";
import * as api from "../index";

const specs = [
  { dieId: "d0", source: "tool", sides: 8, originId: "tool 1" },
  { dieId: "d1", source: "trait", sides: 6 },
];

test("a pool draws in source order and round-trips only versioned die evidence", () => {
  expect(typeof api.rollSourcePool).toBe("function");
  const dice = api.rollSourcePool(specs, { draw: (sides) => Number(sides) });
  expect(dice).toEqual(specs.map((d) => ({ ...d, face: d.sides, kept: false })));
  const wire = api.encodeSuccessPoolResult(dice);
  expect(api.decodeSuccessPoolResult(JSON.parse(JSON.stringify(wire)))).toEqual(wire);
});

test("malformed or ambiguous wire dice never become a pool result", () => {
  const die = { ...specs[0], face: 8, kept: true };
  for (const dice of [[die, die], [{ ...die, face: 9 }], [{ ...die, kept: 1 }], [{ ...die, sides: -1 }],
    [{ ...die, face: 1.5 }], [{ ...die, originId: {} }], [{ ...die, source: "" }], [null], new Array(1)])
    expect(api.decodeSuccessPoolResult({ version: 1, dice })).toBeNull();
  expect(api.decodeSuccessPoolResult({ version: 2, dice: [] })).toBeNull();
  expect(api.decodeSuccessPoolResult({ version: 1, dice: [], successes: 999 })).toBeNull();
  expect(() => api.rollSourcePool(specs, { draw: () => 0 })).toThrow();
  let draws = 0;
  expect(() => api.rollSourcePool([...specs, specs[0]], () => ++draws)).toThrow();
  expect(draws).toBe(0);
});

test("a chat row tallies successes from its own faces, bonus included, uncounted sources skipped", () => {
  const dice = [
    { dieId: "base:0", source: "base", sides: 6, face: 6, kept: false },
    { dieId: "skill:0", source: "skill", sides: 10, face: 10, kept: true },
    { dieId: "gear:0", source: "gear", sides: 6, face: 1, kept: false },
    { dieId: "ammo:0", source: "ammo", sides: 6, face: 6, kept: false },
  ];
  const row = api.decodeSuccessPoolRow({ version: 1, dice, bonus: 1, uncounted: ["ammo"] });
  expect(row).not.toBeNull();
  expect(api.successPoolTally(row!)).toEqual({ successes: 4, banes: 1 });
  expect(api.successPoolFaceScore(9)).toBe(1);
  expect(api.successPoolFaceScore(5)).toBe(0);
});

test("a chat row with a forged bonus, source list or extra key is refused", () => {
  const dice = [{ dieId: "base:0", source: "base", sides: 6, face: 3, kept: false }];
  for (const extra of [{ bonus: 10 }, { bonus: -1 }, { bonus: 1.5 }, { uncounted: [""] }, { uncounted: "ammo" }, { total: 4 }])
    expect(api.decodeSuccessPoolRow({ version: 1, dice, ...extra })).toBeNull();
  expect(api.decodeSuccessPoolRow({ version: 1, dice, bonus: 0, uncounted: [] })).toEqual({ version: 1, dice });
});

test("a stored roll's pool is read only when its faces and total agree", () => {
  const dice = [
    { dieId: "base:0", source: "base", sides: 6, face: 6, kept: false },
    { dieId: "base:1", source: "base", sides: 6, face: 1, kept: false },
  ];
  expect(api.readSuccessPoolRoll({ version: 1, dice }, [6, 1], 1)).toMatchObject({ successes: 1, banes: 1 });
  expect(api.readSuccessPoolRoll({ version: 1, dice }, [6, 1], 2)).toBeNull();
  expect(api.readSuccessPoolRoll({ version: 1, dice }, [6, 2], 1)).toBeNull();
  expect(api.readSuccessPoolRoll({ version: 1, dice }, [6], 1)).toBeNull();
});
