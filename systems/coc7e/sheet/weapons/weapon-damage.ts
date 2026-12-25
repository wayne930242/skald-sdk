// 武器傷害字串的純函式：正規化 DB 寫法、把 `DB` 換成角色的傷害加值衍生值。
// 表格與武器卡共用，擲骰前的替換只在這裡發生。

import { rollDiceExpression } from "@skald/dice";

/** 把 "DB"、"1/2 DB"、"halfDB" 等寫法統一成 `@DB`、`(1/2)@DB` */
export function normalizeWeaponDamageInput(input: string): string {
  let value = input;
  // Normalize half DB variants first (e.g. "1/2 DB", "halfDB", "half DB")
  value = value.replace(/(?:1\s*\/\s*2|half)\s*@?\s*db\b/gi, "(1/2)@DB");
  // Normalize plain DB variants ("DB", "Db", "db") to "@DB"
  value = value.replace(/(?<!@)\bdb\b/gi, "@DB");
  return value;
}

const FLAT_DB = /^[+-]?\d+$/;
const DICE_DB = /^([+-]?)(\d+)D(\d+)$/i;

/**
 * 傷害加值的數值或骰子字串（"+1D4"、"-1"、"0"、1）。
 * 空值、"—"、"None" 之類不是傷害加值的內容一律視為沒有加值（"0"），
 * 不把雜訊帶進骰式。
 */
function normalizeDamageBonusToken(
  damageBonus: string | number | undefined,
): string {
  if (typeof damageBonus === "number") {
    return Number.isFinite(damageBonus) ? String(Math.trunc(damageBonus)) : "0";
  }
  if (typeof damageBonus !== "string") return "0";
  const token = damageBonus.replace(/\s+/g, "").toUpperCase().replace(/^\+/, "");
  return FLAT_DB.test(token) || DICE_DB.test(token) ? token : "0";
}

function halfDamageBonus(token: string): string {
  if (FLAT_DB.test(token)) {
    return String(Math.floor(parseInt(token, 10) / 2));
  }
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

/**
 * 把武器傷害換成可擲的骰式：`1D3+@DB` 在 DB 為 `+1D4` 時是 `1D3+1D4`，
 * 為 `-1D4` 時是 `1D3-1D4`，為 `0` 或沒有 DB 時是 `1D3`。
 * 沒有任何內容可擲時回傳 null。
 */
export function resolveWeaponDamageExpression(
  damage: string,
  damageBonus: string | number | undefined,
): string | null {
  const raw = normalizeWeaponDamageInput(damage).replace(/\s+/g, "").toUpperCase();
  if (!raw) return null;

  const token = normalizeDamageBonusToken(damageBonus);
  const half = halfDamageBonus(token);

  const resolved = raw
    .replace(/\(1\/2\)@DB/g, half)
    .replace(/@DB/g, token)
    .replace(/\+\+/g, "+")
    .replace(/\+-/g, "-")
    .replace(/--/g, "+")
    // 加值是 0 時拿掉「+0」，擲骰結果卡才不會出現多餘的 +0
    .replace(/([+-])0(?=[+-]|$)/g, "")
    .replace(/^\+/, "");

  return resolved || null;
}

/** 卡片上顯示的傷害文字：保留 DB 的寫法，不露出內部用的 `@` */
export function formatWeaponDamageLabel(damage: string): string {
  return normalizeWeaponDamageInput(damage)
    .replace(/\(1\/2\)@DB/gi, "½DB")
    .replace(/@DB/gi, "DB")
    .replace(/\s+/g, "")
    .toUpperCase();
}

/** 射程分段選單與擲骰卡的選項文字：射程有相同段數時標上射程（`10 — 4D6`），否則只列骰式 */
export function bandLabels(expressions: string[], range: string): string[] {
  const segments = splitTopLevelSlash(range.trim()).map((segment) => segment.trim());
  const labelled = segments.length === expressions.length && segments.every(Boolean);
  return expressions.map((expression, index) =>
    labelled ? `${segments[index]} — ${expression}` : expression,
  );
}

export type WeaponDamageRoll =
  | { kind: "single"; expression: string }
  /** 依射程分段的傷害（`4D6/2D6/1D6`）：每段一個骰式，由使用者挑一段擲 */
  | { kind: "bands"; expressions: string[] };

// `1D10/3yd` 的 `3yd` 是爆炸半徑，不是傷害
const AREA_RADIUS = /^\d+(?:\.\d+)?(?:YDS?|YARDS?|M|METERS?|METRES?|FT|FEET)$/;

/** 只在括號外的 `/` 切開，`(1/2)@DB` 不會被切 */
export function splitTopLevelSlash(input: string): string[] {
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

/**
 * 把武器傷害字串解成可擲的內容。範圍傷害（`4D6/2D6/1D6`）回傳每段骰式，
 * 範圍型爆炸（`1D10/3yd`）只擲骰子的部分；任何一段不是骰式就回 null。
 */
export function parseWeaponDamage(
  damage: string,
  damageBonus: string | number | undefined,
): WeaponDamageRoll | null {
  const raw = normalizeWeaponDamageInput(damage).replace(/\s+/g, "").toUpperCase();
  if (!raw) return null;

  let parts = splitTopLevelSlash(raw);
  if (parts.length > 1 && AREA_RADIUS.test(parts[parts.length - 1])) {
    parts = parts.slice(0, -1);
  }

  const expressions: string[] = [];
  for (const part of parts) {
    const expression = resolveWeaponDamageExpression(part, damageBonus);
    if (expression === null || rollDiceExpression(expression) === null) return null;
    expressions.push(expression);
  }
  return expressions.length === 1
    ? { kind: "single", expression: expressions[0] }
    : { kind: "bands", expressions };
}

export function isWeaponDamageSyntaxValid(input: string): boolean {
  const raw = input.trim();
  if (!raw) return true;

  // Allow non-dice keywords (stun/burn/etc.)
  if (/^[A-Z_]+$/.test(raw.toUpperCase())) return true;

  return parseWeaponDamage(raw, undefined) !== null;
}
