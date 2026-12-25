// modules/rolls/domain/dice-formula-draft.ts
//
// The chat calculator's formula: die groups, one flat modifier and, for systems that roll
// with advantage, keep-highest or keep-lowest on a single group. Picking a quick formula
// selects the whole formula; a die button adds one die. Text that does not fit this shape
// (`{{@str}}`, `3d6!`, macros) stays text and still rolls as typed.
import type { CommonQuickDie } from "@skald/sheet-sdk/modules/systems";

export type DieKind = 4 | 6 | 8 | 10 | 12 | 20 | 100 | "F";
export type RollEdge = "normal" | "advantage" | "disadvantage";

export interface DieGroup {
  kind: DieKind;
  count: number;
}

export interface FormulaDraft {
  groups: DieGroup[];
  /** Index into `groups` of the kind the count stepper changes */
  selected: number;
  modifier: number;
  /** Advantage or disadvantage; only on a formula with exactly one group */
  edge: RollEdge;
}

export const CALCULATOR_DICE: readonly { kind: DieKind; label: string }[] = [
  { kind: 4, label: "d4" },
  { kind: 6, label: "d6" },
  { kind: 8, label: "d8" },
  { kind: 10, label: "d10" },
  { kind: 12, label: "d12" },
  { kind: 20, label: "d20" },
  { kind: 100, label: "d%" },
  { kind: "F", label: "dF" },
];

export const MAX_DIE_COUNT = 99;
export const MAX_MODIFIER = 99;

export const EMPTY_DRAFT: FormulaDraft = { groups: [], selected: -1, modifier: 0, edge: "normal" };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function kindOf(sides: string): DieKind | null {
  if (/^f$/i.test(sides)) return "F";
  if (sides === "%") return 100;
  const value = Number(sides);
  return CALCULATOR_DICE.some((die) => die.kind === value) ? (value as DieKind) : null;
}

function dieText({ kind, count }: DieGroup) {
  return `${count}d${kind}`;
}

const TERM = /^([+-])?\s*(?:(\d*)d(\d+|%|f)(?:(kh|kl)(\d+))?|(\d+))\s*/i;

/** The draft for `text`, or null when the calculator's buttons cannot represent it. */
export function parseFormula(text: string): FormulaDraft | null {
  let rest = text.trim();
  if (!rest) return { ...EMPTY_DRAFT };
  const groups: DieGroup[] = [];
  let modifier = 0;
  let edge: RollEdge = "normal";
  let first = true;
  while (rest) {
    const match = TERM.exec(rest);
    if (!match) return null;
    const [whole, sign, count, sides, keep, kept, flat] = match;
    if (!first && !sign) return null;
    first = false;
    rest = rest.slice(whole.length);
    if (flat !== undefined) {
      modifier += (sign === "-" ? -1 : 1) * Number(flat);
      continue;
    }
    const kind = kindOf(sides);
    if (kind === null || sign === "-") return null;
    let n = count === "" ? 1 : Number(count);
    if (keep) {
      // Advantage is one extra die with the original count kept: 2d20kh1 is 1d20 with advantage
      if (Number(kept) !== n - 1 || edge !== "normal") return null;
      n -= 1;
      edge = keep.toLowerCase() === "kh" ? "advantage" : "disadvantage";
    }
    if (n < 1 || n > MAX_DIE_COUNT) return null;
    const existing = groups.find((group) => group.kind === kind);
    if (existing) {
      if (edge !== "normal") return null;
      existing.count += n;
    } else {
      groups.push({ kind, count: n });
    }
  }
  if (edge !== "normal" && groups.length !== 1) return null;
  if (Math.abs(modifier) > MAX_MODIFIER) return null;
  return { groups, selected: groups.length - 1, modifier, edge };
}

/** The roll notation: `4dF+2`, `2d20kh1+5`. Empty when there are no dice. */
export function formatFormula(draft: FormulaDraft, separator = ""): string {
  if (draft.groups.length === 0) return "";
  const dice = draft.groups.map((group) => {
    if (draft.edge === "normal") return dieText(group);
    const keep = draft.edge === "advantage" ? "kh" : "kl";
    return `${group.count + 1}d${group.kind}${keep}${group.count}`;
  });
  const parts = [dice.join(`${separator}+${separator}`)];
  if (draft.modifier !== 0) {
    parts.push(`${draft.modifier > 0 ? "+" : "-"}${separator}${Math.abs(draft.modifier)}`);
  }
  return parts.join(separator);
}

/** One more die of `kind`: the group it belongs to grows by one and becomes the selected one. */
export function addDie(draft: FormulaDraft, kind: DieKind): FormulaDraft {
  const index = draft.groups.findIndex((group) => group.kind === kind);
  if (index >= 0) {
    const groups = draft.groups.map((group, i) =>
      i === index ? { ...group, count: clamp(group.count + 1, 1, MAX_DIE_COUNT) } : group,
    );
    return { ...draft, groups, selected: index };
  }
  const groups = [...draft.groups, { kind, count: 1 }];
  // A second kind of die cannot keep advantage
  return { ...draft, groups, selected: groups.length - 1, edge: groups.length > 1 ? "normal" : draft.edge };
}

/** Changes how many dice of the selected kind; never below one. */
export function stepCount(draft: FormulaDraft, delta: number): FormulaDraft {
  if (draft.selected < 0) return draft;
  const groups = draft.groups.map((group, i) =>
    i === draft.selected ? { ...group, count: clamp(group.count + delta, 1, MAX_DIE_COUNT) } : group,
  );
  return { ...draft, groups };
}

export function stepModifier(draft: FormulaDraft, delta: number): FormulaDraft {
  return { ...draft, modifier: clamp(draft.modifier + delta, -MAX_MODIFIER, MAX_MODIFIER) };
}

export function setEdge(draft: FormulaDraft, edge: RollEdge): FormulaDraft {
  if (edge !== "normal" && draft.groups.length !== 1) return draft;
  return { ...draft, edge };
}

function sameNotation(a: string, b: string) {
  return a.replace(/\s+/g, "").toLowerCase() === b.replace(/\s+/g, "").toLowerCase();
}

/**
 * Whether this system rolls the draft's single group with advantage: its common rolls declare
 * both the keep-highest and keep-lowest form (2d20kh1 for 1d20, 3d6kh2 for 2d6).
 */
export function supportsEdge(draft: FormulaDraft, common: readonly CommonQuickDie[]): boolean {
  if (draft.groups.length !== 1) return false;
  const declared = common.filter((die): die is string => typeof die === "string");
  return (["advantage", "disadvantage"] as const).every((edge) => {
    const form = formatFormula({ ...draft, modifier: 0, edge });
    return declared.some((die) => sameNotation(die, form));
  });
}
