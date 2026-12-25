/**
 * Markdown (CommonMark + GFM through remark, no HTML) to the closed block set (plan §3). Anything
 * outside the set is an issue at its line, never silently dropped.
 */
import type { Blockquote, Code, Heading, List, Nodes, Paragraph, PhrasingContent, Root, RootContent, Table } from "mdast";
import remarkCjkFriendly from "remark-cjk-friendly/parseOnly";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { z } from "zod";
import { idSchema, IMAGE_NAME_PATTERN, isSafeExternalUrl, ID_PATTERN, SCENE_ID_PATTERN } from "./blocks-schema";
import { CALLOUT_KINDS, SCENARIO_LIMITS, type Block, type CalloutKind, type ScenarioIssueCode } from "./document";
import { parseYaml } from "./source";

export type RefKind = "scene" | "npc" | "location" | "image" | "sceneBoard";

export interface Ref {
  kind: RefKind;
  id: string;
  line?: number;
}

export interface MarkdownContext {
  path: string;
  /** Lines before the Markdown body in its file (the frontmatter). */
  lineOffset: number;
  /**
   * `chapter` allows headings and cards; `card` is an NPC stat block or a location description;
   * `hook` is an adventure seed's hook: paragraphs and lists of text, emphasis, strong and external
   * links only (plan §7).
   */
  mode: "chapter" | "card" | "hook";
  refs: Ref[];
  report(code: ScenarioIssueCode, line: number | undefined, detail?: string, severity?: "error" | "warning"): void;
}

export interface SceneMeta {
  id: string;
  location?: string;
  npcs: string[];
  sceneBoard?: string;
  materials?: string[];
}

export interface DraftScene {
  title: string;
  line?: number;
  meta: SceneMeta | null;
  blocks: Block[];
}

export interface DraftChapter {
  intro: Block[];
  scenes: DraftScene[];
}

// CJK-friendly emphasis: `**語言：**日語` is bold, where CommonMark leaves the asterisks because
// the closing run sits between full-width punctuation and a letter. Other scripts parse as before.
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkCjkFriendly);

export function parseMarkdown(text: string): Root {
  return processor.parse(text);
}

/**
 * Parser work left for the whole package. remark's cost grows faster than linearly with inline
 * delimiters in a block, with GFM table rows, and mildly with container lines, so each is budgeted.
 */
export interface MarkdownBudget {
  /** Inline delimiter work: the sum over blocks of their delimiter count squared. */
  work: number;
  lines: number;
  /** The sum over files of their pipe-line count squared. */
  tables: number;
  autolinks: number;
}

export function markdownBudget(): MarkdownBudget {
  return {
    work: SCENARIO_LIMITS.inlineDelimiterWork,
    lines: SCENARIO_LIMITS.markdownLines,
    tables: SCENARIO_LIMITS.tableWork,
    autolinks: SCENARIO_LIMITS.autolinkCandidates,
  };
}

const LIST_MARKER = /^(?:[-+*]|\d{1,9}[.)])(?=[ \t]|$)/;

/** Containers a line opens: `>` and list markers, plus indentation at two columns per level. */
function containerDepth(line: string): number {
  let markers = 0;
  let columns = 0;
  let index = 0;
  while (index < line.length) {
    const char = line[index];
    if (char === " ") {
      columns += 1;
      index += 1;
    } else if (char === "\t") {
      columns += 4 - (columns % 4);
      index += 1;
    } else if (char === ">") {
      markers += 1;
      index += 1;
    } else {
      const marker = LIST_MARKER.exec(line.slice(index, index + 11));
      if (!marker) break;
      markers += 1;
      index += marker[0].length;
    }
    if (markers + Math.floor(columns / 2) > SCENARIO_LIMITS.blockDepth) break;
  }
  return markers + Math.floor(columns / 2);
}

/** Characters that open or close inline constructs, whose pairing costs grow with their square. */
const isInlineDelimiter = (code: number) =>
  code === 42 || code === 95 || code === 126 || code === 96 || code === 91 || code === 93 || code === 60; // * _ ~ ` [ ] <

/**
 * A linear pre-scan that keeps hostile Markdown from reaching the parser's superlinear paths. It
 * refuses a file over its line cap, container nesting past `blockDepth`, too many inline
 * delimiters in one block (a run of non-blank lines), too many table rows or columns, and anything
 * that overdraws the package budget for lines, delimiter work, table work or autolink candidates.
 * Returns the offending body line, or null when the text is safe to parse.
 */
