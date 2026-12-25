"use client";

import { useSheetInteractionMode } from "@skald/sheet-sdk/modules/character/ui/renderer/sheet-mode";
import { useCocPlay } from "./play-context";

export type CocInteractionMode = "play" | "edit";

export interface CocInteraction {
  /** What a tap does: `play` rolls or records, `edit` opens the value's editor (never a roll). */
  mode: CocInteractionMode;
  /** The viewer may write (a GM viewing a player's card plays read-only). */
  writable: boolean;
}

/**
 * In edit mode every tap edits, for the CoC play view: the shared `useSheetInteractionMode`
 * with the play view's write access. Every tap target in the view reads its mode from here.
 */
export function useCocInteraction(): CocInteraction {
  return { mode: useSheetInteractionMode(), writable: useCocPlay().editable };
}
