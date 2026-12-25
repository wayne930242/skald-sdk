import Ajv from "ajv";
import { describe, expect, it } from "vitest";
import profileSchema from "@skald/sheet-sdk/data/schemas/turn-order-profile.schema.json";
import {
  initiativeNotation, initiativeValue, turnModesFor, turnModifierAdd, validateTurnOrderProfile, type TurnOrderProfile,
} from "./turn-order";

const base = {
  format: "skald/turn-order-profile/v1",
  system: "sample-system",
  defaultMode: "initiative",
  labels: { tab: "initiative", round: "round" },
  initiative: { source: "stat", field: "dex", modifiers: [{ id: "readiedFirearm", add: 50 }] },
  ties: { higher: "combatSkill" },
  surprise: { roll: "disadvantage", add: -3, freeTurn: true },
  groups: true,
} as const;

type Doc = Record<string, unknown>;
const edit = (change: (doc: Doc) => void): Doc => {
  const doc = structuredClone(base) as unknown as Doc;
  change(doc);
  return doc;
};

const valid: [string, unknown][] = [
  ["the full sample", base],
  ["a popcorn System with labels only", { format: base.format, system: "fate-condensed", defaultMode: "popcorn", labels: { tab: "turnSequence", round: "exchange" } }],
  ["a card System", { format: base.format, system: "sample-cards", defaultMode: "cards", labels: { tab: "initiative", round: "round" }, groups: true }],
  ["manual ties", edit((doc) => void (doc.ties = "manual"))],
  ["a rolled score without a field", edit((doc) => void (doc.initiative = { source: "roll" }))],
];

const invalid: [string, unknown, string][] = [
  ["not an object", [], ""],
  ["another format", edit((doc) => void (doc.format = "skald/turn-order-profile/v2")), "/format"],
  ["an unknown key", edit((doc) => void (doc.extra = 1)), "/extra"],
  ["no labels", edit((doc) => void delete doc.labels), "/labels"],
  ["an unknown mode", edit((doc) => void (doc.defaultMode = "speed")), "/defaultMode"],
  ["an unknown tab word", edit((doc) => void ((doc.labels as Doc).tab = "combat")), "/labels/tab"],
  ["an unknown round word", edit((doc) => void ((doc.labels as Doc).round = "turn")), "/labels/round"],
  ["initiative by default without its source", edit((doc) => void delete doc.initiative), "/initiative"],
  ["an unknown source", edit((doc) => void ((doc.initiative as Doc).source = "cards")), "/initiative/source"],
  ["a modifier of 0", edit((doc) => void ((doc.initiative as Doc).modifiers = [{ id: "aim", add: 0 }])), "/initiative/modifiers/0/add"],
  ["a fractional modifier", edit((doc) => void ((doc.initiative as Doc).modifiers = [{ id: "aim", add: 1.5 }])), "/initiative/modifiers/0/add"],
  ["a modifier id that is not a word", edit((doc) => void ((doc.initiative as Doc).modifiers = [{ id: "Aim-1", add: 2 }])), "/initiative/modifiers/0/id"],
  ["the same modifier twice", edit((doc) => void ((doc.initiative as Doc).modifiers = [{ id: "aim", add: 2 }, { id: "aim", add: 3 }])), "/initiative/modifiers"],
  ["ties with no score", { format: base.format, system: "x", defaultMode: "free", labels: base.labels, ties: "manual" }, "/ties"],
  ["an unknown tie rule", edit((doc) => void (doc.ties = "random")), "/ties"],
  ["an empty surprise", edit((doc) => void (doc.surprise = {})), "/surprise"],
  ["advantage on surprise", edit((doc) => void (doc.surprise = { roll: "advantage" })), "/surprise/roll"],
  ["a surprise of 0", edit((doc) => void (doc.surprise = { add: 0 })), "/surprise/add"],
  ["a card rule for surprise, which no book states", edit((doc) => void (doc.surprise = { cards: "choose" })), "/surprise/cards"],
  ["groups as a word", edit((doc) => void (doc.groups = "yes")), "/groups"],
  ["a system id with capitals", edit((doc) => void (doc.system = "DnD")), "/system"],
];

describe("turn-order profile validator (ADR 0030)", () => {
  const schema = new Ajv({ allErrors: true }).compile(profileSchema);

  it.each(valid)("accepts %s, as does the JSON Schema", (_name, doc) => {
    expect(validateTurnOrderProfile(doc).issues).toEqual([]);
    expect(validateTurnOrderProfile(doc).profile).toEqual(doc);
    expect(schema(doc)).toBe(true);
  });

  it.each(invalid)("refuses %s and names where", (_name, doc, path) => {
    const result = validateTurnOrderProfile(doc);
    expect(result.profile).toBeNull();
    expect(result.issues.map((issue) => issue.path)).toContain(path);
  });

  it("the JSON Schema refuses what it can see without cross-checks", () => {
    for (const [name, doc, path] of invalid) {
      if (["/ties", "/initiative", "/initiative/modifiers"].includes(path)) continue;
      expect([name, schema(doc)]).toEqual([name, false]);
    }
  });
});

describe("turn-order profile readers", () => {
  const profile = base as unknown as TurnOrderProfile;

  it("reads a modifier's bonus", () => {
    expect(turnModifierAdd(profile, "readiedFirearm")).toBe(50);
    expect(turnModifierAdd(profile, "aim")).toBeNull();
  });

  it("offers the default method first; free and popcorn always; cards only to a card System", () => {
    expect(turnModesFor(null)).toEqual(["free", "popcorn"]);
    expect(turnModesFor(profile)).toEqual(["initiative", "free", "popcorn"]);
    expect(turnModesFor({ ...profile, defaultMode: "popcorn" })).toEqual(["popcorn", "initiative", "free"]);
    const cards = { format: base.format, system: "sample-cards", defaultMode: "cards", labels: base.labels } as TurnOrderProfile;
    expect(turnModesFor(cards)).toEqual(["cards", "free", "popcorn"]);
  });
});

describe("a character's initiative with surprise as the profile says (spec §9 S4)", () => {
  const d20 = { kind: "roll", dice: { count: 1, sides: 20 }, bonus: 3 } as const;
  const d6 = { kind: "roll", dice: { count: 1, sides: 6 }, bonus: -2 } as const;

  it("rolls the dice plus the bonus, and the dice alone with no bonus", () => {
    expect(initiativeNotation(d20, undefined, false)).toBe("1d20+3");
    expect(initiativeNotation(d6, undefined, false)).toBe("1d6-2");
    expect(initiativeNotation({ ...d20, bonus: 0 }, undefined, false)).toBe("1d20");
  });

  it("rolls a surprised D&D character twice and keeps the lower (SRD 5.2.1: disadvantage)", () => {
    expect(initiativeNotation(d20, { roll: "disadvantage" }, true)).toBe("2d20kl1+3");
    expect(initiativeNotation(d20, { roll: "disadvantage" }, false)).toBe("1d20+3");
  });

  it("adds the profile's surprise bonus to a surprised roll or value (Eclipse Phase: −3)", () => {
    expect(initiativeNotation(d6, { add: -3, freeTurn: true }, true)).toBe("1d6-5");
    expect(initiativeNotation({ ...d6, bonus: 3 }, { add: -3 }, true)).toBe("1d6");
    expect(initiativeValue({ kind: "value", score: 60 }, { add: -3 }, true)).toBe(57);
    expect(initiativeValue({ kind: "value", score: 60 }, { freeTurn: true }, true)).toBe(60);
    expect(initiativeValue({ kind: "value", score: 60 }, { add: -3 }, false)).toBe(60);
  });
});
