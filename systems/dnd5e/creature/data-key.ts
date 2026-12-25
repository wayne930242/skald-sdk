/** Where a table character keeps its D&D creature card (`data.dndCreature`), beside the player sheet's fields. */
export const DND_CREATURE_DATA_KEY = "dndCreature";

/** Whether a sheet is a creature card; light, so the play view can choose without loading the card. */
export function hasDndCreature(data: Record<string, unknown>): boolean {
  return data[DND_CREATURE_DATA_KEY] !== undefined && data[DND_CREATURE_DATA_KEY] !== null;
}