export function markdownCostIssue(text: string, budget: MarkdownBudget): { line: number; detail: string } | null {
  const lines = text.split("\n");
  if (lines.length > SCENARIO_LIMITS.markdownFileLines) return { line: SCENARIO_LIMITS.markdownFileLines + 1, detail: "lines" };
  budget.lines -= lines.length;
  if (budget.lines < 0) return { line: 1, detail: "lines-budget" };
  let blockStart = 0;
  let delimiters = 0;
  let pipeLines = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === "") {
      blockStart = index + 1;
      delimiters = 0;
      continue;
    }
    if (containerDepth(line) > SCENARIO_LIMITS.blockDepth) return { line: index + 1, detail: "nesting" };
    budget.autolinks -= line.split("@").length - 1 + line.split("www.").length - 1 + line.split("://").length - 1;
    if (budget.autolinks < 0) return { line: index + 1, detail: "autolink-budget" };
    const pipes = line.split("|").length - 1;
    if (pipes > SCENARIO_LIMITS.pipesPerLine) return { line: index + 1, detail: "table-columns" };
    if (pipes > 0) {
      budget.tables -= 2 * pipeLines + 1;
      pipeLines += 1;
      if (pipeLines > SCENARIO_LIMITS.tableLinesPerFile) return { line: index + 1, detail: "table-rows" };
      if (budget.tables < 0) return { line: index + 1, detail: "table-budget" };
    }
    for (let at = 0; at < line.length; at += 1) {
      if (!isInlineDelimiter(line.charCodeAt(at))) continue;
      budget.work -= 2 * delimiters + 1;
      delimiters += 1;
      if (delimiters > SCENARIO_LIMITS.inlineDelimitersPerBlock) return { line: blockStart + 1, detail: "inline-delimiters" };
      if (budget.work < 0) return { line: blockStart + 1, detail: "inline-delimiter-budget" };
    }
  }
  return null;
}

/** Parses a body after the cost pre-scan; a refusal or a parser failure is reported, never thrown. */
export function parseMarkdownGuarded(text: string, context: MarkdownContext, budget: MarkdownBudget): Root | null {
  const cost = markdownCostIssue(text, budget);
  if (cost) {
    context.report("limit", cost.line + context.lineOffset, cost.detail);
    return null;
  }
  try {
    return parseMarkdown(text);
  } catch {
    context.report("parse-failed", undefined, "markdown");
    return null;
  }
}

export const lineOf = (node: Nodes, context: MarkdownContext) =>
  node.position ? node.position.start.line + context.lineOffset : undefined;

function plainText(node: Nodes): string {
  if ("value" in node && typeof node.value === "string") return node.value;
  if ("children" in node) return (node.children as Nodes[]).map(plainText).join("");
  return "";
}

const CALLOUT = /^\[!([A-Za-z-]+)\][ \t]*([^\n]*)(?:\n|$)/;

