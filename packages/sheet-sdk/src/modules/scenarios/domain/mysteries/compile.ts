/**
 * The compiler's part for `<locale>/mysteries/<id>.md` (ADR 0026 §劇本裡的案件). Frontmatter
 * carries the case (title, complexity, questions, clues); the body is the GM's reading text with
 * the scenario's blocks and links, `##` and `###` as its section headings. Problems reuse the
 * scenario's issue codes.
 */
import type { Heading, Root, RootContent } from "mdast";
import { z } from "zod";
import type { LibraryLocale } from "@skald/sheet-sdk/modules/library/licensing";
import { IMAGE_NAME_PATTERN, idSchema } from "../blocks-schema";
import type { Block } from "../document";
import { flow, inline, lineOf, type MarkdownBudget, type MarkdownContext, type Ref } from "../markdown";
import { guarded, readMarkdown, type Report } from "../markdown-file";
import {
  CLUE_GROUP_PATTERN,
  DEFAULT_CLUE_GROUP,
  SCENARIO_CLUE_ICONS,
  SCENARIO_MYSTERY_LIMITS as LIMITS,
  type ScenarioMysteryShape,
  type ScenarioMysteryText,
} from "./document";

const imageRef = z.string().regex(/^images\/[^/]+$/).refine((value) => IMAGE_NAME_PATTERN.test(value.slice(7)));
const complexity = z.int().min(0).max(LIMITS.complexity);

const mysteryFrontmatter = z.strictObject({
  title: z.string().trim().min(1).max(LIMITS.title),
  complexity: complexity.optional(),
  questions: z.array(z.strictObject({
    key: idSchema,
    title: z.string().trim().min(1).max(LIMITS.questionTitle),
    complexity,
  })).optional(),
  clues: z.array(z.strictObject({
    key: idSchema,
    group: z.string().regex(CLUE_GROUP_PATTERN).optional(),
    title: z.string().trim().min(1).max(LIMITS.clueTitle),
    detail: z.string().trim().min(1).max(LIMITS.detail).optional(),
    icon: z.enum(SCENARIO_CLUE_ICONS).optional(),
    image: imageRef.optional(),
  })),
});

export interface MysteryFile {
  path: string;
  text: string;
  value: { id: string };
}

export interface LocaleMysteries {
  /** Mystery id → this locale's text, for the mysteries that compiled. */
  texts: Record<string, ScenarioMysteryText>;
  /** Mystery id → the shape this locale's file declares, for the parity check. */
  shapes: Map<string, { shape: ScenarioMysteryShape; path: string }>;
  /** Links and images the files name, checked with the locale's other references. */
  refs: (Ref & { path: string })[];
}

/** The body: flow blocks, with `##` and `###` stored as the reader's subsection headings (3 and 4). */
function convertMysteryBody(root: Root, context: MarkdownContext): Block[] {
  const blocks: Block[] = [];
  let pending: RootContent[] = [];
  let level = 1;
  const flush = () => {
    blocks.push(...flow(pending, context));
    pending = [];
  };
  for (const node of root.children) {
    if (node.type !== "heading") {
      pending.push(node);
      continue;
    }
    const line = lineOf(node, context);
    if (node.depth < 2 || node.depth > 3) {
      context.report("heading-level", line, `h${node.depth}`);
      continue;
    }
    if (node.depth > level + 1) {
      context.report("heading-skip", line, `h${level} → h${node.depth}`);
      continue;
    }
    level = node.depth;
    flush();
    blocks.push({ type: "heading", depth: node.depth === 2 ? 3 : 4, children: inline((node as Heading).children, context, 2) });
  }
  flush();
  return blocks;
}

const duplicates = (keys: string[]) => keys.filter((key, index) => keys.indexOf(key) !== index);

/** One locale's mystery files, in the order `scenario.yaml` lists them. */
export async function buildMysteries(
  locale: LibraryLocale,
  listed: readonly string[],
  files: readonly MysteryFile[],
  report: Report,
  budget: MarkdownBudget,
  checkpoint: () => Promise<void>,
): Promise<LocaleMysteries> {
  const built: LocaleMysteries = { texts: {}, shapes: new Map(), refs: [] };
  for (const file of files) {
    if (!listed.includes(file.value.id)) report("unknown-file", file.path, undefined, "mystery not in scenario.yaml");
  }
  const byId = new Map(files.map((file) => [file.value.id, file]));
  for (const id of listed) {
    const file = byId.get(id);
    if (!file) {
      report("missing-file", `${locale}/mysteries`, undefined, id);
      continue;
    }
    await checkpoint();
    const read = readMarkdown(file, mysteryFrontmatter, "chapter", report, budget);
    const blocks = read && guarded(file.path, report, () => convertMysteryBody(read.root, read.context));
    if (!read || !blocks) continue;
    const { data } = read;
    const questions = data.questions ?? [];
    if (data.clues.length > LIMITS.clues) report("limit", file.path, 1, "clues");
    if (questions.length > LIMITS.questions) report("limit", file.path, 1, "questions");
    for (const key of duplicates(data.clues.map(({ key }) => key))) report("duplicate-id", file.path, 1, `clue:${key}`);
    for (const key of duplicates(questions.map(({ key }) => key))) report("duplicate-id", file.path, 1, `question:${key}`);
    built.refs.push(...read.context.refs.map((ref) => ({ ...ref, path: file.path })));
    const shape: ScenarioMysteryShape = {
      id,
      complexity: data.complexity ?? null,
      questions: questions.map(({ key, complexity: value }) => ({ key, complexity: value })),
      clues: data.clues.map(({ key, group, icon, image }) => {
        const name = image?.slice("images/".length);
        if (name) built.refs.push({ kind: "image", id: name, line: 1, path: file.path });
        return { key, group: group ?? DEFAULT_CLUE_GROUP, ...(icon ? { icon } : {}), ...(name ? { image: name } : {}) };
      }),
    };
    built.shapes.set(id, { shape, path: file.path });
    built.texts[id] = {
      title: data.title,
      questions: Object.fromEntries(questions.map(({ key, title }) => [key, title])),
      clues: Object.fromEntries(data.clues.map(({ key, title, detail }) => [key, detail ? { title, detail } : { title }])),
      blocks,
    };
  }
  return built;
}

/**
 * Every locale must give each mystery the same complexity, questions (keys, order, complexity) and
 * clues (keys, order, group, icon, image) as the default locale. Returns the shared shapes in
 * `scenario.yaml` order, as the default locale declares them.
 */
export function checkMysteryParity(
  defaultLocale: LibraryLocale,
  locales: ReadonlyMap<LibraryLocale, LocaleMysteries>,
  listed: readonly string[],
  report: Report,
): ScenarioMysteryShape[] {
  const base = locales.get(defaultLocale);
  if (!base) return [];
  for (const [locale, other] of locales) {
    if (locale === defaultLocale) continue;
    for (const [id, { shape, path }] of other.shapes) {
      const counterpart = base.shapes.get(id)?.shape;
      if (!counterpart) continue;
      const part = (["complexity", "questions", "clues"] as const)
        .find((field) => JSON.stringify(shape[field]) !== JSON.stringify(counterpart[field]));
      if (part) report("locale-mismatch", path, 1, part);
    }
  }
  return listed.flatMap((id) => {
    const entry = base.shapes.get(id);
    return entry ? [entry.shape] : [];
  });
}
