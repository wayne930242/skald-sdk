import { getCoc7eFamilyData, type Coc7eFamilyData } from "@skald/system-coc7e/data-access/family-data";
import { SCHEMA_TO_MASTER_SKILL_ID } from "../domain/constants";

/** Ids the System's skill master holds: skills, specialization groups and their options. */
const validSkillIdsBySystem = new Map<string, ReadonlySet<string>>();

function validSkillIds(family: Coc7eFamilyData): ReadonlySet<string> {
  let ids = validSkillIdsBySystem.get(family.slug);
  if (!ids) {
    const { skills, specializations } = family.skillsMaster;
    ids = new Set<string>([
      ...skills.map((skill) => skill.id),
      ...specializations.map((group) => group.id),
      ...specializations.flatMap((group) =>
        (group.options || []).map((option) => option.id),
      ),
    ]);
    validSkillIdsBySystem.set(family.slug, ids);
  }
  return ids;
}

function isKnownSkillId(family: Coc7eFamilyData, skillId: string): boolean {
  return validSkillIds(family).has(skillId) && family.namedSkillIds.has(skillId);
}

function hasKnownSkillParent(family: Coc7eFamilyData, skillId: string): boolean {
  const specMatch = skillId.match(/^(.+):(.+)$/);
  if (!specMatch) return false;
  return isKnownSkillId(family, specMatch[1]);
}

function normalizeLegacyArtSkill(
  family: Coc7eFamilyData,
  skillId: string,
): string | null {
  if (!skillId.startsWith("art:")) {
    return null;
  }

  const specialization = skillId.slice("art:".length);
  const explicit = family.skillRules.artSkillAliases[specialization];
  if (explicit) {
    return explicit;
  }

  const migrated = `art_craft:${specialization}`;
  if (isKnownSkillId(family, migrated)) {
    return migrated;
  }

  return "art_craft";
}

/**
 * Normalize legacy/dirty CoC7e skill IDs into canonical skill IDs used by the
 * skills-master and next-intl messages of the CoC 7e family System `systemId`
 * (the classic System when omitted). Returns null for unresolved values.
 *
 * The aliases are the System's own (`skillRules`).
 */
export function normalizeCoc7eSkillId(
  skillId: string,
  systemId?: string | null,
): string | null {
  if (!skillId) return null;
  const family = getCoc7eFamilyData(systemId);

  const mappedBySchema = SCHEMA_TO_MASTER_SKILL_ID[skillId] || skillId;
  const mappedByAlias =
    family.skillRules.skillIdAliases[mappedBySchema] || mappedBySchema;
  const mappedArt = normalizeLegacyArtSkill(family, mappedByAlias) || mappedByAlias;

  if (isKnownSkillId(family, mappedArt)) {
    return mappedArt;
  }

  // Keep legacy specialization ids when parent skill is valid.
  if (hasKnownSkillParent(family, mappedArt)) {
    return mappedArt;
  }

  return null;
}

/**
 * Normalize an array of skill IDs and remove duplicates/unresolved values.
 */
export function normalizeCoc7eSkillIds(
  skillIds: string[],
  systemId?: string | null,
): string[] {
  const normalized = skillIds
    .map((skillId) => normalizeCoc7eSkillId(skillId, systemId))
    .filter((skillId): skillId is string => skillId !== null);

  return [...new Set(normalized)];
}
