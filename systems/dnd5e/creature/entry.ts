import { hasDndCreature } from "./data-key";
import { parseDndBestiary } from "./catalog";
import { DND_SRD_CATALOG_ID, dndCreatureData } from "./domain/creature";

/**
 * The D&D 2024 creature card as the app's creature registry loads it
 * (`plugins/registry.table-creatures.ts`): catalog creatures only (no blank card), seeded by
 * reference to the SRD stat block. Light: no UI, no catalog data.
 */
export const dndCreatureCard = {
  matches: hasDndCreature,
  dataFor: (catalogId: string, entryId: string) => {
    if (catalogId !== DND_SRD_CATALOG_ID) throw new Error("unknown-catalog");
    return dndCreatureData(entryId);
  },
  parseCatalog: parseDndBestiary,
};
