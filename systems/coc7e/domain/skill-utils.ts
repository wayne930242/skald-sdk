import type { SkillsMaster } from "@skald/types/schema";

/**
 * Parsed skill ID structure
 * Supports formats:
 * - "charm" - Regular skill
 * - "fighting:brawl" - Specific specialization
 * - "fighting[1]" - Blank specialization slot
 */
export interface ParsedSkillId {
  /** ID in skills-master (e.g., "charm", "fighting:brawl", "fighting") */
  masterId: string;
  /** Display ID (e.g., "charm", "fighting:brawl", "fighting[1]") */
  displayId: string;
  /** Whether this is a blank slot */
  isBlankSlot: boolean;
  /** Slot number for blank slots */
  slotNumber?: number;
  /** Parent skill ID for blank slots */
  parentSkillId?: string;
}

/**
 * Parse a skill ID into its components
 */
export function parseSkillId(skillId: string): ParsedSkillId {
  // Check for blank slot format: parent[n]
  const blankMatch = skillId.match(/^(.+)\[(\d+)\]$/);
  if (blankMatch) {
    return {
      masterId: blankMatch[1],
      displayId: skillId,
      isBlankSlot: true,
      slotNumber: parseInt(blankMatch[2], 10),
      parentSkillId: blankMatch[1],
    };
  }

  // Regular skill or specific specialization (e.g., "fighting:brawl")
  return {
    masterId: skillId,
    displayId: skillId,
    isBlankSlot: false,
  };
}

const fallbackByMaster = new WeakMap<SkillsMaster, (key: string) => boolean>();
// These sheet checks share the skill_check payload, but their labels are not skill identities.
const nonSkillFields = new Set(["str", "con", "siz", "dex", "app", "int", "pow", "edu", "san", "luck", "luck_track"]);
const nonSkillPrefixes = ["weapon:", "damage:", "hp:", "development:"];
const unknownSkillKey = (key: string) =>
  !nonSkillFields.has(key) && !nonSkillPrefixes.some(prefix => key.startsWith(prefix)) &&
  !key.startsWith("custom_") && !parseSkillId(key).isBlankSlot;

/** Only keys outside the sheet's vocabulary (such as bot commands) may fall back to the name.
 * A missing sheet key means the row is gone, not that a namesake can replace it. */
export function skillNameFallback(master: SkillsMaster | undefined) {
  if (!master) return unknownSkillKey;
  const cached = fallbackByMaster.get(master);
  if (cached) return cached;
  const ids = new Set(master.skills.map(skill => skill.id));
  for (const group of master.specializations ?? []) {
    ids.add(group.id);
    for (const option of group.options) ids.add(option.id);
  }
  const accepts = (key: string) => !ids.has(key) && unknownSkillKey(key);
  fallbackByMaster.set(master, accepts);
  return accepts;
}
