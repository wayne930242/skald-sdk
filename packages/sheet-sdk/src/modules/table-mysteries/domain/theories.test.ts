import { describe, expect, it } from "vitest";
import type { MysteryMoveRules, MysteryRules } from "@skald/sheet-sdk/modules/systems/domain/mystery-rules";
import type { Mystery, Theory } from "./model";
import {
  canPropose,
  citedBy,
  countingClues,
  pendingTheories,
  theoryTargets,
  tierSolved,
} from "./theories";

const at = "2026-01-01T00:00:00Z";
const move: MysteryMoveRules = {
  labelKey: "theorize",
  countingGroups: ["clue"],
  minimumClues: (c) => Math.ceil(c / 2),
  outcome: (total) => ({ solved: total >= 7, tier: total >= 7 ? "hit" : "miss" }),
  tierLabelKeys: { hit: "outcome.weak", miss: "outcome.miss" },
};
const rules: MysteryRules = { theorize: move, answerQuestion: { ...move, labelKey: "answerQuestion" } };

const clue = (id: string, group = "clue") => ({ id, title: id, group, revealedAt: at, position: null });
const theory = (over: Partial<Theory>): Theory => ({
  id: "t1", questionId: null, number: 1, statement: "s", citations: [], proposedBy: "u1", status: "pending",
  complexity: 4, clueCount: 0, rollTotal: null, tier: null, revision: 0, ...over,
});
const mystery = (over: Partial<Mystery> = {}): Mystery => ({
  id: "m1", title: "Case", complexity: 4, status: "open", sourceOrigin: null, questions: [],
  clues: [clue("a"), clue("b"), clue("v", "void")], pins: [], theories: [], ...over,
});

describe("theories", () => {
  it("counts only revealed clues of a counting group", () => {
    expect(countingClues([...mystery().clues, { ...clue("x"), revealedAt: null }], move).map((c) => c.id))
      .toEqual(["a", "b"]);
  });

  it("lets a player or GM runner propose once enough counting clues are revealed and none is pending", () => {
    expect(canPropose(mystery(), rules, "player")).toBe(true);
    expect(canPropose(mystery(), rules, "gm")).toBe(true);
    expect(canPropose(mystery(), rules, "spectator")).toBe(false);
    // complexity 6 needs 3; the void clue does not count
    expect(canPropose(mystery({ complexity: 6 }), rules, "player")).toBe(false);
    expect(canPropose(mystery({ theories: [theory({})] }), rules, "player")).toBe(false);
    expect(canPropose(mystery(), null, "player")).toBe(false);
    expect(canPropose(mystery({ status: "solved" }), rules, "player")).toBe(false);
  });

  it("targets open Questions and, while open, the whole mystery", () => {
    const questions = [
      { id: "q1", title: "Where?", complexity: 4, status: "open" as const },
      { id: "q2", title: "Who?", complexity: 4, status: "solved" as const },
    ];
    expect(theoryTargets(mystery({ questions }), rules).map((t) => [t.questionId, t.move.labelKey]))
      .toEqual([["q1", "answerQuestion"], [null, "theorize"]]);
    expect(theoryTargets(mystery({ questions, complexity: null }), rules).map((t) => t.questionId)).toEqual(["q1"]);
    expect(theoryTargets(mystery({ questions }), { theorize: move }).map((t) => t.questionId)).toEqual([null]);
  });

  it("maps cited clues to theory numbers, skipping withdrawn theories", () => {
    const m = mystery({
      theories: [
        theory({ id: "t2", number: 2, status: "unsolved", citations: [{ clueId: "a", role: "included" }] }),
        theory({ id: "t1", number: 1, status: "solved", citations: [{ clueId: "a", role: "explained" }] }),
        theory({ id: "t3", number: 3, status: "withdrawn", citations: [{ clueId: "b", role: "included" }] }),
      ],
    });
    expect(Object.fromEntries(citedBy(m))).toEqual({ a: [1, 2] });
  });

  it("derives whether a tier is solved from the move's outcomes", () => {
    expect(tierSolved(move, "hit")).toBe(true);
    expect(tierSolved(move, "miss")).toBe(false);
    expect(tierSolved(move, "other")).toBeNull();
  });

  it("lists pending theories for the sheet port", () => {
    const questions = [{ id: "q1", title: "Where?", complexity: 8, status: "open" as const }];
    const view = {
      role: "player" as const,
      mysteries: [
        mystery(),
        mystery({ id: "m2", title: "Two", questions, theories: [theory({ questionId: "q1", clueCount: 2, complexity: 8, revision: 3 })] }),
      ],
    };
    expect(pendingTheories(view)).toEqual([{
      theoryId: "t1", mysteryId: "m2", title: "Two", question: { id: "q1", title: "Where?" }, clueCount: 2,
      complexity: 8, revision: 3,
    }]);
  });
});
