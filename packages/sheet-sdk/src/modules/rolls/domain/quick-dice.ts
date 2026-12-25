// modules/rolls/domain/quick-dice.ts
//
// The quick dice chips and the default custom shortcuts. Shared by the dice panel
// (which fills its field) and the chat's quick bar (which rolls at once).

import { isNamedD6Pool } from "@skald/dice";
import type { CommonQuickDie } from "@skald/sheet-sdk/modules/systems";

export const DICE_TYPES = [
  { sides: 4, label: "d4" },
  { sides: 6, label: "d6" },
  { sides: 8, label: "d8" },
  { sides: 10, label: "d10" },
  { sides: 12, label: "d12" },
  { sides: 20, label: "d20" },
  { sides: 100, label: "d%" },
] as const;

export const DEFAULT_SHORTCUT_EXPRESSIONS = ["2d6", "4dF"] as const;

function canonical(notation: string) {
  return notation.toLowerCase().replace(/^d(?=\d|f|%)/, "1d").replace(/^1d%$/, "1d100");
}

function matchesDie(notation: string, die: CommonQuickDie) {
  if (typeof die === "string") return canonical(notation) === canonical(die);
  if (die.poolSides === 6 && isNamedD6Pool(notation)) return true;
  const pool = /^(?:\d+)?d(\d+)$/i.exec(notation);
  return pool !== null && Number(pool[1]) === die.poolSides;
}

/** Stable sort: recent common chips, unused common chips in declaration order, then the original strip. */
export function orderQuickDice(shortcuts: readonly string[], common: readonly CommonQuickDie[], recent: readonly string[]) {
  const chips = [
    ...DICE_TYPES.map(({ sides, label }) => ({ id: `die:${sides}`, label, notation: `1d${sides}` })),
    ...shortcuts.map((expression) => ({ id: `shortcut:${expression}`, label: expression, notation: expression })),
  ];
  return chips.map(chip => {
    const group = common.findIndex(die => matchesDie(chip.notation, die));
    const lastUse = recent.indexOf(chip.id);
    const rank = group < 0 ? recent.length + common.length : lastUse < 0 ? recent.length + group : lastUse;
    return { ...chip, common: group >= 0, rank };
  }).sort((a, b) => a.rank - b.rank);
}
