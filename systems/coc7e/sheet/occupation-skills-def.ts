import type { ParsedOccupation } from "@skald/system-coc7e/public/types";
import type { OccupationSkillsDef } from "./types";
import { isOccupationOfEra } from "../domain/constants";

const CUSTOM_OCCUPATION_SKILLS_DEF: OccupationSkillsDef = {
  fixed: [],
  choices: [],
  personal: 0,
};

/** The occupation's skill list; `era` picks that era's entry where a name differs by era. */
export function resolveOccupationSkillsDef(
  occupations: ParsedOccupation[],
  occupationName: string | undefined,
  era?: string,
): OccupationSkillsDef {
  if (!occupationName || occupationName === "__custom__") {
    return CUSTOM_OCCUPATION_SKILLS_DEF;
  }

  const parsed =
    (era ? occupations.find((occ) => occ.name === occupationName && isOccupationOfEra(occ.id, era)) : undefined) ??
    occupations.find((occ) => occ.name === occupationName);
  return (parsed?.skills as OccupationSkillsDef) || CUSTOM_OCCUPATION_SKILLS_DEF;
}
