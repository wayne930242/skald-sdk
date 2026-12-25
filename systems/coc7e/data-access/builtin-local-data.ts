import type { Schema, Template } from "@skald/types/schema";
import {
  type Coc7eFamilySlug,
  type DSLConfig,
  type SystemGameData,
  type SystemMappings,
} from "@skald/types/system";

import type { BuiltinLocalSystemData } from "@skald/sheet-sdk/modules/systems";
import { importHostGameData, importOrganizationFiles, HOST_EDITION_FILES } from "./host-edition/files";

/** The files of one CoC 7e family System, as its own static imports. */
export interface Coc7eFamilyLocalFiles {
  schema: Schema;
  template: Template;
  defaultData: Record<string, unknown>;
  mappings: SystemMappings;
  dsl: [unknown, unknown, unknown, unknown];
  gameData: Record<string, unknown>;
  wizard?: unknown;
  fieldMigration?: unknown;
  /** The built-in template's option slots. */
  options: unknown;
}

/** What the organization worksheet adds to a family System. */
export interface OrganizationFiles {
  organization: NonNullable<BuiltinLocalSystemData["organization"]>;
  gameData: Record<string, unknown>;
}

async function importCoc7eFiles(): Promise<Coc7eFamilyLocalFiles> {
  const [
    schema,
    template,
    defaultData,
    mappings,
    dslLookupTables,
    dslRollRules,
    dslAliases,
    rollMacros,
    skills,
    skillsByEra,
    occupations,
    specializations,
    talents,
    archetypes,
    experiencePackages,
    weapons,
    creditRating,
    ageBrackets,
    lifeEvents,
    options,
    hostGameData,
  ] = await Promise.all([
    import("@skald/system-coc7e/data/coc7e/schema.json").then((m) => m.default as unknown as Schema),
    import("@skald/system-coc7e/data/coc7e/template.json").then((m) => m.default as unknown as Template),
    import("@skald/system-coc7e/data/coc7e/default-data.json").then(
      (m) => m.default as Record<string, unknown>,
    ),
    import("@skald/system-coc7e/data/coc7e/mappings.json").then((m) => m.default as SystemMappings),
    import("@skald/system-coc7e/data/coc7e/dsl-lookup-tables.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/dsl-roll-rules.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/dsl-aliases.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/roll-macros.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/skills-master.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/skills-by-era.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/occupations.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/specializations.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/talents.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/archetypes.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/experience-packages.json").then(
      (m) => m.default as unknown,
    ),
    import("@skald/system-coc7e/data/coc7e/weapons.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/credit-rating.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/age-brackets.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/life-events.json").then((m) => m.default as unknown),
    import("@skald/system-coc7e/data/coc7e/options.json").then((m) => m.default as unknown),
    importHostGameData(),
  ]);

  return {
    schema,
    template,
    defaultData,
    mappings,
    options,
    dsl: [dslLookupTables, dslRollRules, dslAliases, rollMacros],
    gameData: {
      skills,
      skillsByEra,
      occupations,
      specializations,
      talents,
      archetypes,
      experiencePackages,
      weapons,
      creditRating,
      ageBrackets,
      lifeEvents,
      ...hostGameData,
    },
  };
}

const COC7E_FAMILY_FILES: Partial<Record<Coc7eFamilySlug, () => Promise<Coc7eFamilyLocalFiles>>> = {
  coc7e: importCoc7eFiles,
  ...HOST_EDITION_FILES,
};

/** One shape for every CoC 7e family System, with the organization worksheet where the host has one. */
export async function loadCoc7eFamilyData(
  slug: Coc7eFamilySlug,
): Promise<BuiltinLocalSystemData> {
  const [files, organization] = await Promise.all([
    (COC7E_FAMILY_FILES[slug] ?? importCoc7eFiles)(),
    importOrganizationFiles(),
  ]);
  const [lookupTables, rollRules, aliases, rollMacros] = files.dsl;

  return {
    schema: files.schema,
    template: files.template,
    defaultData: files.defaultData,
    mappings: files.mappings,
    gameData: { ...files.gameData, ...organization?.gameData } as SystemGameData,
    ...(organization && { organization: organization.organization }),
    dsl: {
      lookupTables: lookupTables as DSLConfig["lookupTables"],
      rollRules: rollRules as DSLConfig["rollRules"],
      aliases: aliases as DSLConfig["aliases"],
      rollMacros: rollMacros as DSLConfig["rollMacros"],
    },
    ...(files.wizard === undefined ? {} : { wizard: files.wizard }),
    options: files.options,
    ...(files.fieldMigration === undefined
      ? {}
      : { fieldMigration: files.fieldMigration }),
  };
}
