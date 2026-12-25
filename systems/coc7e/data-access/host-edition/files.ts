import type { Coc7eFamilySlug } from "@skald/types/system";
import type { Coc7eFamilyLocalFiles, OrganizationFiles } from "../builtin-local-data";

/** Files of a second system in the family; this package has one system. */
export const HOST_EDITION_FILES: Partial<Record<Coc7eFamilySlug, () => Promise<Coc7eFamilyLocalFiles>>> = {};

/** An organization sheet beside the character sheet; this package has none. */
export async function importOrganizationFiles(): Promise<OrganizationFiles | null> {
  return null;
}

/** More game data for the system; this package has none. */
export async function importHostGameData(): Promise<Record<string, unknown>> {
  return {};
}
