import { describe, expect, it } from "vitest";
import { isOccupationMarked, setOccupationMarks } from "./occupation-marks";
import {
  applyOccupationTemplate,
  compareOccupationTemplate,
  describeSkillPointFormula,
  pendingFixedSkills,
  pointsAboveBase,
  unmarkedWithOccupationPoints,
  type CompareOptions,
  type TemplateRow,
} from "./occupation-template";
import type { AllocatedSkill } from "./skill-allocation";

const row = (id: string, fields: Partial<AllocatedSkill> = {}): AllocatedSkill => ({ id, name: id, baseValue: 5, value: 5, ...fields });

describe("occupation marks (the edit row's 本職 toggle)", () => {
  const rows = [row("psychology", { value: 50, occupationPoints: 40 }), row("library_use", { occupational: false }), row("credit_rating", { baseValue: 0, value: 30 })];

  it("marks a row on its flag and in the card's list, and leaves its points alone", () => {
    const next = setOccupationMarks(rows, ["law"], ["library_use"], true);
    expect(next.skills.find((entry) => entry.id === "library_use")).toEqual({ ...rows[1], occupational: true });
    expect(next.skills[0]).toBe(rows[0]);
    expect(next.occupationalSkills).toEqual(["law", "library_use"]);
  });

  it("unmarks a row the card's list marked, even where its own flag was unset", () => {
    const next = setOccupationMarks(rows, ["psychology", "law"], ["psychology"], false);
    expect(next.skills[0]).toMatchObject({ occupational: false, value: 50, occupationPoints: 40 });
    expect(next.occupationalSkills).toEqual(["law"]);
    expect(isOccupationMarked(next.skills[0], next.occupationalSkills)).toBe(false);
  });

  it("never unmarks Credit Rating and ignores ids the sheet does not have", () => {
    const next = setOccupationMarks(rows, ["credit_rating"], ["credit_rating", "law"], false);
    expect(next.skills).toEqual(rows);
    expect(next.occupationalSkills).toEqual(["credit_rating"]);
    expect(isOccupationMarked(rows[2], [])).toBe(true);
  });

  it("reads a row's own flag before the card's list", () => {
    expect(isOccupationMarked(rows[1], ["library_use"])).toBe(false);
    expect(isOccupationMarked(rows[0], ["psychology"])).toBe(true);
  });
});

const groups: Record<string, string[]> = { interpersonal: ["charm", "fast_talk", "intimidate", "persuade"] };
const options: CompareOptions = {
  allowedIds: (choice) => (choice.type === "group" ? groups[choice.group ?? ""] ?? [] : choice.options ?? []),
  nameMatches: (candidate, fixedId) => {
    const names: Record<string, string[]> = { "science:physics": ["physics", "物理學"], "art_craft:photography": ["photography", "攝影"] };
    return (names[fixedId] ?? []).includes(candidate.specializationName ?? "");
  },
};

