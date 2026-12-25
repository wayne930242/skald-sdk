/**
 * What differs between CoC 7e family Systems in how skill ids are read, beyond
 * the skill master itself. One table per System; shared code never branches on
 * a slug, it asks for the System's rules.
 */
export interface Coc7eSkillRules {
  /** Occupation choice group id (`choices[].group`) -> the skill ids it offers. */
  occupationSkillGroups: Record<string, string[]>;
  /** Legacy or dirty skill id (old occupation data, stored snapshots) -> canonical id. */
  skillIdAliases: Record<string, string>;
  /** Legacy `art:<name>` specialization -> canonical id. */
  artSkillAliases: Record<string, string>;
}

export { COC7E_SKILL_RULES } from "./skill-rule-tables";
