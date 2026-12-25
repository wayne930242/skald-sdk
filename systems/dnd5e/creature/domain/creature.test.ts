import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateDiceExpression } from "@skald/dice";
import {
  abilityRolls,
  applyDamage,
  applyHealing,
  armorClassOf,
  creatureHitPoints,
  creatureRollOf,
  dndCreatureData,
  dndCreatureSchema,
  initiativeOf,
  toggleCondition,
  type DndCreature,
} from "./creature";

const card = (patch: Partial<DndCreature> = {}): DndCreature => ({
  version: 1, source: { ref: "creature:goblin-warrior" }, damage: 0, temp: 0, conditions: [], ...patch,
});

describe("dndCreatureSchema", () => {
  it("seeds a catalog creature by reference with no damage", () => {
    expect(dndCreatureData("goblin-warrior")).toEqual({ dndCreature: card() });
  });

  it.each([
    ["a negative damage", { damage: -1 }],
    ["a fractional temp", { temp: 1.5 }],
    ["a zero maximum", { maxOverride: 0 }],
    ["a ref of another kind", { source: { ref: "spell:fireball" } }],
    ["notes past the limit", { notes: "x".repeat(1001) }],
    ["an unknown key", { extra: 1 }],
    ["a condition id with spaces", { conditions: ["not a slug"] }],
  ])("refuses %s", (_label, patch) => {
    expect(dndCreatureSchema.safeParse({ ...card(), ...patch }).success).toBe(false);
  });

  it("refuses an entry id that is not a slug", () => {
    expect(() => dndCreatureData("../x")).toThrow();
  });
});

describe("creatureHitPoints", () => {
  const meta = { hp: { average: 10, formula: "3d6" } };
  it("uses the average, then the GM's maximum, and never goes below 0", () => {
    expect(creatureHitPoints(meta, card({ damage: 3 }))).toEqual({ max: 10, current: 7, temp: 0 });
    expect(creatureHitPoints(meta, card({ damage: 3, maxOverride: 18 }))).toMatchObject({ max: 18, current: 15 });
    expect(creatureHitPoints(meta, card({ damage: 30 }))).toMatchObject({ current: 0 });
  });

  it("asks for a maximum when the stat block prints only text", () => {
    const special = { hp: { special: "30 + 10 for each spell level above 4" } };
    expect(creatureHitPoints(special, card())).toEqual({ max: null, current: null, temp: 0, special: special.hp.special });
    expect(creatureHitPoints(special, card({ maxOverride: 40, damage: 5 }))).toMatchObject({ max: 40, current: 35 });
  });

  it("spends temporary hit points first and heals damage only", () => {
    expect(applyDamage(card({ temp: 2 }), 5, 10)).toMatchObject({ temp: 0, damage: 3 });
    expect(applyDamage(card(), 50, 10)).toMatchObject({ damage: 10 });
    expect(applyHealing(card({ damage: 4, temp: 1 }), 10)).toMatchObject({ damage: 0, temp: 1 });
    expect(applyDamage(card(), -3, 10)).toEqual(card());
  });

  it("toggles a condition", () => {
    expect(toggleCondition(card(), "poisoned").conditions).toEqual(["poisoned"]);
    expect(toggleCondition(card({ conditions: ["poisoned"] }), "poisoned").conditions).toEqual([]);
  });
});

describe("stat block numbers", () => {
  const meta = { abilities: { str: 8, dex: 15, con: 10, int: 10, wis: 8, cha: 8 }, save: { dex: "+4" }, initiative: 2, ac: [15] };
  it("reads checks, saves, initiative and AC", () => {
    expect(abilityRolls(meta, "dex")).toEqual({ score: 15, check: 2, save: 4 });
    expect(abilityRolls(meta, "str")).toEqual({ score: 8, check: -1, save: -1 });
    expect(initiativeOf(meta)).toBe(2);
    expect(initiativeOf({ abilities: { dex: 18 } })).toBe(4);
    expect(armorClassOf(meta)).toBe("15");
    expect(armorClassOf({ ac: [{ ac: 17, from: ["natural armor"] }] })).toBe("17");
  });
});

describe("creatureRollOf", () => {
  it("rolls hit, damage, dice and recharge tags", () => {
    expect(creatureRollOf("hit", ["4"])).toEqual({ kind: "d20", mod: 4 });
    expect(creatureRollOf("damage", ["1d6 + 2"])).toEqual({ kind: "dice", expression: "1d6+2" });
    expect(creatureRollOf("damage", ["1d4 - 1"])).toEqual({ kind: "dice", expression: "1d4-1" });
    expect(creatureRollOf("dice", ["2d8"])).toEqual({ kind: "dice", expression: "2d8" });
    expect(creatureRollOf("recharge", ["5"])).toEqual({ kind: "recharge", expression: "1d6", min: 5 });
    expect(creatureRollOf("recharge", [])).toEqual({ kind: "recharge", expression: "1d6", min: 6 });
    expect(creatureRollOf("dice", ["#$prompt_number:title=Enter Strength Score$# × 30"])).toBeNull();
    expect(creatureRollOf("dc", ["15"])).toBeNull();
  });

  it("turns every hit, damage, dice and recharge tag of the SRD creatures into a roll (R1)", () => {
    // Read from disk, as the other corpus scans do; only load-corpus.ts imports the corpus.
    const dir = join(process.cwd(), "data", "dnd5e-2024", "corpus", "en");
    const files = readdirSync(dir).filter((file) => /^creature-\d+\.json$/.test(file));
    expect(files.length).toBeGreaterThan(0);
    const counts: Record<string, number> = {};
    const refused: string[] = [];
    for (const file of files) {
      const text = readFileSync(join(dir, file), "utf8");
      for (const match of text.matchAll(/\{@(hit|damage|dice|recharge)(?: ([^}]*))?\}/g)) {
        const [raw, tag, args = ""] = match;
        counts[tag] = (counts[tag] ?? 0) + 1;
        const roll = creatureRollOf(tag, args.split("|"));
        if (!roll) refused.push(raw);
        else if (roll.kind !== "d20") expect(validateDiceExpression(roll.expression).valid).toBe(true);
      }
    }
    expect(refused).toEqual([]);
    expect(counts.hit).toBeGreaterThan(300);
    expect(counts.damage).toBeGreaterThan(500);
    expect(counts.recharge).toBeGreaterThan(50);
  });
});
