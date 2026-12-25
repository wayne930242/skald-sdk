"use client";

import { createContext, useContext } from "react";
import type { Schema } from "@skald/types/schema";
import type { Coc7eFamilySlug, LoadedSystem } from "@skald/types/system";
import type { CocPlayModel } from "../../domain/play/play-model";

type Data = Record<string, unknown>;

/** What every part of the CoC play view reads: the character, its play model and the write path. */
export interface CocPlayContextValue {
  system: LoadedSystem;
  slug: Coc7eFamilySlug;
  schema: Schema;
  /** Stored data. */
  data: Data;
  /** Stored data with the formula values (MOV, damage bonus, build) on top. */
  values: Data;
  model: CocPlayModel;
  /** Writes are off on a read-only host (a shared sheet, a team mate's card). */
  editable: boolean;
  /** The viewer owns the card (only the owner ends setup). */
  ownsCharacter: boolean;
  /** One path (`hp.current`, `ui.pinned.skills`): the runtime's `setField`. */
  setField: (path: string, value: unknown) => void;
  /** A whole-data update, read at write time. */
  update: (updater: (previous: Data) => Data) => void;
}

export const CocPlayContext = createContext<CocPlayContextValue | null>(null);

export function useCocPlay(): CocPlayContextValue {
  const value = useContext(CocPlayContext);
  if (!value) throw new Error("useCocPlay must be used inside the CoC play view");
  return value;
}
