import { describe, expect, it } from "vitest";
import { dndCreatureData } from "../creature/domain/creature";
import { dndCharacterInitiative } from "./initiative";

/** The `characterInitiative` reader (spec §9 S4): the plugin says where its initiative is; the core never guesses. */
describe("a character's initiative as its System reads the sheet", () => {
  it("D&D 2024 rolls 1d20 + the computed 先攻, less the Exhaustion penalty, as the sheet's own roll", () => {
    expect(dndCharacterInitiative({ system: "dnd5e-2024", data: {}, derived: { initiative: 3, d20Penalty: 0 } }))
      .toEqual({ kind: "roll", dice: { count: 1, sides: 20 }, bonus: 3 });
    expect(dndCharacterInitiative({ system: "dnd5e-2024", data: {}, derived: { initiative: 3, d20Penalty: 4 } }))
      .toEqual({ kind: "roll", dice: { count: 1, sides: 20 }, bonus: -1 });
    expect(dndCharacterInitiative({ system: "dnd5e-2024", data: {}, derived: {} })).toBeNull();
    expect(dndCharacterInitiative({ system: "coc7e", data: {}, derived: { initiative: 3 } })).toBeNull();
  });

  it("D&D 2024 rolls a creature card with its stat block's initiative, not the blank player sheet's", async () => {
    const creature = (id: string) => dndCharacterInitiative({ system: "dnd5e-2024", data: dndCreatureData(id), derived: { initiative: 0, d20Penalty: 0 } });
    expect(await creature("goblin-warrior")).toEqual({ kind: "roll", dice: { count: 1, sides: 20 }, bonus: 2 });
    // Its initiative (+3) is above its Dexterity modifier (+1).
    expect(await creature("hobgoblin-warrior")).toMatchObject({ bonus: 3 });
    expect(await creature("no-such-creature")).toBeNull();
    expect(await dndCharacterInitiative({ system: "dnd5e-2024", data: { dndCreature: { version: 9 } }, derived: { initiative: 0 } })).toBeNull();
  });
});
