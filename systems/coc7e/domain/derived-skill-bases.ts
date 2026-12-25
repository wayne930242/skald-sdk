import type { LoadedSystem } from "@skald/types/system";

type Data = Record<string, unknown>;

/** A host may set skill bases by a rule of its own. This package has none: a base comes from the skills master. */
export const usesDerivedSkillBases = (_data: Data): boolean => false;

export const supportsDerivedSkillBases = (_system: LoadedSystem): boolean => false;

export const recomputeDerivedSkillBases = (data: Data, _system: LoadedSystem): Data => data;
