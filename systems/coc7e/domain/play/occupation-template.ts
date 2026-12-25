import type { SkillItemData } from "../types";
import { ALWAYS_OCCUPATIONAL, setOccupationMarks, type OccupationMarks } from "./occupation-marks";
import { isMythosSkill } from "./san-loss";
import { skillBase, type AllocatedSkill } from "./skill-allocation";
import { playSkillValue } from "./skill-value";

/** One choice slot of an occupation's skill list (「任二人際技能」), as the occupation data writes it. */
export interface OccupationChoice {
  type: "group" | "list" | "any";
  group?: string;
  options?: string[];
  count: number;
}

/** An occupation's skill list with the System's skill ids (normalized by the caller). */
export interface TemplateSkills {
  fixed: readonly string[];
  choices: readonly OccupationChoice[];
  /** How many personal specialties the occupation adds (任 N 項個人專長). */
  personal: number;
}

/** A sheet row as the comparison reads it. */
export interface TemplateRow {
  id: string;
  marked: boolean;
  specializationName?: string;
  /** A blank specialization slot (`science[1]`) not named yet. */
  unnamedSlot?: boolean;
}

export interface CompareOptions {
  /** The skill ids a choice slot accepts (the sheet's `getAllowedSkillIds`). */
  allowedIds: (choice: OccupationChoice) => readonly string[];
  /** Whether a named specialization row stands for a fixed specialization (`science:physics` ↔ 物理學). */
  nameMatches: (row: TemplateRow, fixedId: string) => boolean;
}

/**
 * - `marked`: the row that stands for it is marked.
 * - `unmarked`: the row is on the sheet but not marked.
 * - `unnamedSlot`: only a blank slot of its parent is free; applying names the slot after it.
 * - `missing`: no row can stand for it; the player adds the skill first.
 */
export type FixedSkillStatus = "marked" | "unmarked" | "unnamedSlot" | "missing";

export interface FixedSkillEntry {
  id: string;
  rowId?: string;
  status: FixedSkillStatus;
}

export interface ChoiceEntry {
  choice: OccupationChoice;
  /** Marked rows that fill the slot, at most `choice.count`. */
  rowIds: string[];
}

export interface OccupationTemplateComparison {
  fixed: FixedSkillEntry[];
  choices: ChoiceEntry[];
  personal: { required: number; rowIds: string[] };
  /** Marked rows the template does not account for (Credit Rating aside). */
  others: string[];
}

function parentOf(id: string): string {
  const slot = id.match(/^(.+)\[\d+\]$/);
  if (slot) return slot[1];
  const specialty = id.match(/^(.+?):(.+)$/);
  return specialty ? specialty[1] : id;
}

/** As the occupation skills dialog counts a choice: the id itself, its parent, or a sibling specialty. */
function fitsAllowed(rowId: string, allowedId: string): boolean {
  return rowId === allowedId || parentOf(rowId) === allowedId || parentOf(rowId) === parentOf(allowedId);
}

/**
 * Lines an occupation's skill list up against a sheet. Each fixed skill claims one row: the exact
 * id, else a specialization named after it, else (for a bare parent such as 科學) a row of that
 * parent, marked or named first; a fixed specialization with no named row takes a free blank slot.
 * Marked rows left over fill the choice slots in order, then the personal specialties; the rest
 * are marks the template does not explain.
 */
export function compareOccupationTemplate(
  template: TemplateSkills,
  rows: readonly TemplateRow[],
  options: CompareOptions,
): OccupationTemplateComparison {
  const fixedIds = [...new Set(template.fixed)].filter((id) => id !== ALWAYS_OCCUPATIONAL);
  const claimed = new Map<string, string>();
  const entries = new Map<string, FixedSkillEntry>();
  const free = (row: TemplateRow) => !claimed.has(row.id);
  const claim = (fixedId: string, row: TemplateRow, status?: FixedSkillStatus) => {
    claimed.set(row.id, fixedId);
    entries.set(fixedId, { id: fixedId, rowId: row.id, status: status ?? (row.marked ? "marked" : "unmarked") });
  };
  const pass = (accepts: (fixedId: string) => ((row: TemplateRow) => boolean) | null, status?: FixedSkillStatus) => {
    for (const fixedId of fixedIds) {
      if (entries.has(fixedId)) continue;
      const test = accepts(fixedId);
      if (!test) continue;
      const row = rows.find((candidate) => free(candidate) && test(candidate));
      if (row) claim(fixedId, row, status);
    }
  };
  const specific = (fixedId: string) => fixedId.includes(":");
  const sameParent = (fixedId: string) => (row: TemplateRow) => parentOf(row.id) === parentOf(fixedId) && row.id !== ALWAYS_OCCUPATIONAL;
  pass((fixedId) => (row) => row.id === fixedId);
  pass((fixedId) => specific(fixedId)
    ? (row) => sameParent(fixedId)(row) && !row.unnamedSlot && options.nameMatches(row, fixedId)
    : null);
  pass((fixedId) => specific(fixedId) ? null : (row) => sameParent(fixedId)(row) && !row.unnamedSlot && row.marked);
  pass((fixedId) => specific(fixedId) ? null : (row) => sameParent(fixedId)(row) && !row.unnamedSlot);
  pass((fixedId) => specific(fixedId) ? (row) => sameParent(fixedId)(row) && row.unnamedSlot === true : null, "unnamedSlot");
  pass((fixedId) => specific(fixedId) ? null : (row) => sameParent(fixedId)(row));
  const fixed = fixedIds.map((id) => entries.get(id) ?? { id, status: "missing" as const });

  const left = rows.filter((row) => row.marked && row.id !== ALWAYS_OCCUPATIONAL && !claimed.has(row.id));
  const used = new Set<string>();
  const choices = template.choices.map((choice) => {
    const allowed = options.allowedIds(choice);
    const rowIds: string[] = [];
    for (const row of left) {
      if (rowIds.length >= choice.count) break;
      if (used.has(row.id) || !allowed.some((id) => fitsAllowed(row.id, id))) continue;
      used.add(row.id);
      rowIds.push(row.id);
    }
    return { choice, rowIds };
  });
  const rest = left.filter((row) => !used.has(row.id)).map((row) => row.id);
  const required = Math.max(0, template.personal);
  return {
    fixed,
    choices,
    personal: { required, rowIds: rest.slice(0, required) },
    others: rest.slice(required),
  };
}

