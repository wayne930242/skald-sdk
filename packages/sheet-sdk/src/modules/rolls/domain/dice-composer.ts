// modules/rolls/domain/dice-composer.ts
//
// The chat calculator's state: one formula at a time, rolled only on confirm. A quick formula
// replaces the whole formula, a die button adds one die, typing replaces the text. Confirm
// sends one roll with the audience chosen at that moment and locks until that roll settles,
// so a double tap queues one roll, never two.
import type { DiceVisibility } from "@skald/dice";
import {
  addDie,
  EMPTY_DRAFT,
  formatFormula,
  parseFormula,
  setEdge,
  stepCount,
  stepModifier,
  type DieKind,
  type FormulaDraft,
  type RollEdge,
} from "./dice-formula-draft";

export interface DiceComposerState {
  open: boolean;
  /** What the formula field shows */
  text: string;
  /** The text as dice buttons and steppers see it; null for text they cannot represent */
  draft: FormulaDraft | null;
  /** The roll sent on confirm, until its result arrives */
  inFlight: { notation: string; visibility: DiceVisibility } | null;
}

export type DiceComposerEvent =
  | { type: "open" }
  | { type: "close" }
  | { type: "select"; formula: string }
  | { type: "addDie"; kind: DieKind }
  | { type: "stepCount"; delta: number }
  | { type: "stepModifier"; delta: number }
  | { type: "setEdge"; edge: RollEdge }
  | { type: "type"; text: string };

export const INITIAL_DICE_COMPOSER: DiceComposerState = { open: false, text: "", draft: { ...EMPTY_DRAFT }, inFlight: null };

const FIELD_SEPARATOR = " ";

function fromDraft(state: DiceComposerState, draft: FormulaDraft): DiceComposerState {
  return { ...state, draft, text: formatFormula(draft, FIELD_SEPARATOR) };
}

export function reduceDiceComposer(state: DiceComposerState, event: DiceComposerEvent): DiceComposerState {
  switch (event.type) {
    case "open":
      return { ...state, open: true };
    case "close":
      return { ...state, open: false };
    case "select": {
      const draft = parseFormula(event.formula);
      if (!draft) return { ...state, open: true, text: event.formula, draft: null };
      return { ...fromDraft(state, draft), open: true };
    }
    case "addDie":
      // Text the buttons cannot read starts over with this die, as on an empty field
      return fromDraft(state, addDie(state.draft ?? EMPTY_DRAFT, event.kind));
    case "stepCount":
      return state.draft ? fromDraft(state, stepCount(state.draft, event.delta)) : state;
    case "stepModifier":
      return state.draft ? fromDraft(state, stepModifier(state.draft, event.delta)) : state;
    case "setEdge":
      return state.draft ? fromDraft(state, setEdge(state.draft, event.edge)) : state;
    case "type":
      return { ...state, text: event.text, draft: parseFormula(event.text) };
  }
}

/** The notation confirm would roll, or null when there is nothing rollable. */
export function composerNotation(state: DiceComposerState, isRollable: (notation: string) => boolean): string | null {
  const notation = state.draft ? formatFormula(state.draft) : state.text.trim();
  return notation && isRollable(notation) ? notation : null;
}

export interface DiceComposer {
  getState(): DiceComposerState;
  subscribe(listener: () => void): () => void;
  send(event: DiceComposerEvent): void;
  /**
   * Rolls the current formula to `visibility` through `roll`; the lock holds until the promise
   * `roll` returns settles, whether it posts or fails. Returns false, and rolls nothing, while
   * the previous confirm has not settled or when there is nothing rollable.
   */
  confirm(visibility: DiceVisibility, roll: DiceComposerRoll): boolean;
}

export type DiceComposerRoll = (notation: string, visibility: DiceVisibility) => unknown;

export interface DiceComposerOptions {
  isRollable: (notation: string) => boolean;
}

export function createDiceComposer(options: DiceComposerOptions, initial = INITIAL_DICE_COMPOSER): DiceComposer {
  let state = initial;
  const listeners = new Set<() => void>();
  const set = (next: DiceComposerState) => {
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener();
  };
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    send(event) {
      set(reduceDiceComposer(state, event));
    },
    confirm(visibility, roll) {
      if (state.inFlight) return false;
      const notation = composerNotation(state, options.isRollable);
      if (!notation) return false;
      const inFlight = { notation, visibility };
      set({ ...state, inFlight });
      const settle = () => {
        if (state.inFlight === inFlight) set({ ...state, inFlight: null });
      };
      let pending: unknown;
      try {
        pending = roll(notation, visibility);
      } catch (error) {
        settle();
        throw error;
      }
      Promise.resolve(pending).then(settle, (error: unknown) => {
        settle();
        console.error("[Dice] Chat calculator roll failed:", error);
      });
      return true;
    },
  };
}
