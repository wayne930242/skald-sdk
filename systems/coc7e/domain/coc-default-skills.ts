import type { MasterSkillDef, SkillsMaster } from "@skald/types/schema";
import type { SkillItemData } from "@skald/system-coc7e/domain/types";
import { evaluateFormulaSource } from "@skald/formula";
import { parseSkillId } from "./skill-utils";

/**
 * Build formula evaluation context from character data.
 * Extracts attribute values (str, dex, etc.) for formula evaluation.
 */
export function buildFormulaContext(
  data: Record<string, unknown>,
): Record<string, number> {
  const context: Record<string, number> = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === "number") {
      context[key] = value;
    } else if (typeof value === "object" && value !== null) {
      const obj = value as Record<string, unknown>;
      if (typeof obj.value === "number") {
        context[key] = obj.value;
      }
    }
  }
  return context;
}

/**
 * Evaluate a skill baseValue that may be a number or a formula string.
 * Formula strings use the shared Excel-like grammar, for example
 * `=FLOOR([dex] / 2)`.
 */
export function evaluateBaseValue(
  baseValue: number | string | undefined,
  context: Record<string, number>,
  fallback: number = 1,
): number {
  if (baseValue === undefined) return fallback;
  if (typeof baseValue === "number") return baseValue;

  const result = evaluateFormulaSource({
    formulaId: "coc7e.skill.base-value",
    source: baseValue,
    resultType: "number",
    character: context,
  });
  if (result.status === "error") {
    throw new Error(
      `Cannot compute skill base value (${result.error.category}): ${result.error.message}`,
    );
  }
  if (typeof result.value !== "number") {
    throw new Error("Skill base formula did not return a number.");
  }
  return Math.floor(result.value);
}

export interface BuildDefaultCocSkillsInput {
  /** `defaultSkills` of the schema's coc-skill-list field */
  defaultSkills?: string[];
  skillsMaster?: SkillsMaster;
  /** Era id as used in skills-master (after era mapping) */
  skillMasterEraId: string;
  formulaContext: Record<string, number>;
  dreamlandsEnabled: boolean;
  getCategoryMapping: (masterCategory: string) => string;
}

/**
 * Skill list a character shows while its `skills` array has never been
 * stored: schema default skills, then the era's default skills, then
 * Dreamlands skills when that rule is on.
 */