/** The fixed skills applying the template would mark (a blank slot also gets the skill's name). */
export function pendingFixedSkills(comparison: OccupationTemplateComparison): FixedSkillEntry[] {
  return comparison.fixed.filter((entry) => entry.status === "unmarked" || entry.status === "unnamedSlot");
}

/**
 * Marks the template's fixed skills on the sheet in one go: each pending row is marked, and a blank
 * slot standing for a fixed specialization takes its name (`specialtyName`). Choice slots stay the
 * player's. Points, values and the card's occupation are left alone (unlike 換職業).
 */
export function applyOccupationTemplate<T extends SkillItemData>(
  rows: readonly T[],
  occupationalSkills: unknown,
  comparison: OccupationTemplateComparison,
  specialtyName: (fixedId: string) => string,
): OccupationMarks<T> {
  const pending = pendingFixedSkills(comparison).filter((entry): entry is FixedSkillEntry & { rowId: string } => entry.rowId !== undefined);
  const names = new Map(pending.filter((entry) => entry.status === "unnamedSlot").map((entry) => [entry.rowId, specialtyName(entry.id).trim()]));
  const named = rows.map((row) => {
    const name = names.get(row.id);
    return name ? { ...row, specializationName: name } : row;
  });
  return setOccupationMarks(named, occupationalSkills, pending.map((entry) => entry.rowId), true);
}

/**
 * Points each side of the sheet holds above the skills' bases, growth included: a reference for a
 * card without the creation split (an imported or mid-campaign card). Cthulhu Mythos is left out:
 * it never takes creation points.
 */
export function pointsAboveBase(
  rows: readonly AllocatedSkill[],
  isMarked: (row: AllocatedSkill) => boolean,
): { occupation: number; other: number } {
  let occupation = 0;
  let other = 0;
  for (const row of rows) {
    if (row.hiddenByEra || isMythosSkill(row.id)) continue;
    const above = Math.max(0, playSkillValue(row) - skillBase(row));
    if (isMarked(row)) occupation += above;
    else other += above;
  }
  return { occupation, other };
}

/** Rows that spend occupation points but are not marked as occupation skills. */
export function unmarkedWithOccupationPoints(
  rows: readonly AllocatedSkill[],
  isMarked: (row: AllocatedSkill) => boolean,
): string[] {
  return rows
    .filter((row) => !row.hiddenByEra && !isMarked(row) && typeof row.occupationPoints === "number" && row.occupationPoints > 0)
    .map((row) => row.id);
}

/** One term of a skill point formula: the highest of `attributes` times `multiplier`. */
export interface FormulaTerm {
  attributes: string[];
  multiplier: number;
}

const TERM = /^(?:\[(\w+)\]|MAX\(([^)]*)\))(?:\s*\*\s*(\d+))?$/i;

/**
 * The occupation data's skill point formula (`=[edu] * 2 + MAX([dex], [str]) * 2`) as terms, for
 * display; `null` for a formula outside that shape (the caller shows the source).
 */
export function describeSkillPointFormula(source: string): FormulaTerm[] | null {
  const body = source.trim().replace(/^=/, "").trim();
  if (!body) return null;
  const terms: FormulaTerm[] = [];
  for (const part of body.split("+")) {
    const match = part.trim().match(TERM);
    if (!match) return null;
    const attributes = match[1]
      ? [match[1].toLowerCase()]
      : match[2].split(",").map((entry) => entry.trim().match(/^\[(\w+)\]$/)?.[1]?.toLowerCase());
    if (attributes.length === 0 || attributes.some((entry) => !entry)) return null;
    terms.push({ attributes: attributes as string[], multiplier: match[3] ? Number(match[3]) : 1 });
  }
  return terms;
}
