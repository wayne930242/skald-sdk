import { describe, expect, it } from "vitest";
import type { FateCharacterData } from "../../domain/character";
import { fateCardAspects } from "./card-aspects";

describe("fateCardAspects", () => {
  it("lists persisted aspects and consequences, never a secret one, a boost or an empty row", () => {
    const data = {
      aspects: { format: 2, aspects: [
        { id: "highConcept", kind: "highConcept", text: "Exiled duelist", freeInvokes: 0, secret: false },
        { id: "free-2", kind: "free", text: "The hidden door", freeInvokes: 0, secret: true },
        { id: "boost-1", kind: "boost", text: "Off balance", freeInvokes: 1, secret: false },
        { id: "free-3", kind: "free", text: "  ", freeInvokes: 0, secret: false },
      ] },
    } as unknown as FateCharacterData;
    expect(fateCardAspects("c-2", "Lin", data)).toEqual([
      { characterId: "c-2", characterName: "Lin", aspectId: "highConcept", kind: "highConcept", text: "Exiled duelist" },
    ]);
  });

  it("names a condition nobody described, and keeps the words of one someone did", () => {
    const data = { fateV2: { harm: { conditions: {
      "hurt:1": { text: "hurt:1", metadata: { injuryId: "i-1", injuryText: "hurt:1" } },
      "scared:1": { text: "Jumps at shadows", metadata: { injuryId: "i-2", injuryText: "Jumps at shadows" } },
    } } } } as unknown as FateCharacterData;
    const texts = (name?: (key: string) => string | undefined) => fateCardAspects("c", "Lin", data, name).map(({ text }) => text);
    expect(texts((key) => key === "hurt:1" ? "Hurt" : "?")).toEqual(["Hurt", "Jumps at shadows"]);
    expect(texts()).toEqual(["hurt:1", "Jumps at shadows"]);
  });
});
