import { describe, expect, it } from "vitest";
import { useRollPanelStore } from "@skald/sheet-sdk/modules/rolls/ui/stores/roll-panel-store";
import { carriedSanChecks, SAN_SEED_KEYS } from "../san-seed";

// The desk shows follow-ups for its latest result only, so a seeded SAN check whose card a
// newer roll took before the follow-up showed rides on that newer card.
describe("carriedSanChecks", () => {
  const results = [
    { id: "spot", rollKey: "spot_hidden" },
    { id: "san2", rollKey: "san", characterId: "c2" },
    { id: "san1", rollKey: "san", characterId: "c1" },
    { id: "old", rollKey: "san", characterId: "c1" },
  ];

  it("carries an older check whose loss still waits, or one this card already picked up", () => {
    const followUps = {
      san1: { [SAN_SEED_KEYS.auto]: true },
      old: { [SAN_SEED_KEYS.auto]: false, [SAN_SEED_KEYS.carriedTo]: "spot" },
    };
    expect(carriedSanChecks({ results, followUps }, "spot", "c1")).toEqual(["san1", "old"]);
  });

  it("leaves another card's checks, an applied check, and newer checks alone", () => {
    const followUps = {
      san2: { [SAN_SEED_KEYS.auto]: true },
      san1: { [SAN_SEED_KEYS.auto]: false, loss: {} },
      old: { [SAN_SEED_KEYS.auto]: false, [SAN_SEED_KEYS.carriedTo]: "another" },
    };
    expect(carriedSanChecks({ results, followUps }, "spot", "c1")).toEqual([]);
    // the check itself, and anything newer than it, is never carried by it
    expect(carriedSanChecks({ results, followUps: { spot: { [SAN_SEED_KEYS.auto]: true } } }, "san1", "c1")).toEqual([]);
    expect(carriedSanChecks({ results, followUps }, "missing", "c1")).toEqual([]);
  });

  it("carries a check only once its chat row is stored, so its loss never gets there first", () => {
    const desk = useRollPanelStore.getState();
    desk.reset();
    const entry = { timestamp: 0, label: "", total: 83, rolls: [83], visibility: "gm" as const, characterId: "c1" };
    desk.recordResult({ ...entry, id: "san1", rollKey: "san", sentToChat: false, sending: true }, { [SAN_SEED_KEYS.auto]: true });
    desk.recordResult({ ...entry, id: "spot", rollKey: "spot_hidden", sentToChat: true });
    expect(carriedSanChecks(useRollPanelStore.getState(), "spot", "c1")).toEqual([]);
    desk.settleEntry("san1", { sentToChat: true });
    expect(carriedSanChecks(useRollPanelStore.getState(), "spot", "c1")).toEqual(["san1"]);
    desk.reset();
  });
});
