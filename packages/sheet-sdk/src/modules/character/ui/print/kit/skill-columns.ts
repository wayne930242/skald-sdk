/**
 * Fit the skill list into the height left on a printed page. Start with three columns at 9pt;
 * tighten rows before reducing the font, never below 7pt. Four columns are the last resort.
 * Each row's estimated height accounts for the name wrapping beside the configured cells.
 * If the rendered columns overflow, the caller can retry from a later step.
 */
export interface SkillFitStep {
  columns: number;
  /** Skill name size in points; no text on the sheet is smaller than 7pt. */
  font: number;
  /** One-line skill row height in points. */
  row: number;
  /** Category heading height in points. */
  heading: number;
  /** Gap between columns in points. */
  gap: number;
}

export const SKILL_FIT_STEPS: readonly SkillFitStep[] = [
  { columns: 3, font: 9, row: 17, heading: 17, gap: 12 },
  { columns: 3, font: 9, row: 15, heading: 16, gap: 12 },
  { columns: 3, font: 9, row: 13.5, heading: 15, gap: 12 },
  { columns: 3, font: 8.5, row: 12.5, heading: 14, gap: 10 },
  { columns: 3, font: 8, row: 12, heading: 13.5, gap: 10 },
  { columns: 3, font: 7.5, row: 11, heading: 12.5, gap: 9 },
  { columns: 3, font: 7, row: 10.5, heading: 12, gap: 8 },
  // Last resort, for lists far longer than any character the rules produce.
  { columns: 4, font: 7, row: 10.5, heading: 12, gap: 8 },
];

export const MIN_PRINT_FONT = 7;

export interface SkillCell<K extends string = string> {
  key: K;
  widthAt9pt: number;
}

/** Scale each configured cell from its width at 9pt so its edges align across rows. */
export function numberCellWidths<K extends string>(step: SkillFitStep, cells: readonly SkillCell<K>[]) {
  return Object.fromEntries(cells.map(({ key, widthAt9pt }) => [key, widthAt9pt * (step.font / 9)])) as Record<K, number>;
}

/** Sizes of the other texts of a skill row; each stays at or above 7pt. */
export function rowFonts(step: SkillFitStep) {
  return {
    name: step.font,
    value: step.font + 0.5,
    derived: Math.max(MIN_PRINT_FONT, step.font - 1),
    base: MIN_PRINT_FONT,
    heading: Math.max(MIN_PRINT_FONT, step.font - 0.5),
  };
}

export function columnWidth(step: SkillFitStep, contentWidth: number): number {
  return (contentWidth - (step.columns - 1) * step.gap) / step.columns;
}

/** Width the name of a skill row may take before it wraps. */
export function nameWidth(step: SkillFitStep, contentWidth: number, cells: readonly SkillCell[]): number {
  return cells.reduce((width, cell) => width - cell.widthAt9pt * (step.font / 9), columnWidth(step, contentWidth));
}

/** Line height of a wrapped skill name. */
export function nameLineHeight(step: SkillFitStep): number {
  return step.font * 1.25;
}

/**
 * Estimated width of `text` in ems: CJK and full-width forms take a full em, other characters a
 * generous Latin average, so the estimate errs towards wrapping (the measurement catches the rest).
 */
export function textEms(text: string, bold = false): number {
  let ems = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x2e80 || (code >= 0x2000 && code <= 0x206f)) ems += 1;
    else if (char === " ") ems += 0.3;
    else if (/[A-Z0-9]/.test(char)) ems += 0.66;
    else ems += 0.56;
  }
  return bold ? ems * 1.05 : ems;
}

export type SkillLine<Row = unknown> =
  | { kind: "heading"; category: string; continued?: boolean }
  | { kind: "skill"; category: string; name: string; bold: boolean; row: Row }
  | { kind: "blank"; category: string; label: string };

/** The number of lines a skill name takes in a column of this step. */
export function nameLines(name: string, bold: boolean, step: SkillFitStep, contentWidth: number, cells: readonly SkillCell[]): number {
  const width = textEms(name, bold) * step.font;
  return Math.max(1, Math.ceil(width / nameWidth(step, contentWidth, cells) - 1e-9));
}

