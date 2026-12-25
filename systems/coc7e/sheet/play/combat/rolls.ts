"use client";

// The combat tab's weapon rolls. They are the template weapon list's rolls
// (sheet/weapons/use-weapon-rolls.ts, weapon-damage.ts) restated, not imported: those modules sit
// merged inside the sheet route's first-load chunks, and an import from this lazy tab would split
// them out there and grow every system's first load.

import { useMemo } from "react";
import { rollDiceExpression } from "@skald/dice";
import type { RollExpressionResult } from "@skald/dice/roll-expression";
import { buildRollExpression } from "@skald/sheet-sdk/modules/rolls";
import type { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import type { RollControlPayload } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";

export interface CombatWeapon {
  id: string;
  name: string;
  skill: string;
  damage: string;
  range: string;
}

type Translate = (key: string, values?: Record<string, string | number>) => string;

export type WeaponDamageRoll =
  | { kind: "single"; expression: string }
  | { kind: "bands"; expressions: string[] };

const FLAT_DB = /^[+-]?\d+$/;
const DICE_DB = /^([+-]?)(\d+)D(\d+)$/i;
// `1D10/3yd`: the `3yd` is a blast radius, not damage
const AREA_RADIUS = /^\d+(?:\.\d+)?(?:YDS?|YARDS?|M|METERS?|METRES?|FT|FEET)$/;

/** `DB`, `1/2 DB`, `halfDB` as the template writes them: `@DB`, `(1/2)@DB`. */
function normalizeDamage(input: string): string {
  return input
    .replace(/(?:1\s*\/\s*2|half)\s*@?\s*db\b/gi, "(1/2)@DB")
    .replace(/(?<!@)\bdb\b/gi, "@DB");
}

function damageBonusToken(damageBonus: string | number | undefined): string {
  if (typeof damageBonus === "number") return Number.isFinite(damageBonus) ? String(Math.trunc(damageBonus)) : "0";
  if (typeof damageBonus !== "string") return "0";
  const token = damageBonus.replace(/\s+/g, "").toUpperCase().replace(/^\+/, "");
  return FLAT_DB.test(token) || DICE_DB.test(token) ? token : "0";
}

function halfDamageBonus(token: string): string {
  if (FLAT_DB.test(token)) return String(Math.floor(parseInt(token, 10) / 2));
  const dice = token.match(DICE_DB);
  if (dice) {
    const sign = dice[1] === "-" ? "-" : "";
    const count = parseInt(dice[2], 10);
    const sides = parseInt(dice[3], 10);
    if (count === 1 && sides % 2 === 0) return `${sign}1D${sides / 2}`;
    if (count % 2 === 0) return `${sign}${count / 2}D${sides}`;
  }
  return token;
}

/** Splits on a `/` outside parentheses, so `(1/2)@DB` stays whole. */
function splitTopLevelSlash(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of input) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "/" && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
}

/** One damage band with the damage bonus put in; null when nothing is left. */
function bandExpression(band: string, damageBonus: string | number | undefined): string | null {
  const token = damageBonusToken(damageBonus);
  const resolved = normalizeDamage(band).replace(/\s+/g, "").toUpperCase()
    .replace(/\(1\/2\)@DB/g, halfDamageBonus(token))
    .replace(/@DB/g, token)
    .replace(/\+\+/g, "+")
    .replace(/\+-/g, "-")
    .replace(/--/g, "+")
    .replace(/([+-])0(?=[+-]|$)/g, "")
    .replace(/^\+/, "");
  return resolved || null;
}

/**
 * A weapon's damage as dice to roll: one expression, or one per range band (`4D6/2D6/1D6`). It
 * accepts what the template's parser does: each band must be a dice expression `@skald/dice` rolls.
 */
export function weaponDamageRoll(damage: string, damageBonus: string | number | undefined): WeaponDamageRoll | null {
  const raw = normalizeDamage(damage).replace(/\s+/g, "").toUpperCase();
  if (!raw) return null;
  let parts = splitTopLevelSlash(raw);
  if (parts.length > 1 && AREA_RADIUS.test(parts[parts.length - 1])) parts = parts.slice(0, -1);
  const expressions: string[] = [];
  for (const part of parts) {
    const expression = bandExpression(part, damageBonus);
    if (expression === null || rollDiceExpression(expression) === null) return null;
    expressions.push(expression);
  }
  return expressions.length === 1 ? { kind: "single", expression: expressions[0] } : { kind: "bands", expressions };
}

/** A band's label: its range (`10 — 4D6`) when the range has as many segments, else the dice. */
export function weaponBandLabels(expressions: string[], range: string): string[] {
  const segments = splitTopLevelSlash(range.trim()).map((segment) => segment.trim());
  const labelled = segments.length === expressions.length && segments.every(Boolean);
  return expressions.map((expression, index) => (labelled ? `${segments[index]} — ${expression}` : expression));
}

interface CombatRollsInput {
  rollContext: ReturnType<typeof useRollOptional>;
  /** The System catalog (`weaponList.*`). */
  t: Translate;
  translateSkill: (skillId: string) => string;
  damageBonus?: string | number;
}

/** The hit roll (`weapon:<row>`, no push) and the damage roll (`damage:<row>`), as the template's. */
export function useCombatRolls({ rollContext, t, translateSkill, damageBonus }: CombatRollsInput) {
  return useMemo(() => {
    const label = (weapon: CombatWeapon) => weapon.name || translateSkill(weapon.skill) || t("weaponList.unnamedWeapon");
    const attack = async (weapon: CombatWeapon, skillValue: number, payload: RollControlPayload): Promise<RollExpressionResult | null> => {
      if (!rollContext || !skillValue) return null;
      const difficulty = payload.difficulty ?? "regular";
      const expression = buildRollExpression("coc7:1d100<={{@target}}", {
        cocBonusDice: payload.bonusDice ?? 0,
        flatModifier: payload.flatModifier,
        extraDice: payload.extraDice,
      });
      return rollContext.executeRoll(
        { expression, target: "session" },
        { target: skillValue },
        label(weapon),
        undefined,
        // A weapon attack is a combat roll: the rules give it no push (`weapon:*`)
        {
          rollKey: `weapon:${weapon.id}`,
          ...(difficulty !== "regular" && { difficulty }),
          ...(payload.visibility && { visibility: payload.visibility }),
        },
      );
    };
    const damage = async (weapon: CombatWeapon, chosenExpression?: string) => {
      if (!rollContext) return;
      const parsed = weaponDamageRoll(weapon.damage, damageBonus);
      const resolved = chosenExpression ?? (parsed?.kind === "single" ? parsed.expression : null);
      if (!resolved) return;
      let bandSuffix = "";
      if (chosenExpression && parsed?.kind === "bands") {
        const index = parsed.expressions.indexOf(chosenExpression);
        if (index >= 0) bandSuffix = ` (${weaponBandLabels(parsed.expressions, weapon.range)[index]})`;
      }
      await rollContext.executeRoll(
        { expression: buildRollExpression(resolved), target: "session" },
        {},
        `${label(weapon)} ${t("weaponList.header.damage")}${bandSuffix}`,
        undefined,
        // The damage carries the row's key, so the desk offers 受到傷害 for this weapon
        { rollKey: `damage:${weapon.id}` },
      );
    };
    return { attack, damage };
  }, [rollContext, t, translateSkill, damageBonus]);
}
