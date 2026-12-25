import { describe, expect, it } from "vitest";
import { applySkillEdit, nextSkillPoints, readSkillSplit, skillPools, type AllocatedSkill } from "./skill-allocation";

const psychology: AllocatedSkill = { id: "psychology", name: "psychology", baseValue: 10, value: 70, occupationPoints: 40, interestPoints: 10 };

describe("skill split", () => {
  it("reads base, the two pools and the growth above them from one row", () => {
    expect(readSkillSplit(psychology)).toEqual({ base: 10, occupation: 40, interest: 10, growth: 10, total: 70 });
  });

  it("reads a row from before the split as all growth, and a never-set value as its base", () => {
    expect(readSkillSplit({ id: "charm", name: "charm", baseValue: 15, value: 55 })).toMatchObject({ occupation: 0, interest: 0, growth: 40 });
    expect(readSkillSplit({ id: "charm", name: "charm", baseValue: 15 })).toMatchObject({ growth: 0, total: 15 });
  });

  it("writes value = base + occupation + interest + growth and drops empty pools", () => {
    const next = applySkillEdit(psychology, { occupation: 0, interest: 20, growth: 5 }, { customName: false });
    expect(next.value).toBe(35);
    expect(next).not.toHaveProperty("occupationPoints");
    expect(next.interestPoints).toBe(20);
    expect(next.baseValue).toBe(10);
  });

  it("keeps a specialization's name without brackets, and a custom skill's base and name", () => {
    const art = applySkillEdit({ id: "art_craft[1]", name: "art_craft", baseValue: 5, value: 5, isSpecialization: true }, { occupation: 30, interest: 0, growth: 0, name: "（攝影）" }, { customName: false });
    expect(art).toMatchObject({ specializationName: "攝影", value: 35, occupationPoints: 30 });
    const custom = applySkillEdit({ id: "custom_1", name: "Old", baseValue: 1, value: 1, isUserAdded: true }, { base: 20, occupation: 0, interest: 5, growth: 0, name: "駕駛飛艇", occupational: true }, { customName: true });
    expect(custom).toMatchObject({ name: "駕駛飛艇", baseValue: 20, value: 25, occupational: true });
  });
});

describe("skill point pools", () => {
  const rows: AllocatedSkill[] = [
    psychology,
    { id: "library_use", name: "library_use", baseValue: 20, value: 60, occupationPoints: 40 },
    { id: "anthropology", name: "anthropology", baseValue: 1, value: 31, interestPoints: 30, hiddenByEra: true },
  ];

  it("counts each pool's points, leaving out rows the era hides", () => {
    expect(skillPools(rows, { occupation: 272, interest: 110 })).toEqual({
      occupation: { total: 272, used: 80 },
      interest: { total: 110, used: 10 },
    });
  });

  it("stores the totals and the points used, keeping the bonus pool", () => {
    const pools = skillPools(rows, { occupation: 272, interest: undefined });
    expect(nextSkillPoints({ occupationTotal: 200, interestTotal: 90, bonusTotal: 20, bonusUsed: 5 }, pools)).toEqual({
      occupationTotal: 272, occupationUsed: 80, interestTotal: 90, interestUsed: 10, bonusTotal: 20, bonusUsed: 5,
    });
  });
});