export function buildDefaultCocSkills({
  defaultSkills,
  skillsMaster,
  skillMasterEraId,
  formulaContext,
  dreamlandsEnabled,
  getCategoryMapping,
}: BuildDefaultCocSkillsInput): SkillItemData[] {
  const skillMasterMap = new Map<string, MasterSkillDef>();
  if (skillsMaster) {
    for (const skill of skillsMaster.skills) {
      skillMasterMap.set(skill.id, skill);
    }
  }
  const skillMap = new Map<string, SkillItemData>();
  const excludedParentIds = new Set<string>();

  // Phase 1: Process schema-defined default skills
  for (const skillId of defaultSkills || []) {
    const parsed = parseSkillId(skillId);

    if (parsed.isBlankSlot) {
      const parentDef = skillMasterMap.get(parsed.parentSkillId!);
      const parentEraConfig = parentDef?.eras[skillMasterEraId];
      // The era bundles the group into one skill: its plain row comes from phase 2.
      if (parentEraConfig?.bundled) continue;
      const baseValue = evaluateBaseValue(
        parentEraConfig?.baseValue,
        formulaContext,
      );
      const schemaCategory = getCategoryMapping(
        parentDef?.category || "general",
      );

      skillMap.set(parsed.displayId, {
        id: parsed.displayId,
        name: parsed.parentSkillId!,
        baseValue,
        value: baseValue,
        category: schemaCategory,
        improved: false,
        isSpecialization: true,
        specializationName: "",
        canImprove: parentDef?.canImprove,
        hiddenByEra: !parentEraConfig,
      });
      excludedParentIds.add(parsed.parentSkillId!);
    } else {
      const masterDef = skillMasterMap.get(parsed.masterId);
      const eraConfig = masterDef?.eras[skillMasterEraId];

      if (eraConfig || !masterDef) {
        const baseValue = evaluateBaseValue(
          eraConfig?.baseValue,
          formulaContext,
        );
        const schemaCategory = getCategoryMapping(
          masterDef?.category || "general",
        );

        skillMap.set(parsed.displayId, {
          id: parsed.displayId,
          name: parsed.masterId,
          baseValue,
          value: baseValue,
          category: schemaCategory,
          improved: false,
          isSpecialization: masterDef?.isSpecialization,
          specializationName: "",
          canImprove: masterDef?.canImprove,
          hiddenByEra: false,
        });

        if (masterDef?.parentSkill) {
          excludedParentIds.add(masterDef.parentSkill);
        }
      }
    }
  }

  // Phase 2: Add era default skills (only those not already in skillMap)
  if (skillsMaster) {
    for (const masterDef of skillsMaster.skills) {
      const eraConfig = masterDef.eras[skillMasterEraId];

      if (masterDef.retired) continue;
      if (eraConfig?.availability !== "default") continue;
      if (skillMap.has(masterDef.id)) continue;
      if (excludedParentIds.has(masterDef.id)) continue;

      const baseValue = evaluateBaseValue(eraConfig.baseValue, formulaContext);
      const schemaCategory = getCategoryMapping(masterDef.category);

      skillMap.set(masterDef.id, {
        id: masterDef.id,
        name: masterDef.id,
        baseValue,
        value: baseValue,
        category: schemaCategory,
        improved: false,
        isSpecialization: masterDef.isSpecialization,
        specializationName: "",
        canImprove: masterDef.canImprove,
        hiddenByEra: false,
      });
    }
  }

  // Phase 3: Add Dreamlands skills if rule is enabled
  if (skillsMaster && dreamlandsEnabled) {
    for (const masterDef of skillsMaster.skills) {
      if (!masterDef.isDreamlandsOnly) continue;
      if (skillMap.has(masterDef.id)) continue;

      // Get era config from "dreamlands" era
      const eraConfig = masterDef.eras["dreamlands"];
      if (!eraConfig) continue;

      const baseValue = evaluateBaseValue(eraConfig.baseValue, formulaContext);
      const schemaCategory = getCategoryMapping(masterDef.category);

      skillMap.set(masterDef.id, {
        id: masterDef.id,
        name: masterDef.id,
        baseValue,
        value: baseValue,
        category: schemaCategory,
        improved: false,
        isSpecialization: masterDef.isSpecialization,
        specializationName: "",
        canImprove: masterDef.canImprove,
        hiddenByEra: false,
        isDreamlandsOnly: true,
      });
    }
  }

  return Array.from(skillMap.values());
}

export interface ApplyEraToStoredSkillsInput {
  skillsMaster?: SkillsMaster;
  skillMasterEraId: string;
  formulaContext: Record<string, number>;
  dreamlandsEnabled: boolean;
}

/**
 * Re-derive the era-dependent fields (base value, hidden-by-era, specialization
 * flags) of a stored `skills` array. Values the player entered (`value`,
 * `improved`, names) are kept as stored.
 */