function linkTarget(url: string, node: Nodes, context: MarkdownContext, children: Block[]): Block | null {
  const line = lineOf(node, context);
  if (url.startsWith("#") && context.mode === "hook") {
    // A hook stands alone: there is nothing in a seed pack for an anchor to point at.
    context.report("unsafe-link", line, url.slice(0, 80));
    return null;
  }
  if (url.startsWith("#")) {
    // `#<scene-id>`, `#npc:<id>` or `#location:<id>`.
    const fragment = url.slice(1);
    const colon = fragment.indexOf(":");
    const prefix = fragment.slice(0, colon);
    const kind = colon === -1 ? "scene" : prefix === "npc" || prefix === "location" ? prefix : null;
    const rest = fragment.slice(colon + 1);
    const pattern = kind === "scene" ? SCENE_ID_PATTERN : ID_PATTERN;
    if (!kind || !pattern.test(rest)) {
      context.report("unknown-ref", line, url);
      return null;
    }
    context.refs.push({ kind, id: rest, line });
    return { type: "link", target: { kind, id: rest }, children };
  }
  if (isSafeExternalUrl(url)) return { type: "external", url: new URL(url).href, children };
  // A bare address GFM linked on its own (www.…, an email, http://…) stays plain text.
  const label = children.length === 1 && children[0].type === "text" ? children[0].value : null;
  if (label !== null && [url, url.replace(/^mailto:/, ""), url.replace(/^http:\/\//, "")].includes(label)) {
    return { type: "text", value: label };
  }
  context.report("unsafe-link", line, url.slice(0, 80));
  return null;
}

export function inline(nodes: PhrasingContent[], context: MarkdownContext, depth: number): Block[] {
  const out: Block[] = [];
  for (const node of nodes) {
    const converted = inlineNode(node, context, depth);
    if (converted) out.push(converted);
  }
  return out;
}

function inlineNode(node: PhrasingContent, context: MarkdownContext, depth: number): Block | null {
  const line = lineOf(node, context);
  if (depth > SCENARIO_LIMITS.blockDepth) {
    context.report("limit", line, "nesting");
    return null;
  }
  if (context.mode === "hook" && (node.type === "inlineCode" || node.type === "image")) {
    context.report("unsupported-markup", line, node.type);
    return null;
  }
  switch (node.type) {
    case "text":
      return { type: "text", value: node.value };
    case "inlineCode":
      return { type: "code", value: node.value };
    case "break":
      return { type: "break" };
    case "strong":
    case "emphasis":
      return { type: node.type, children: inline(node.children, context, depth + 1) };
    case "link":
      return linkTarget(node.url, node, context, inline(node.children, context, depth + 1));
    case "image": {
      const name = node.url.startsWith("images/") ? node.url.slice("images/".length) : null;
      if (!name || !IMAGE_NAME_PATTERN.test(name)) {
        context.report("unsafe-link", line, node.url.slice(0, 80));
        return null;
      }
      context.refs.push({ kind: "image", id: name, line });
      return { type: "image", name, alt: node.alt ?? "" };
    }
    case "html":
      context.report("html", line);
      return null;
    default:
      context.report("unsupported-markup", line, node.type);
      return null;
  }
}

function paragraph(node: Paragraph, context: MarkdownContext, depth: number): Block {
  return { type: "paragraph", children: inline(node.children, context, depth + 1) };
}

function blockquote(node: Blockquote, context: MarkdownContext, depth: number): Block | null {
  const [first, ...rest] = node.children;
  const lead = first?.type === "paragraph" && first.children[0]?.type === "text" ? first.children[0] : null;
  const marker = lead ? CALLOUT.exec(lead.value) : null;
  if (!first || !lead || !marker) return { type: "blockquote", children: flow(node.children, context, depth + 1) };
  const kind = marker[1].toLowerCase();
  if (!(CALLOUT_KINDS as readonly string[]).includes(kind)) {
    context.report("unknown-callout", lineOf(node, context), kind);
    return null;
  }
  const remainder = lead.value.slice(marker[0].length);
  const firstChildren = [...(remainder ? [{ ...lead, value: remainder }] : []), ...(first as Paragraph).children.slice(1)];
  const body = [...(firstChildren.length ? [{ ...(first as Paragraph), children: firstChildren }] : []), ...rest];
  const title = marker[2].trim();
  return {
    type: "callout",
    kind: kind as CalloutKind,
    ...(title ? { title } : {}),
    children: flow(body, context, depth + 1),
  };
}

function list(node: List, context: MarkdownContext, depth: number): Block | null {
  if (node.children.some((item) => typeof item.checked === "boolean")) {
    context.report("unsupported-markup", lineOf(node, context), "taskList");
    return null;
  }
  return {
    type: "list",
    ordered: !!node.ordered,
    start: node.start ?? 1,
    children: node.children.map((item) => ({ type: "listItem", children: flow(item.children, context, depth + 2) })),
  };
}

function table(node: Table, context: MarkdownContext, depth: number): Block {
  return {
    type: "table",
    align: (node.align ?? []).map((value) => value ?? null),
    children: node.children.map((row) => ({
      type: "tableRow",
      children: row.children.map((cell) => ({ type: "tableCell", children: inline(cell.children, context, depth + 3) })),
    })),
  };
}

function card(node: Code, context: MarkdownContext): Block | null {
  const line = lineOf(node, context);
  const id = (node.meta ?? "").trim();
  if (node.value.trim()) context.report("card-body", line, id);
  if (!ID_PATTERN.test(id)) {
    context.report("unknown-ref", line, `${node.lang} ${id}`.trim());
    return null;
  }
  const kind = node.lang === "npc" ? "npc" : "location";
  context.refs.push({ kind, id, line });
  return kind === "npc" ? { type: "npcCard", id } : { type: "locationCard", id };
}

function flowNode(node: RootContent, context: MarkdownContext, depth: number): Block | null {
  const line = lineOf(node, context);
  if (depth > SCENARIO_LIMITS.blockDepth) {
    context.report("limit", line, "nesting");
    return null;
  }
  if (context.mode === "hook" && node.type !== "paragraph" && node.type !== "list") {
    const detail = node.type === "code" ? `fence:${node.lang ?? ""}` : node.type;
    context.report(node.type === "html" ? "html" : "unsupported-markup", line, node.type === "html" ? undefined : detail);
    return null;
  }
  switch (node.type) {
    case "paragraph":
      return paragraph(node, context, depth);
    case "thematicBreak":
      return { type: "thematicBreak" };
    case "blockquote":
      return blockquote(node, context, depth);
    case "list":
      return list(node, context, depth);
    case "table":
      return table(node, context, depth);
    case "html":
      context.report("html", line);
      return null;
    case "heading":
      // Chapter headings are split off by `convertChapter`; any heading that gets here is misplaced.
      context.report("heading-level", line, `h${node.depth}`);
      return null;
    case "code":
      if (context.mode === "chapter" && (node.lang === "npc" || node.lang === "location")) return card(node, context);
      context.report(node.lang === "scene" ? "scene-block" : "unsupported-markup", line, `fence:${node.lang ?? ""}`);
      return null;
    default:
      context.report("unsupported-markup", line, node.type);
      return null;
  }
}

export function flow(nodes: RootContent[], context: MarkdownContext, depth = 1): Block[] {
  const out: Block[] = [];
  for (const node of nodes) {
    const converted = flowNode(node, context, depth);
    if (converted) out.push(converted);
  }
  return out;
}

const sceneMetaSchema = z.strictObject({
  id: idSchema,
  location: idSchema.optional(),
  npcs: z.array(idSchema).max(SCENARIO_LIMITS.npcs).optional(),
  sceneBoard: idSchema.optional(),
  materials: z.array(idSchema).min(1).max(SCENARIO_LIMITS.inventory).optional(),
});

function sceneMeta(node: Code, context: MarkdownContext): SceneMeta | null {
  const line = lineOf(node, context);
  const yaml = parseYaml(node.value);
  if (!yaml.ok) {
    context.report(yaml.code, line, yaml.detail);
    return null;
  }
  const parsed = sceneMetaSchema.safeParse(yaml.value);
  if (!parsed.success) {
    context.report("scene-block", line, parsed.error.issues[0]?.path.join(".") || "invalid");
    return null;
  }
  const meta = { ...parsed.data, npcs: parsed.data.npcs ?? [] };
  if (meta.location) context.refs.push({ kind: "location", id: meta.location, line });
  for (const npc of meta.npcs) context.refs.push({ kind: "npc", id: npc, line });
  if (meta.sceneBoard) context.refs.push({ kind: "sceneBoard", id: meta.sceneBoard, line });
  return meta;
}

/**
 * Splits a chapter body into its intro and scenes. Every `##` starts a scene, `###` and `####` are
 * subsections, and a heading may not skip a level below the chapter's own (implied `#`) title.
 */
export function convertChapter(root: Root, context: MarkdownContext): DraftChapter {
  const chapter: DraftChapter = { intro: [], scenes: [] };
  let pending: RootContent[] = [];
  let scene: DraftScene | null = null;
  let level = 1;
  const flush = () => {
    const blocks = flow(pending, context);
    if (scene) scene.blocks.push(...blocks);
    else chapter.intro.push(...blocks);
    pending = [];
  };
  const children = root.children;
  for (let index = 0; index < children.length; index += 1) {
    const node = children[index];
    if (node.type !== "heading") {
      pending.push(node);
      continue;
    }
    const line = lineOf(node, context);
    if (node.depth < 2 || node.depth > 4) {
      context.report("heading-level", line, `h${node.depth}`);
      continue;
    }
    if (node.depth > level + 1) {
      context.report("heading-skip", line, `h${level} → h${node.depth}`);
      continue;
    }
    level = node.depth;
    const titleBlocks = inline((node as Heading).children, context, 2);
    if (node.depth === 2) {
      flush();
      const next = children[index + 1];
      const meta = next?.type === "code" && next.lang === "scene" ? sceneMeta(next, context) : null;
      if (next?.type === "code" && next.lang === "scene") index += 1;
      scene = { title: plainText(node).trim(), line, meta, blocks: [] };
      chapter.scenes.push(scene);
      continue;
    }
    flush();
    const heading: Block = { type: "heading", depth: node.depth as 3 | 4, children: titleBlocks };
    if (scene) scene.blocks.push(heading);
    else chapter.intro.push(heading);
  }
  flush();
  return chapter;
}

/** An NPC stat block or a location description: flow blocks without headings or cards. */
export function convertCard(root: Root, context: MarkdownContext): Block[] {
  return flow(root.children, context);
}
