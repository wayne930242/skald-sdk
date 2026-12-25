import { describe, expect, it } from "vitest";
import { loadFatePresetCatalog } from "../../domain/presets";
import type { FateCharacterData } from "../../domain/character";
import { projectFateSheet } from "../presets/sheet-state";
import { fateInjuryPlaces, setFateInjury } from "./harm-actions";

const catalog = await loadFatePresetCatalog();
const hurt = {
  mildConsequence: "Twisted wrist",
  fateV2: { harm: { consequences: { mild: { injuryId: "wrist", injuryText: "Twisted wrist", recovery: { boundary: "scene", treatedAtSequence: 2 } } } } },
} as unknown as FateCharacterData;
const places = (data: FateCharacterData) => fateInjuryPlaces(projectFateSheet(data, catalog), catalog);
const place = (data: FateCharacterData, key: string) => places(data).find((entry) => entry.key === key);
/** Sets a place as `seen` shows it. */
const set = (data: FateCharacterData, key: string, text: string | null, id: string, seen = data, editable = true) => setFateInjury(data, catalog, place(seen, key)!, text, id, editable);

describe("a consequence set by hand", () => {
  it("lists the preset's places, taken or open", () => {
    expect(places(hurt).map(({ key, taken }) => [key, taken])).toEqual([["mild", true], ["moderate", false], ["severe", false]]);
    expect(place(hurt, "mild")).toMatchObject({ text: "Twisted wrist", injuryId: "wrist" });
  });

  it("corrects a taken place's words and keeps its ID and recovery", () => {
    const next = set(hurt, "mild", "Sprained wrist", "new-id")!;
    expect(place(next, "mild")).toMatchObject({ text: "Sprained wrist", injuryId: "wrist" });
    expect(projectFateSheet(next, catalog).injuries.consequences.mild.metadata).toEqual({
      injuryId: "wrist", injuryText: "Sprained wrist", recovery: { boundary: "scene", treatedAtSequence: 2 },
    });
  });

  it("starts a new injury, without the old recovery, once the place was cleared", () => {
    const next = set(set(hurt, "mild", null, "x")!, "mild", "Burnt hand", "new-id")!;
    expect(projectFateSheet(next, catalog).injuries.consequences.mild).toEqual({ text: "Burnt hand", metadata: { injuryId: "new-id", injuryText: "Burnt hand" } });
  });

  it("takes an open place under the given ID, and clears one whatever its recovery", () => {
    expect(place(set(hurt, "moderate", " Cracked rib ", "rib")!, "moderate")).toMatchObject({ text: "Cracked rib", injuryId: "rib", taken: true });
    expect(place(set(hurt, "mild", null, "x")!, "mild")).toMatchObject({ taken: false, text: "" });
  });

  it("changes nothing for no words, the same words or a reader", () => {
    for (const [key, text, editable] of [["moderate", " ", true], ["mild", "Twisted wrist", true], ["mild", "x", false]] as const) {
      expect(set(hurt, key, text, "id", hurt, editable)).toBe(hurt);
    }
  });

  it("refuses a place that holds something else by now, and lets the same change run twice", () => {
    const ribs = set(hurt, "moderate", "Broken ribs", "ribs")!;
    expect(set(ribs, "moderate", "Cracked rib", "new-id", hurt)).toBeNull();
    expect(set(ribs, "moderate", "Broken ribs", "ribs", hurt)).toBe(ribs);
    const cut = set(set(hurt, "mild", null, "x")!, "mild", "Cut hand", "cut")!;
    expect(set(cut, "mild", null, "x", hurt)).toBeNull();
    expect(set(cut, "mild", "Sprained wrist", "x", hurt)).toBeNull();
    // Cleared by someone else already: there is nothing left to clear, nor to correct.
    const cleared = set(hurt, "mild", null, "x")!;
    expect(set(cleared, "mild", null, "x", hurt)).toBe(cleared);
    expect(set(cleared, "mild", "Sprained wrist", "x", hurt)).toBeNull();
  });
});
