import type { WeaponOption } from "../types";
import { assertNonnegativeInteger, parseBoundedDice, totalDice, type RollDie } from "@skald/dice";
import { IMPALING_WEAPON_IDS } from "./impaling-weapons";

export { IMPALING_WEAPON_IDS };

export interface WeaponExtremeInput {
  id: string;
  catalogId?: string;
  impale?: boolean;
  damage: string;
}

export function weaponImpales(weapon: Omit<WeaponExtremeInput, "damage">): boolean {
  return weapon.impale ?? IMPALING_WEAPON_IDS.has(weapon.catalogId ?? weapon.id);
}

function compactDamage(damage: string): string {
  return damage.toUpperCase().replace(/\s+/g, "")
    .replace(/(?:\(?1\/2\)?|HALF|½)@?DB/g, "½DB")
    .replace(/@DB/g, "DB");
}

export function weaponDamageLabel(damage: string): string {
  return compactDamage(damage);
}

export interface WeaponExtremeDamage {
  impales: boolean;
  fixed: number;
  extra: number;
  total: number;
}

/** The damage bands of a weapon (range bands of a shotgun), without a trailing area radius. */
export function weaponDamageBands(damage: string): string[] {
  const segments = compactDamage(damage).split("/");
  if (/^\d+(?:\.\d+)?(?:YDS?|YARDS?|M|METERS?|METRES?|FT|FEET)$/.test(segments.at(-1) ?? "")) {
    segments.pop();
  }
  return segments;
}

export interface WeaponExtremeParts {
  impales: boolean;
  /** Max base damage plus max DB (or half DB). */
  fixed: number;
  /** The base damage an impale rolls again, as written (`1D8`). */
  base: string;
}

/** The parts of an extreme success's damage, before the impale's extra roll; null when unreadable. */
export function weaponExtremeParts(
  weapon: Omit<WeaponExtremeInput, "damage"> & { damage: string },
  damageBonus: string | number | undefined,
  band?: number,
): WeaponExtremeParts | null {
  const segments = weaponDamageBands(weapon.damage);
  const selected = segments[band ?? (segments.length === 1 ? 0 : -1)];
  if (!selected) return null;
  // Catalog weapons can carry a separate effect alongside numeric damage.
  const damage = selected.replace(/\+(?:STUN|BURN)$/, "");
  const [baseText, dbText] = /^(.*?)(\+½?DB)?$/.exec(damage)?.slice(1) ?? [];
  const base = parseBoundedDice(baseText ?? "");
  if (!base) return null;
  const db = dbText && parseBoundedDice(String(damageBonus ?? 0));
  if (dbText && !db) return null;
  const bonus = db ? (dbText.includes("½") ? Math.floor(db.max / 2) : db.max) : 0;
  return { impales: weaponImpales(weapon), fixed: base.max + bonus, base: baseText ?? "" };
}

/** Choose a zero-based band for segmented damage. Resolve character terms other than DB before calling. */
export function planWeaponExtreme(
  weapon: WeaponExtremeInput,
  damageBonus: string | number | undefined,
  rollDie: RollDie,
  band?: number,
): WeaponExtremeDamage | null {
  const parts = weaponExtremeParts(weapon, damageBonus, band);
  if (!parts) return null;
  const { impales, fixed } = parts;
  const base = parseBoundedDice(parts.base);
  const extra = impales && base ? totalDice(base, rollDie) : 0;
  return { impales, fixed, extra, total: Math.max(0, fixed + extra) };
}

export interface AmmoSpend {
  spent: number;
  /** Stored on the weapon row as a numeric string. */
  remaining: string;
}

/** Pass the shot count chosen by the caller (including bursts); `Auto` does not encode a count. */
export function planAmmoSpend(ammo: string, shots = 1): AmmoSpend | null {
  assertNonnegativeInteger(shots, "shot count");
  if (!/^\d+$/.test(ammo.trim())) return null;
  const loaded = Number(ammo);
  if (!Number.isSafeInteger(loaded)) return null;
  const spent = Math.min(loaded, shots);
  return { spent, remaining: String(loaded - spent) };
}

/** The fields of a weapon row that identify its catalog weapon. */
export interface WeaponCatalogMatch {
  id: string;
  catalogId?: string;
  skill: string;
  damage: string;
  range?: string;
  attacks?: string;
  malfunction?: string;
}

/** Existing rows created by the legacy picker carry generated ids, not their catalog id. */
export function resolveWeaponCatalogId(weapon: WeaponCatalogMatch, options: readonly WeaponOption[]): string | undefined {
  if (weapon.catalogId) return weapon.catalogId;
  if (options.some((option) => option.id === weapon.id)) return weapon.id;
  if (!/^weapon_\d+$/.test(weapon.id)) return undefined;
  const matches = options.filter((option) => option.skill === weapon.skill &&
    weaponDamageLabel([option.damage, option.damageEffect].filter(Boolean).join("+")) === weaponDamageLabel(weapon.damage) &&
    `${option.range}${option.rangeUnit ?? ""}` === weapon.range && option.attacks === weapon.attacks &&
    // a row saved before the catalog's malfunction fix carries the old text
    [option.malfunction ?? "", option.legacyMalfunction].includes(weapon.malfunction ?? ""));
  return matches.length === 1 ? matches[0].id : undefined;
}

/**
 * The malfunction a row reads as. A row saved with another column's text (see
 * `legacyMalfunction`) reads as the catalog's own number; any other value is the user's own.
 * Read-time only: the stored row is never rewritten.
 */
export function readWeaponMalfunction(
  weapon: Pick<WeaponCatalogMatch, "malfunction">,
  catalogId: string | undefined,
  options: readonly WeaponOption[],
): string | undefined {
  const option = catalogId ? options.find(({ id }) => id === catalogId) : undefined;
  if (option?.legacyMalfunction === undefined || weapon.malfunction !== option.legacyMalfunction) return weapon.malfunction;
  return option.malfunction ?? weapon.malfunction;
}
