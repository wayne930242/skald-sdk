import type { MasterSkillDef, SkillsMaster, SpecializationGroup } from "@skald/types/schema";

export interface AvailableSkillsInput {
  skillsMaster: SkillsMaster | undefined;
  /** Ids already on the card. */
  currentIds: ReadonlySet<string>;
  /** The era's id in the skills master. */
  masterEraId: string;
  pulpSkills: boolean;
  dreamlands: boolean;
}

/**
 * The master skills a card can still add (the add-skill picker's 技能 tab): the era's default and
 * special skills not on the card, without specialization parents and options (those are picked
 * from the specialization tab), retired, Pulp-only (unless Pulp skills are on) and Dreamlands-only
 * skills (unless the Dreamlands variant is on).
 */
export function availableMasterSkills({ skillsMaster, currentIds, masterEraId, pulpSkills, dreamlands }: AvailableSkillsInput): MasterSkillDef[] {
  if (!skillsMaster?.skills) return [];
  const specializationParentIds = new Set(skillsMaster.specializations?.filter((group) => !group.retired).map((group) => group.id) || []);
  const specializationOptionIds = new Set(skillsMaster.specializations?.flatMap((group) => group.options.map((option) => option.id)) || []);
  return skillsMaster.skills.filter((skill) => {
    if (skill.retired) return false;
    if (currentIds.has(skill.id)) return false;
    if (specializationParentIds.has(skill.id)) return false;
    if (specializationOptionIds.has(skill.id)) return false;
    if (skill.isPulpOnly && !pulpSkills) return false;
    if (skill.isDreamlandsOnly) {
      if (!dreamlands) return false;
      const dreamlandsConfig = skill.eras?.["dreamlands"];
      if (!dreamlandsConfig) return false;
      return dreamlandsConfig.availability === "default" || dreamlandsConfig.availability === "special";
    }
    const eraConfig = skill.eras?.[masterEraId];
    if (!eraConfig) return false;
    return eraConfig.availability === "default" || eraConfig.availability === "special";
  });
}

/** The specialization groups the picker offers (retired groups only display stored rows). */
export function activeSpecializations(skillsMaster: SkillsMaster | undefined): SpecializationGroup[] {
  return (skillsMaster?.specializations || []).filter((group) => !group.retired);
}
