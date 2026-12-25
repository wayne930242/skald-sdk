import type { RollContextValue } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { rollExpression } from "../../../roll-follow-ups/model";
import { SUCCESS_LEVELS } from "../../../roll-follow-ups/shared";

/** A bottom sheet on a phone, a dialog from `sm` up. */
export const SHEET_CONTENT_CLASS =
  "max-h-[92dvh] gap-4 overflow-y-auto p-5 max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-2xl";

type Roll = Pick<RollContextValue, "executeRoll">;

/**
 * Rolls a plain dice expression (`1D6+1`) through the sheet's roll path; its total, or null.
 * `consequenceOf` is the `rollKey` of the roll it follows from.
 */
export async function rollTotal(roll: Roll, dice: string, label: string, rollKey: string, consequenceOf?: string): Promise<number | null> {
  const result = await roll.executeRoll({ expression: rollExpression(dice) }, {}, label, undefined, { rollKey, ...(consequenceOf && { consequenceOf }) });
  return result ? result.rolled : null;
}

/**
 * A CoC check against `target` (CON after a major wound, while dying), as the template form rolls a
 * characteristic: true on any success, false on a failure, null when it did not roll.
 */
export async function rollCheck(roll: Roll, target: number, label: string, rollKey: string, consequenceOf?: string): Promise<boolean | null> {
  const level = (await rollCheckResult(roll, target, label, rollKey, consequenceOf))?.level ?? null;
  return level === null ? null : SUCCESS_LEVELS.has(level);
}

/** A CoC check's success level id (`hard`, `failure`, `fumble` …); null when it did not roll. */
export async function rollLevel(roll: Roll, target: number, label: string, rollKey: string): Promise<string | null> {
  return (await rollCheckResult(roll, target, label, rollKey))?.level ?? null;
}

export async function rollCheckResult(roll: Roll, target: number, label: string, rollKey: string, consequenceOf?: string) {
  const result = await roll.executeRoll({ expression: `{{#coc[${target}]}}`, bonusDice: { enabled: false } }, {}, label, undefined, { rollKey, ...(consequenceOf && { consequenceOf }) });
  if (!result) return null;
  const level = typeof result.successLevel === "string" ? result.successLevel : result.successLevel?.id;
  return { rolled: result.rolled, target, level: level ?? "" };
}