export function lineHeight(line: SkillLine, step: SkillFitStep, contentWidth: number, cells: readonly SkillCell[]): number {
  if (line.kind === "heading") return step.heading;
  if (line.kind === "blank") return step.row;
  return step.row + (nameLines(line.name, line.bold, step, contentWidth, cells) - 1) * nameLineHeight(step);
}

export interface SkillColumnPlan<Row = unknown> {
  step: SkillFitStep;
  stepIndex: number;
  columns: SkillLine<Row>[][];
  /** The tallest column, in points */
  height: number;
}

/**
 * Packs the lines into columns no taller than `limit`, in reading order: a heading never ends a
 * column (it moves with its first row), and a category that continues in the next column repeats
 * its heading there, marked as continued. Returns null when the lines need more columns.
 */
function pack<Row>(
  lines: readonly SkillLine<Row>[],
  step: SkillFitStep,
  contentWidth: number,
  limit: number,
  cells: readonly SkillCell[],
): { columns: SkillLine<Row>[][]; height: number } | null {
  const columns: SkillLine<Row>[][] = [[]];
  let used = 0;
  let tallest = 0;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const height = lineHeight(line, step, contentWidth, cells);
    const next = lines[index + 1];
    const keepWith = line.kind === "heading" && next && next.kind !== "heading" ? lineHeight(next, step, contentWidth, cells) : 0;
    let column = columns[columns.length - 1];
    if (used + height + keepWith > limit + 1e-6 && column.length > 0) {
      if (columns.length === step.columns) return null;
      column = [];
      columns.push(column);
      used = 0;
      if (line.kind !== "heading") {
        column.push({ kind: "heading", category: line.category, continued: true });
        used += step.heading;
      }
    }
    if (used + height + keepWith > limit + 1e-6) return null;
    column.push(line);
    used += height;
    tallest = Math.max(tallest, used);
  }
  return { columns, height: tallest };
}

/**
 * The first step whose columns hold every line within `capacity` points, with the columns
 * balanced (the shortest column height that still fits). Steps before `fromStep` are skipped:
 * the document passes a later step after it measured an overflow. Null when no step fits.
 */
export function planSkillColumns<Row>(
  lines: readonly SkillLine<Row>[],
  capacity: number,
  contentWidth: number,
  { cells, steps = SKILL_FIT_STEPS }: { cells: readonly SkillCell[]; steps?: readonly SkillFitStep[] },
  fromStep = 0,
): SkillColumnPlan<Row> | null {
  for (let stepIndex = fromStep; stepIndex < steps.length; stepIndex++) {
    const step = steps[stepIndex];
    const full = pack(lines, step, contentWidth, capacity, cells);
    if (!full) continue;
    // balance: the lowest limit that still packs into the step's columns
    let low = 0;
    let high = capacity;
    let best = full;
    while (high - low > 0.25) {
      const middle = (low + high) / 2;
      const packed = pack(lines, step, contentWidth, middle, cells);
      if (packed) {
        best = packed;
        high = middle;
      } else {
        low = middle;
      }
    }
    return { step, stepIndex, columns: best.columns, height: best.height };
  }
  return null;
}

/** The tallest a stretched skill row gets. */
export const MAX_STRETCHED_ROW = 20;
const STRETCH_RESERVE = 6;

/** Fill unused height with taller rows and headings without changing fonts or columns. */
export function stretchPlan<Row>(plan: SkillColumnPlan<Row>, capacity: number): SkillColumnPlan<Row> {
  if (plan.height <= 0) return plan;
  // a little short of the capacity: the rendered rows run a hair taller than the estimate
  const ratio = Math.min((capacity - STRETCH_RESERVE) / plan.height, MAX_STRETCHED_ROW / plan.step.row);
  if (ratio <= 1) return plan;
  const quarter = (value: number) => Math.floor(value * 4) / 4;
  const step = { ...plan.step, row: quarter(plan.step.row * ratio), heading: quarter(plan.step.heading * ratio) };
  return { ...plan, step, height: plan.height * Math.min(step.row / plan.step.row, step.heading / plan.step.heading, ratio) };
}