export function applyEraToStoredSkills(
  stored: SkillItemData[],
  {
    skillsMaster,
    skillMasterEraId,
    formulaContext,
    dreamlandsEnabled,
  }: ApplyEraToStoredSkillsInput,
): SkillItemData[] {
  const skillMasterMap = new Map<string, MasterSkillDef>();
  if (skillsMaster) {
    for (const skill of skillsMaster.skills) {
      skillMasterMap.set(skill.id, skill);
    }
  }

  /**
   * The era formula's base, unless the row is marked `baseDerived` (the wizard
   * replaced its base): that stored base stays. Unmarked rows follow the formula.
   */
  const baseOf = (
    skill: SkillItemData,
    configBase: number | string | undefined,
  ): number => {
    const storedBase = typeof skill.baseValue === "number" ? skill.baseValue : undefined;
    if (skill.baseDerived === true && storedBase !== undefined) return storedBase;
    return configBase !== undefined
      ? evaluateBaseValue(configBase, formulaContext, storedBase ?? 1)
      : (storedBase ?? 1);
  };

  return stored.map((skill): SkillItemData => {
    const parsed = parseSkillId(skill.id);

    if (parsed.isBlankSlot) {
      const parentDef = skillMasterMap.get(parsed.parentSkillId!);
      const parentEraConfig = parentDef?.eras[skillMasterEraId];
      const hiddenByEra = !parentEraConfig && !!parentDef;
      // Use era config formula, or fall back to stored numeric value
      const baseValue = baseOf(skill, parentEraConfig?.baseValue);
      return {
        ...skill,
        baseValue,
        hiddenByEra,
        isSpecialization: true,
      };
    }

    const masterDef = skillMasterMap.get(parsed.masterId);

    // Handle Dreamlands-only skills specially
    if (masterDef?.isDreamlandsOnly || skill.isDreamlandsOnly) {
      const dreamlandsConfig = masterDef?.eras["dreamlands"];
      const hiddenByEra = !dreamlandsEnabled;
      const baseValue = baseOf(skill, dreamlandsConfig?.baseValue);
      return {
        ...skill,
        baseValue,
        hiddenByEra,
        isDreamlandsOnly: true,
        isSpecialization:
          skill.isSpecialization || masterDef?.isSpecialization,
      };
    }

    const eraConfig = masterDef?.eras[skillMasterEraId];
    const hiddenByEra = !eraConfig && !!masterDef;
    // Use era config formula, or fall back to stored numeric value
    const baseValue = baseOf(skill, eraConfig?.baseValue);
    return {
      ...skill,
      baseValue,
      hiddenByEra,
      isSpecialization: skill.isSpecialization || masterDef?.isSpecialization,
    };
  });
}

/** What the CoC skill list needs from the loaded system */
export interface CocSkillSystem {
  getSkillsMaster: () => SkillsMaster | undefined;
  getEraMappingId: (era: string) => string;
  getCategoryMapping: (masterCategory: string) => string;
}

export interface ResolveCocSkillItemsInput {
  /** `defaultSkills` of the schema's coc-skill-list field */
  defaultSkills?: string[];
  /** The stored `skills` array; undefined while it has never been written */
  stored: SkillItemData[] | undefined;
  data: Record<string, unknown>;
  system: CocSkillSystem;
}

/**
 * The skill list a character shows: the live defaults while `skills` has never
 * been stored, otherwise the stored array with era rules re-applied. The
 * coc-skill-list renderer and the stat-list selector both call this, so a
 * first write persists exactly the same array from either.
 */
export function resolveCocSkillItems({
  defaultSkills,
  stored,
  data,
  system,
}: ResolveCocSkillItemsInput): SkillItemData[] {
  const skillsMaster = system.getSkillsMaster();
  const era = (data.era as string) || "1920s";
  const skillMasterEraId = system.getEraMappingId(era) || era;
  const formulaContext = buildFormulaContext(data);
  const dreamlandsEnabled =
    (data.ruleVariants as { dreamlands?: boolean } | undefined)?.dreamlands ??
    false;

  if (!stored) {
    return buildDefaultCocSkills({
      defaultSkills,
      skillsMaster,
      skillMasterEraId,
      formulaContext,
      dreamlandsEnabled,
      getCategoryMapping: (category) => system.getCategoryMapping(category) || "other",
    });
  }

  return applyEraToStoredSkills(stored, {
    skillsMaster,
    skillMasterEraId,
    formulaContext,
    dreamlandsEnabled,
  });
}
