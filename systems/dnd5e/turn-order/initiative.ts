import type { CharacterInitiative, CharacterInitiativeReader } from "@skald/sheet-sdk/modules/systems";
import { DND_CREATURE_DATA_KEY, hasDndCreature } from "../creature/data-key";

const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;

const d20 = (bonus: number): CharacterInitiative => ({ kind: "roll", dice: { count: 1, sides: 20 }, bonus });

/** A creature card keeps only a reference: its initiative is the SRD stat block's, as the card shows and rolls it. */
async function creatureInitiative(data: Readonly<Record<string, unknown>>): Promise<CharacterInitiative | null> {
  const [{ initiativeOf, parseDndCreature }, { createBuiltinSource }] = await Promise.all([
    import("../creature/domain/creature"), import("../reference/sources"),
  ]);
  const card = parseDndCreature(data[DND_CREATURE_DATA_KEY]);
  const entry = card && await createBuiltinSource(new Map()).resolve(card.source.ref, "en");
  return entry ? d20(initiativeOf(entry.meta)) : null;
}

/**
 * D&D 2024 rolls initiative as a Dexterity check (SRD 5.2.1 〈Combat〉 Roll Initiative): 1d20 plus the
 * sheet's computed 先攻 (`initiative`: Dexterity modifier, proficiency if any, misc), less the D20
 * Test penalty of Exhaustion (`d20Penalty`), as the sheet's own roll `{{#d20[@initiative-@d20Penalty]}}`.
 * A creature card tracks no Exhaustion, and the blank player sheet under it computes a 先攻 of its own.
 */
export const dndCharacterInitiative: CharacterInitiativeReader = ({ system, data, derived }) => {
  if (system !== "dnd5e-2024") return null;
  if (hasDndCreature(data)) return creatureInitiative(data);
  const initiative = whole(derived.initiative);
  if (initiative === null) return null;
  return d20(initiative - (whole(derived.d20Penalty) ?? 0));
};
