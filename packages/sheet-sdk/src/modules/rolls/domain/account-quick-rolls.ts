// modules/rolls/domain/account-quick-rolls.ts
//
// The chat's quick formulas belong to the account, across tables and devices. The per-table
// lists saved before (table_ui_preferences.dice_ui) are never rewritten: while the account has
// no list yet, the chat offers to pick from the current table's one.
import { dedupeShortcutExpressions } from "./quick-shortcuts";
import { DEFAULT_SHORTCUT_EXPRESSIONS } from "./quick-dice";

/** Same bound as the user_quick_rolls check constraint */
export const MAX_ACCOUNT_QUICK_ROLLS = 24;

/** The account row: absent until the user first sets the list up */
export type AccountQuickRollsRow = { formulas: string[] } | null;

/** Longer text is no quick formula; it also keeps the list inside the table's size check. */
export const MAX_QUICK_ROLL_LENGTH = 64;

const key = (formula: string) => formula.replace(/\s+/g, "").toLowerCase();

function cleanList(formulas: readonly string[]): string[] {
  return dedupeShortcutExpressions(formulas.filter((formula) => formula.length <= MAX_QUICK_ROLL_LENGTH))
    .slice(0, MAX_ACCOUNT_QUICK_ROLLS);
}

/** The formulas the quick row shows; the defaults when there is no list or it is empty. */
export function accountQuickRolls(row: AccountQuickRollsRow): string[] {
  const formulas = row ? cleanList(row.formulas) : [];
  return formulas.length > 0 ? formulas : [...DEFAULT_SHORTCUT_EXPRESSIONS];
}

/**
 * What the first-use offer lists: this table's saved formulas, when the account has no list yet
 * and the table's list holds something beyond the defaults. Null when there is nothing to offer.
 */
export function tableQuickRollsOffer(row: AccountQuickRollsRow, tableShortcuts: unknown): string[] | null {
  if (row !== null || !Array.isArray(tableShortcuts)) return null;
  const formulas = cleanList(tableShortcuts.filter((item): item is string => typeof item === "string"));
  const defaults = new Set(DEFAULT_SHORTCUT_EXPRESSIONS.map(key));
  return formulas.some((formula) => !defaults.has(key(formula))) ? formulas : null;
}

/** The account list after the first-use offer: the picks in the table's order, or the defaults. */
export function adoptTableQuickRolls(picked: readonly string[]): string[] {
  const formulas = cleanList(picked);
  return formulas.length > 0 ? formulas : [...DEFAULT_SHORTCUT_EXPRESSIONS];
}

export function hasQuickRoll(list: readonly string[], formula: string): boolean {
  return list.some((item) => key(item) === key(formula));
}

/** Saves `formula` at the end of the list, or takes it out when it is already there. */
export function toggleQuickRoll(list: readonly string[], formula: string): string[] {
  if (hasQuickRoll(list, formula)) return list.filter((item) => key(item) !== key(formula));
  return cleanList([...list, formula]);
}

/** Whether one more formula fits the account list. */
export function canAddQuickRoll(list: readonly string[]): boolean {
  return list.length < MAX_ACCOUNT_QUICK_ROLLS;
}
