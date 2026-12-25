import type { CharacterInitiativeReader, TurnOrderProfile } from "../domain/turn-order";
import { defineHostPort } from "./host-ports";

/**
 * The loader of a System's turn-order profile (ADR 0030), lent by the play route's composition (the
 * profile registry is composition-only). Null for a System without one: its tables order turns freely
 * or by popcorn. A host without the port offers the same two methods.
 */
export const turnOrderProfileLoader = defineHostPort<(systemSlug: string) => Promise<TurnOrderProfile | null>>("turnOrderProfile");

/**
 * `characterInitiative` (spec §9 S4): the loader of a System's initiative reader, which tells the
 * initiative card what a character rolls (D&D 2024 1d20 + 先攻, Eclipse Phase 1d6 + Initiative) or
 * which value is its score (CoC's DEX). Lent by the play route's composition. Null for a System
 * without one; a host without the port has players type their score.
 */
export const characterInitiativeLoader = defineHostPort<(systemSlug: string) => Promise<CharacterInitiativeReader | null>>(
  "characterInitiative",
);
