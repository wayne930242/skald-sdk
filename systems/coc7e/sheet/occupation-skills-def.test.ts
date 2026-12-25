import { describe, it, expect } from "vitest";
import { resolveOccupationSkillsDef } from "./occupation-skills-def";
import type { ParsedOccupation } from "@skald/system-coc7e/public/types";

describe("resolveOccupationSkillsDef", () => {
  it("returns parsed definition for built-in occupation", () => {
    const occupations = [
      {
        id: "1920s:lamplighter",
        name: "點燈人",
        creditMin: 1,
        creditMax: 9,
        skillPointFormula: "=[edu] * 4",
        originalSkillText: "",
        skills: {
          fixed: ["climb", "listen"],
          choices: [{ type: "group", group: "interpersonal", count: 1 }],
        },
      },
    ] as ParsedOccupation[];

    expect(resolveOccupationSkillsDef(occupations, "點燈人")).toEqual(
      occupations[0].skills,
    );
  });

  it("returns manual-selection definition for custom occupation", () => {
    const occupations = [] as ParsedOccupation[];

    expect(resolveOccupationSkillsDef(occupations, "自訂職業")).toEqual({
      fixed: [],
      choices: [],
      personal: 0,
    });
  });
});
