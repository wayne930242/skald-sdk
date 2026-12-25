import { describe, expect, it } from "vitest";
import { MIN_PRINT_FONT, SKILL_FIT_STEPS, lineHeight, numberCellWidths, planSkillColumns, rowFonts, type SkillLine } from "../skill-columns";

const cells = [{ key: "score", widthAt9pt: 50 }];
const heading = (category: string): SkillLine => ({ kind: "heading", category });
const skill = (category: string, name: string): SkillLine => ({ kind: "skill", category, name, bold: false, row: null });

describe("skill columns", () => {
  it("scales each configured cell from its own 9pt width", () => {
    const custom = [{ key: "rank", widthAt9pt: 18 }, { key: "mark", widthAt9pt: 9 }];
    const step = { ...SKILL_FIT_STEPS[0], font: 8 };
    expect(numberCellWidths(step, custom)).toEqual({ rank: 16, mark: 8 });
  });

  it("no step prints anything under 7pt", () => {
    for (const step of SKILL_FIT_STEPS) {
      for (const size of Object.values(rowFonts(step))) expect(size).toBeGreaterThanOrEqual(MIN_PRINT_FONT);
    }
  });

  it("starts at a later step when the document measured an overflow", () => {
    const lines = [heading("a"), ...Array.from({ length: 20 }, (_, index) => skill("a", `技能${index}`))];
    expect(planSkillColumns(lines, 500, 538, { cells: cells }, 0)?.stepIndex).toBe(0);
    expect(planSkillColumns(lines, 500, 538, { cells: cells }, 3)?.stepIndex).toBe(3);
  });

  it("a long name wraps and takes a taller row; a list no step can hold returns null", () => {
    const step = SKILL_FIT_STEPS[0];
    const long = skill("a", "藝術／手藝：非常非常非常非常非常非常非常非常長的自訂專攻名稱");
    expect(lineHeight(long, step, 538, cells)).toBeGreaterThan(step.row);
    const endless = [heading("a"), ...Array.from({ length: 400 }, (_, index) => skill("a", `技能${index}`))];
    expect(planSkillColumns(endless, 500, 538, { cells: cells })).toBeNull();
  });
});
