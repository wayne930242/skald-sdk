/**
 * Mysteries a scenario carries (ADR 0026 §劇本裡的案件, the ADR 0017 amendment): a GM-readable
 * case whose clue list a GM copies onto a table's case board. The compiled document keeps what
 * every locale shares (ids, order, complexity, clue groups, icons, images) once, and each locale
 * keeps its own titles, clue text and GM text.
 *
 * Scenarios does not import Table Mysteries; the composition maps a compiled mystery to the
 * table's source case, and a test there keeps `SCENARIO_CLUE_ICONS` equal to the table's icons.
 */
import type { Block, ScenarioDocument, ScenarioLocaleText } from "../document";

export const SCENARIO_MYSTERY_LIMITS = {
  /** Mysteries per scenario. */
  mysteries: 30,
  /** Clues per mystery. */
  clues: 60,
  /** Questions per mystery (a mystery may ask several). */
  questions: 20,
  complexity: 20,
  title: 120,
  clueTitle: 200,
  detail: 1000,
  questionTitle: 200,
} as const;

/** The case board's clue icons, kept equal to Table Mysteries' `CLUE_ICONS`. */
export const SCENARIO_CLUE_ICONS = ["ticket", "letter", "key", "clock", "photo", "document", "object", "place"] as const;
export type ScenarioClueIcon = (typeof SCENARIO_CLUE_ICONS)[number];

/** A clue's group when the file names none; a System counts some groups (and may leave others out). */
export const DEFAULT_CLUE_GROUP = "clue";
export const CLUE_GROUP_PATTERN = /^[a-z0-9-]{1,32}$/;

export interface ScenarioMysteryClue {
  key: string;
  group: string;
  icon?: ScenarioClueIcon;
  /** Key of `ScenarioDocument.images`. */
  image?: string;
}

export interface ScenarioMysteryQuestion {
  key: string;
  complexity: number;
}

/** What every locale of one mystery shares, in the order `scenario.yaml` lists it. */
export interface ScenarioMysteryShape {
  id: string;
  complexity: number | null;
  questions: ScenarioMysteryQuestion[];
  clues: ScenarioMysteryClue[];
}

/** One locale's text of a mystery: titles by key, and the GM's reading text. */
export interface ScenarioMysteryText {
  title: string;
  /** Question key → title. */
  questions: Record<string, string>;
  /** Clue key → title and detail. */
  clues: Record<string, { title: string; detail?: string }>;
  blocks: Block[];
}

/** One mystery in one locale, its shared shape and text joined, as the reader and the table read it. */
export interface ScenarioMystery {
  id: string;
  title: string;
  complexity: number | null;
  questions: { key: string; title: string; complexity: number }[];
  clues: (ScenarioMysteryClue & { title: string; detail?: string })[];
  blocks: Block[];
}

/** A locale's mysteries joined with their shared shape, in scenario order; [] for a scenario without any. */
export function scenarioMysteries(document: ScenarioDocument, text: ScenarioLocaleText): ScenarioMystery[] {
  const texts = text.mysteries ?? {};
  return (document.mysteries ?? []).flatMap((shape) => {
    const own = Object.hasOwn(texts, shape.id) ? texts[shape.id] : undefined;
    if (!own) return [];
    return [{
      id: shape.id,
      title: own.title,
      complexity: shape.complexity,
      questions: shape.questions.map(({ key, complexity }) => ({ key, complexity, title: own.questions[key] ?? key })),
      clues: shape.clues.map((clue) => {
        const words = Object.hasOwn(own.clues, clue.key) ? own.clues[clue.key] : { title: clue.key };
        return { ...clue, title: words.title, ...(words.detail ? { detail: words.detail } : {}) };
      }),
      blocks: own.blocks,
    }];
  });
}

/** One mystery in a locale (the default locale when that one has no text), or null. */
export function scenarioMystery(document: ScenarioDocument, id: string, locale: string): ScenarioMystery | null {
  const text = (Object.hasOwn(document.locales, locale) ? document.locales[locale as keyof typeof document.locales] : undefined)
    ?? document.locales[document.defaultLocale];
  return (text && scenarioMysteries(document, text).find((mystery) => mystery.id === id)) ?? null;
}

const sameKeys = (record: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(record).length === keys.length && keys.every((key) => Object.hasOwn(record, key));

/**
 * Where a stored document's mysteries disagree with themselves: every locale must carry text for
 * exactly the shared mysteries and their question and clue keys, and every image must exist. The
 * reader's strict parse runs this after the shape check.
 */
export function mysteryIssues(document: ScenarioDocument): string[] {
  const issues: string[] = [];
  const shapes = document.mysteries ?? [];
  const ids = shapes.map(({ id }) => id);
  if (new Set(ids).size !== ids.length) issues.push("mysteries: duplicate id");
  for (const shape of shapes) {
    const clueKeys = shape.clues.map(({ key }) => key);
    const questionKeys = shape.questions.map(({ key }) => key);
    if (new Set(clueKeys).size !== clueKeys.length) issues.push(`mystery:${shape.id}: duplicate clue`);
    if (new Set(questionKeys).size !== questionKeys.length) issues.push(`mystery:${shape.id}: duplicate question`);
    for (const clue of shape.clues) {
      if (clue.image && !Object.hasOwn(document.images, clue.image)) issues.push(`mystery:${shape.id}: unknown image ${clue.image}`);
    }
  }
  for (const [locale, text] of Object.entries(document.locales)) {
    const texts = text?.mysteries;
    if (!texts) {
      if (shapes.length) issues.push(`${locale}: mysteries missing`);
      continue;
    }
    if (!sameKeys(texts, ids)) issues.push(`${locale}: mysteries do not match`);
    for (const shape of shapes) {
      const own = Object.hasOwn(texts, shape.id) ? texts[shape.id] : undefined;
      if (!own) continue;
      if (!sameKeys(own.clues, shape.clues.map(({ key }) => key))) issues.push(`${locale}/mystery:${shape.id}: clues do not match`);
      if (!sameKeys(own.questions, shape.questions.map(({ key }) => key))) issues.push(`${locale}/mystery:${shape.id}: questions do not match`);
    }
  }
  return issues;
}
