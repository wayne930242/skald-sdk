import { useSyncExternalStore } from "react";

/**
 * The SAN loss a follow-up just applied, so the vitals bar can mark the SAN tile with it
 * ("SAN 心智（−5）"). It holds while SAN still reads `after`; undo or the follow-up
 * leaving clears it. Only the sheet of the investigator who lost it shows it.
 */
export interface SanFlash {
  owner: object;
  /** The card the loss was written to (the follow-up's `character.id`); null when it has none. */
  characterId: string | null;
  amount: number;
  after: number;
}

let current: SanFlash | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function showSanFlash(flash: SanFlash) {
  current = flash;
  emit();
}

/** Clears the mark when `owner` set it (a newer check's mark stays). */
export function clearSanFlash(owner: object) {
  if (current?.owner !== owner) return;
  current = null;
  emit();
}

/**
 * Clears the mark on this card (a reset starts the counter again, so the loss mark goes
 * too) and returns what it cleared, for the reset's undo to put back.
 */
export function takeSanFlash(characterId: string | null | undefined): SanFlash | null {
  const flash = current;
  if (!flash || flash.characterId !== (characterId ?? null)) return null;
  current = null;
  emit();
  return flash;
}

/** Puts back a mark `takeSanFlash` cleared, unless a newer check has marked since. */
export function restoreSanFlash(flash: SanFlash) {
  if (current) return;
  current = flash;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The applied loss on this card while its SAN still reads the result, else null. */
export function useSanFlash(characterId: string | null | undefined, san: number): SanFlash | null {
  const flash = useSyncExternalStore(subscribe, () => current, () => null);
  return flash && flash.characterId === (characterId ?? null) && flash.after === san ? flash : null;
}
