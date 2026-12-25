import type { SkillsMaster } from "@skald/types/schema";
import {
  COC7E_CLASSIC_SLUG,
  type Coc7eFamilySlug,
} from "@skald/types/system";
import type {
  Archetype,
  CreditRatingRange,
  ExperiencePackagesData,
  ParsedOccupation,
  TalentsData,
  CreditPreset,
  WeaponOption,
} from "../domain/types";
import classicSkillsMaster from "@skald/system-coc7e/data/coc7e/skills-master.json";
import classicOccupations from "@skald/system-coc7e/data/coc7e/occupations.json";
import classicArchetypes from "@skald/system-coc7e/data/coc7e/archetypes.json";
import classicTalents from "@skald/system-coc7e/data/coc7e/talents.json";
import classicExperiencePackages from "@skald/system-coc7e/data/coc7e/experience-packages.json";
import classicWeapons from "@skald/system-coc7e/data/coc7e/weapons.json";
import classicCreditRating from "@skald/system-coc7e/data/coc7e/credit-rating.json";
import classicCreditPresets from "@skald/system-coc7e/data/coc7e/credit-presets.json";
import classicSchema from "@skald/system-coc7e/data/coc7e/schema.json";
import { coc7eFamilySlugOrClassic, namedSkillIds } from "./family-messages";
import { HOST_EDITION_DATA } from "./host-edition/data";
import { COC7E_SKILL_RULES, type Coc7eSkillRules } from "../domain/skill-rules";

export type ComputedFormulas = Record<string, { formula: string; description?: string }>;

/**
 * The bundled game data of one CoC 7e family System, for the handlers, modals
 * and renderers that need it synchronously. Every member has the same shape;
 * the shared code reads the entry of the System it runs for and never the
 * files of another member.
 */
export interface Coc7eFamilyData {
  slug: Coc7eFamilySlug;
  skillsMaster: SkillsMaster;
  occupations: ParsedOccupation[];
  archetypes: Archetype[];
  talents: TalentsData;
  experiencePackages: ExperiencePackagesData;
  weapons: WeaponOption[];
  creditRating: CreditRatingRange[];
  creditPresets: CreditPreset[];
  /** `computed` of the System's schema: what the recalculate handler evaluates. */
  computed: ComputedFormulas | undefined;
  /** Skill ids that have a name (`skill.<id>` of the English messages). */
  namedSkillIds: ReadonlySet<string>;
  skillRules: Coc7eSkillRules;
}

const CLASSIC_DATA: Coc7eFamilyData = {
  slug: "coc7e",
  skillsMaster: classicSkillsMaster as unknown as SkillsMaster,
  occupations: classicOccupations as ParsedOccupation[],
  archetypes: classicArchetypes as Archetype[],
  talents: classicTalents as TalentsData,
  experiencePackages: classicExperiencePackages as ExperiencePackagesData,
  weapons: classicWeapons as WeaponOption[],
  creditRating: classicCreditRating as CreditRatingRange[],
  creditPresets: classicCreditPresets.presets as CreditPreset[],
  computed: classicSchema.computed as ComputedFormulas | undefined,
  namedSkillIds: namedSkillIds("coc7e"),
  skillRules: COC7E_SKILL_RULES.coc7e,
};

const FAMILY_DATA: Partial<Record<Coc7eFamilySlug, Coc7eFamilyData>> = {
  coc7e: CLASSIC_DATA,
  ...HOST_EDITION_DATA,
};

/**
 * Bundled data of the family System `slug`. Anything that is not a family
 * slug (no System in context, a test without a provider) reads the classic
 * System, which is what this code served before the family existed.
 */
export function getCoc7eFamilyData(
  slug: string | null | undefined = COC7E_CLASSIC_SLUG,
): Coc7eFamilyData {
  return FAMILY_DATA[coc7eFamilySlugOrClassic(slug)] ?? CLASSIC_DATA;
}
