import type { Coc7eFamilySlug } from "@skald/types/system";
import type { Coc7eSkillRules } from "./skill-rules";

/** The skills of the skills master that take a specialty, by group. */
const RULES: Coc7eSkillRules = {
  occupationSkillGroups: {
    fighting: ["fighting"],
    firearms: ["firearms"],
    science: ["science"],
    art_craft: ["art_craft"],
    language: ["language"],
  },
  skillIdAliases: {},
  artSkillAliases: {},
};

export const COC7E_SKILL_RULES: Record<Coc7eFamilySlug, Coc7eSkillRules> = {
  coc7e: RULES,
  "coc7e-kc": RULES,
};