describe("occupation template comparison", () => {
  // Two fixed bare parents, a fixed specialty, a choice slot and a personal specialty
  const template = {
    fixed: ["art_craft", "science", "science:physics", "library_use", "swim", "library_use"],
    choices: [{ type: "group" as const, group: "interpersonal", count: 2 }],
    personal: 1,
  };

  it("finds the row each fixed skill stands for, and what is still unmarked or missing", () => {
    const rows: TemplateRow[] = [
      { id: "library_use", marked: true },
      { id: "science[1]", marked: false, specializationName: "化學" },
      { id: "science[2]", marked: false, specializationName: "物理學" },
      { id: "art_craft[1]", marked: false, unnamedSlot: true },
      { id: "charm", marked: true },
      { id: "persuade", marked: false },
      { id: "occult", marked: true },
      { id: "history", marked: true },
      { id: "credit_rating", marked: true },
    ];
    const result = compareOccupationTemplate(template, rows, options);
    expect(result.fixed).toEqual([
      { id: "art_craft", rowId: "art_craft[1]", status: "unmarked" },
      { id: "science", rowId: "science[1]", status: "unmarked" },
      { id: "science:physics", rowId: "science[2]", status: "unmarked" },
      { id: "library_use", rowId: "library_use", status: "marked" },
      { id: "swim", status: "missing" },
    ]);
    expect(result.choices).toEqual([{ choice: template.choices[0], rowIds: ["charm"] }]);
    expect(result.personal).toEqual({ required: 1, rowIds: ["occult"] });
    expect(result.others).toEqual(["history"]);
  });

  it("gives a fixed specialty a blank slot only when no named row matches", () => {
    const rows: TemplateRow[] = [
      { id: "science[1]", marked: true, specializationName: "化學" },
      { id: "science[2]", marked: false, unnamedSlot: true },
    ];
    const result = compareOccupationTemplate({ fixed: ["science:physics", "science"], choices: [], personal: 0 }, rows, options);
    expect(result.fixed).toEqual([
      { id: "science:physics", rowId: "science[2]", status: "unnamedSlot" },
      { id: "science", rowId: "science[1]", status: "marked" },
    ]);
  });

  it("applies the fixed skills as marks without touching points, and names a blank slot", () => {
    const sheet = [
      row("library_use", { value: 60, baseValue: 20, interestPoints: 40 }),
      row("science[1]", { isSpecialization: true }),
      row("law", { value: 45, occupational: false, occupationPoints: 40 }),
      row("charm", { value: 15, baseValue: 15 }),
    ];
    const marks = ["charm"];
    const rows: TemplateRow[] = sheet.map((entry) => ({
      id: entry.id, marked: isOccupationMarked(entry, marks), specializationName: entry.specializationName,
      unnamedSlot: entry.id === "science[1]",
    }));
    const result = compareOccupationTemplate({ fixed: ["library_use", "science:physics", "law"], choices: [{ type: "group", group: "interpersonal", count: 1 }], personal: 0 }, rows, options);
    expect(pendingFixedSkills(result).map((entry) => entry.rowId)).toEqual(["library_use", "science[1]", "law"]);
    const next = applyOccupationTemplate(sheet, marks, result, (id) => (id === "science:physics" ? "物理學" : id));
    expect(next.skills).toEqual([
      { ...sheet[0], occupational: true },
      { ...sheet[1], specializationName: "物理學", occupational: true },
      { ...sheet[2], occupational: true },
      sheet[3],
    ]);
    expect(next.occupationalSkills).toEqual(["charm", "library_use", "science[1]", "law"]);
  });

  it("has nothing to apply once every fixed skill is marked", () => {
    const rows: TemplateRow[] = [{ id: "law", marked: true }];
    const result = compareOccupationTemplate({ fixed: ["law"], choices: [], personal: 0 }, rows, options);
    expect(pendingFixedSkills(result)).toEqual([]);
  });
});

describe("occupation budget references", () => {
  const rows = [
    row("psychology", { baseValue: 10, value: 70, occupationPoints: 40 }),
    row("library_use", { baseValue: 20, value: 50 }),
    row("dodge", { baseValue: 30, value: 30, occupationPoints: 10 }),
    row("cthulhu_mythos", { baseValue: 0, value: 12 }),
    row("ride", { baseValue: 5, value: 25, hiddenByEra: true }),
  ];
  const marked = (entry: AllocatedSkill) => entry.id === "psychology";

  it("sums the points above base on marked and other rows, growth included, Mythos and hidden rows aside", () => {
    expect(pointsAboveBase(rows, marked)).toEqual({ occupation: 60, other: 30 });
  });

  it("lists unmarked rows that spend occupation points", () => {
    expect(unmarkedWithOccupationPoints(rows, marked)).toEqual(["dodge"]);
  });
});

describe("skill point formula terms", () => {
  it("reads the occupation data's formulas", () => {
    expect(describeSkillPointFormula("=[edu] * 4")).toEqual([{ attributes: ["edu"], multiplier: 4 }]);
    expect(describeSkillPointFormula("=[edu] * 2 + MAX([app], [dex], [str]) * 2")).toEqual([
      { attributes: ["edu"], multiplier: 2 },
      { attributes: ["app", "dex", "str"], multiplier: 2 },
    ]);
    expect(describeSkillPointFormula("=[edu] * 4 + [int]")).toEqual([{ attributes: ["edu"], multiplier: 4 }, { attributes: ["int"], multiplier: 1 }]);
  });

  it("gives up on a formula outside that shape", () => {
    expect(describeSkillPointFormula("=FLOOR([edu] / 2)")).toBeNull();
    expect(describeSkillPointFormula("")).toBeNull();
  });
});
