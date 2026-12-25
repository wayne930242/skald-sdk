import type { SkillItemData, SkillsMaster } from "@skald/types/schema";
import type { LoadedSystem } from "@skald/types/system";
import {
  buildDefaultCocSkills,
  buildFormulaContext,
} from "@skald/system-coc7e/public/coc-default-skills";

/**
 * The skill list the character sheet is showing right now.
 *
 * A character whose `skills` array was never stored displays the era's
 * default skills (the skill-list field computes them on the fly), so any
 * dialog that rewrites `skills` has to start from that same list.
 */
export function resolveCurrentSkills(
  data: Record<string, unknown>,
  system: LoadedSystem,
): SkillItemData[] {
  const stored = data.skills as SkillItemData[] | undefined;
  if (stored) return stored;

  const era = (data.era as string) || "1920s";
  const skillsField = system.schema.fields?.skills as
    | { defaultSkills?: string[] }
    | undefined;

  return buildDefaultCocSkills({
    defaultSkills: skillsField?.defaultSkills,
    skillsMaster: system.gameData.skills as SkillsMaster | undefined,
    skillMasterEraId: system.mappings.eraMappings[era] || era,
    formulaContext: buildFormulaContext(data),
    dreamlandsEnabled:
      (data.ruleVariants as { dreamlands?: boolean } | undefined)?.dreamlands ??
      false,
    getCategoryMapping: (category) =>
      system.mappings.categoryMappings[category] || "other",
  });
}
