import { readWholeCount } from "@skald/sheet-sdk/modules/character/ui/play/weapons/ammo";

export { readAmmo, reload, setRounds, spendRound, type AmmoState } from "@skald/sheet-sdk/modules/character/ui/play/weapons/ammo";

/**
 * The malfunction number of a row: a whole number from 1 to 100. Anything else (`-`, `N/A`, a
 * price pair carried over from an old catalog) is no malfunction number.
 */
export function malfunctionNumber(value: unknown): number | undefined {
  const parsed = readWholeCount(value);
  return parsed !== undefined && parsed >= 1 && parsed <= 100 ? parsed : undefined;
}

/** An attack roll at or above the malfunction number malfunctions. */
export function isMalfunction(rolled: number, malfunction: unknown): boolean {
  const threshold = malfunctionNumber(malfunction);
  return threshold !== undefined && rolled >= threshold;
}
