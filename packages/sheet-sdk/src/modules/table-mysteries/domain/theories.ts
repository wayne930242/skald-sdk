import type { MysteryMoveRules, MysteryRules } from "@skald/sheet-sdk/modules/systems/domain/mystery-rules";
import type { PendingMysteryTheory } from "@skald/sheet-sdk/modules/systems/domain/table-mysteries-port";
import type { Clue, GmMystery, Mystery, Theory } from "./model";
import type { MysteryView } from "./view";

/**
 * What a theory is about (ADR 0026 §多問題案件): the whole mystery (Theorize; success closes it)
 * or one of its Questions (Answer a Question; success settles only that Question).
 */
export interface TheoryTarget {
  readonly questionId: string | null;
  /** The Question's text; null for the whole mystery. */
  readonly title: string | null;
  readonly complexity: number;
  readonly move: MysteryMoveRules;
}

/** The System's move for a theory on `questionId` (a Question) or on the whole mystery (null). */
export function theoryMove(rules: MysteryRules | null, questionId: string | null): MysteryMoveRules | null {
  return (questionId === null ? rules?.theorize : rules?.answerQuestion) ?? null;
}

/**
 * What the table may theorize about now: each open Question when the System answers Questions, and
 * the whole mystery when the System theorizes, the mystery is open and it has a complexity.
 */
export function theoryTargets(mystery: Pick<Mystery, "status" | "complexity" | "questions">,
  rules: MysteryRules | null): TheoryTarget[] {
  const questions = rules?.answerQuestion
    ? mystery.questions.filter((q) => q.status === "open").map((q) => ({
      questionId: q.id, title: q.title, complexity: q.complexity, move: rules.answerQuestion!,
    }))
    : [];
  const whole = rules?.theorize && mystery.status === "open" && mystery.complexity !== null
    ? [{ questionId: null, title: null, complexity: mystery.complexity, move: rules.theorize }]
    : [];
  return [...questions, ...whole];
}

/** The revealed clues a theory under `move` may cite: those of a counting group (a System may leave some groups out). */
export function countingClues(clues: readonly Clue[], move: Pick<MysteryMoveRules, "countingGroups">): Clue[] {
  return clues.filter((clue) => clue.revealedAt !== null && move.countingGroups.includes(clue.group));
}

/** Whether the table has found enough clues to theorize about `target` (the rules' threshold). */
export function hasEnoughClues(found: number, target: Pick<TheoryTarget, "complexity" | "move">): boolean {
  return found >= target.move.minimumClues(target.complexity);
}

/** The pending theory of a mystery; the server keeps at most one. */
export function pendingTheory(mystery: Pick<Mystery, "theories">): Theory | null {
  return mystery.theories.find((theory) => theory.status === "pending") ?? null;
}

/**
 * Whether the viewer may propose a theory on `mystery` (Q6): a player or a GM runner (never a
 * spectator), the System has a move for some target, no theory is pending, and enough counting
 * clues are revealed for at least one target.
 */
export function canPropose(mystery: Mystery | GmMystery, rules: MysteryRules | null, role: MysteryView["role"]): boolean {
  if (role === "spectator" || pendingTheory(mystery)) return false;
  return theoryTargets(mystery, rules).some((target) =>
    hasEnoughClues(countingClues(mystery.clues, target.move).length, target));
}

/** Which recorded or pending theories cite each clue, by theory number (withdrawn ones do not count). */
export function citedBy(mystery: Pick<Mystery, "theories">): ReadonlyMap<string, readonly number[]> {
  const cited = new Map<string, number[]>();
  for (const theory of [...mystery.theories].sort((a, b) => a.number - b.number)) {
    if (theory.status === "withdrawn") continue;
    for (const { clueId } of theory.citations) cited.set(clueId, [...(cited.get(clueId) ?? []), theory.number]);
  }
  return cited;
}

/** Whether `tier` is a solved outcome under `move`: the outcome of some total that lands on it. */
export function tierSolved(move: Pick<MysteryMoveRules, "outcome">, tier: string): boolean | null {
  for (let total = -40; total <= 40; total += 1) {
    const outcome = move.outcome(total);
    if (outcome.tier === tier) return outcome.solved;
  }
  return null;
}

/** A pending theory as a sheet sees it through `TableMysteriesPort`, with the revision to record it at. */
export type PendingTheoryAt = PendingMysteryTheory & { readonly revision: number };

/** The view's pending theories, one per mystery at most, in the tab's mystery order. */
export function pendingTheories(view: MysteryView): PendingTheoryAt[] {
  return view.mysteries.flatMap((mystery) => {
    const theory = pendingTheory(mystery);
    if (!theory) return [];
    const question = theory.questionId === null ? null : mystery.questions.find((q) => q.id === theory.questionId);
    return [{
      theoryId: theory.id,
      mysteryId: mystery.id,
      title: mystery.title,
      question: question ? { id: question.id, title: question.title } : null,
      clueCount: theory.clueCount,
      complexity: theory.complexity,
      revision: theory.revision,
    }];
  });
}
