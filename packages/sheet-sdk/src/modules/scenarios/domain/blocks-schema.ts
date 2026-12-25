/**
 * The strict schema of `skald/scenario/v1`. The compiler's output passes it by construction; the
 * reader runs it again on every read, so a payload written past the upload route (by an admin, a
 * seed or a bug) still cannot inject markup, unsafe URLs or dangling references.
 */
import { z } from "zod";
import { LIBRARY_LOCALES } from "@skald/sheet-sdk/modules/library/licensing";
import {
  CALLOUT_KINDS,
  NPC_ROLES,
  SCENARIO_LIMITS,
  SCENARIO_SCHEMA,
  type Block,
  type ScenarioDocument,
  type ScenarioLocaleText,
} from "./document";
import { importDiagnostics, importFields, importIssues } from "./import-package";
import { CLUE_GROUP_PATTERN, mysteryIssues, SCENARIO_CLUE_ICONS, SCENARIO_MYSTERY_LIMITS } from "./mysteries/document";
import { storedPromotion } from "./promotion/schema";
import { exceedsDepth, hasProtoKey, idSchema, imageNameSchema, isNormalizedExternalUrl, ownFields, scenarioImageSchema } from "./schema-values";

export { exceedsDepth, hasProtoKey, idSchema, ID_PATTERN, IMAGE_NAME_PATTERN, isNormalizedExternalUrl, isSafeExternalUrl } from "./schema-values";
/** Authored scene ids, or `<chapter>.<n>` for a scene without a `scene` block. */
export const SCENE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[1-9][0-9]*)?$/;

const sceneIdSchema = z.string().max(80).regex(SCENE_ID_PATTERN);
const text = (max: number) => z.string().max(max);

const block: z.ZodType<Block> = z.lazy(() => {
  const children = z.array(block).max(5000);
  return z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("text"), value: text(100_000) }),
    z.strictObject({ type: z.literal("code"), value: text(10_000) }),
    z.strictObject({ type: z.literal("break") }),
    z.strictObject({ type: z.literal("thematicBreak") }),
    z.strictObject({ type: z.literal("strong"), children }),
    z.strictObject({ type: z.literal("emphasis"), children }),
    z.strictObject({ type: z.literal("paragraph"), children }),
    z.strictObject({ type: z.literal("heading"), depth: z.union([z.literal(3), z.literal(4)]), children }),
    z.strictObject({ type: z.literal("list"), ordered: z.boolean(), start: z.number().int().min(0).max(1_000_000), children }),
    z.strictObject({ type: z.literal("listItem"), children }),
    z.strictObject({ type: z.literal("table"), align: z.array(z.enum(["left", "right", "center"]).nullable()).max(64), children }),
    z.strictObject({ type: z.literal("tableRow"), children }),
    z.strictObject({ type: z.literal("tableCell"), children }),
    z.strictObject({ type: z.literal("blockquote"), children }),
    z.strictObject({ type: z.literal("callout"), kind: z.enum(CALLOUT_KINDS), title: text(200).optional(), children }),
    z.strictObject({
      type: z.literal("link"),
      target: z.strictObject({ kind: z.enum(["scene", "npc", "location"]), id: sceneIdSchema }),
      children,
    }),
    z.strictObject({ type: z.literal("external"), url: z.string().refine(isNormalizedExternalUrl, "unsafe url"), children }),
    z.strictObject({ type: z.literal("image"), name: imageNameSchema, alt: text(500) }),
    z.strictObject({ type: z.literal("npcCard"), id: idSchema }),
    z.strictObject({ type: z.literal("locationCard"), id: idSchema }),
  ]) as z.ZodType<Block>;
});
const blocks = z.array(block).max(20_000);
/** A block list as the reader accepts it, for documents that carry scenario text (a mystery pack). */
export const scenarioBlocksSchema = blocks;

const scene = ownFields(z.strictObject({
  id: sceneIdSchema,
  title: text(200),
  location: idSchema.optional(),
  npcs: z.array(idSchema).max(SCENARIO_LIMITS.npcs),
  sceneBoard: idSchema.optional(),
  materials: z.array(idSchema).min(1).max(SCENARIO_LIMITS.inventory).optional(),
  blocks,
}));

const complexity = z.number().int().min(0).max(SCENARIO_MYSTERY_LIMITS.complexity);
/** ADR 0026: what every locale of a mystery shares, and one locale's text of it. */
const mysteryShape = z.strictObject({
  id: idSchema,
  complexity: complexity.nullable(),
  questions: z.array(z.strictObject({ key: idSchema, complexity })).max(SCENARIO_MYSTERY_LIMITS.questions),
  clues: z.array(z.strictObject({
    key: idSchema,
    group: z.string().regex(CLUE_GROUP_PATTERN),
    icon: z.enum(SCENARIO_CLUE_ICONS).optional(),
    image: imageNameSchema.optional(),
  })).max(SCENARIO_MYSTERY_LIMITS.clues),
});
const mysteryText = z.strictObject({
  title: z.string().min(1).max(SCENARIO_MYSTERY_LIMITS.title),
  questions: z.record(idSchema, z.string().min(1).max(SCENARIO_MYSTERY_LIMITS.questionTitle)),
  clues: z.record(idSchema, z.strictObject({
    title: z.string().min(1).max(SCENARIO_MYSTERY_LIMITS.clueTitle),
    detail: text(SCENARIO_MYSTERY_LIMITS.detail).optional(),
  })),
  blocks,
});

const localeText = z.strictObject({
  title: z.string().min(1).max(120),
  summary: text(1000),
  credits: z.array(text(300)).max(50),
  chapters: z.array(z.strictObject({ id: idSchema, title: text(200), intro: blocks, scenes: z.array(scene).max(SCENARIO_LIMITS.scenes) }))
    .min(1).max(SCENARIO_LIMITS.chapters),
  npcs: z.record(idSchema, z.strictObject({
    name: z.string().min(1).max(120),
    role: z.enum(NPC_ROLES),
    summary: text(500).optional(),
    statBlock: blocks,
  })),
  locations: z.record(idSchema, z.strictObject({ name: z.string().min(1).max(120), image: imageNameSchema.optional(), blocks })),
  mysteries: z.record(idSchema, mysteryText).optional(),
});

const documentShape = ownFields(z.strictObject({
  schema: z.literal(SCENARIO_SCHEMA),
  system: idSchema.nullable(),
  defaultLocale: z.enum(LIBRARY_LOCALES),
  locales: z.partialRecord(z.enum(LIBRARY_LOCALES), localeText),
  sheets: z.record(idSchema, z.strictObject({
    system: idSchema,
    data: z.record(z.string(), z.json())
      .refine((data) => JSON.stringify(data).length <= SCENARIO_LIMITS.sheetBytes, "sheet too large")
      .refine((data) => !hasProtoKey(data), "__proto__ key"),
  })),
  sceneBoards: z.record(idSchema, z.json()),
  images: z.record(imageNameSchema, scenarioImageSchema).refine((images) => Object.keys(images).length <= SCENARIO_LIMITS.images, "too many images"),
  mysteries: z.array(mysteryShape).max(SCENARIO_MYSTERY_LIMITS.mysteries).optional(),
  ...importFields,
  promotion: storedPromotion.optional(),
}));

/** Every reference a locale's blocks make, checked against what the document defines. */
function referenceIssues(document: ScenarioDocument, locale: string, value: ScenarioLocaleText): string[] {
  const issues: string[] = [];
  const scenes = new Set(value.chapters.flatMap((chapter) => chapter.scenes.map(({ id }) => id)));
  const has = (record: Record<string, unknown>, id: string) => Object.hasOwn(record, id);
  const visit = (nodes: Block[], where: string, depth: number) => {
    for (const node of nodes) {
      if (depth > SCENARIO_LIMITS.blockDepth) {
        issues.push(`${where}: nested too deep`);
        return;
      }
      if (node.type === "npcCard" && !has(value.npcs, node.id)) issues.push(`${where}: unknown npc ${node.id}`);
      if (node.type === "locationCard" && !has(value.locations, node.id)) issues.push(`${where}: unknown location ${node.id}`);
      if (node.type === "image" && !has(document.images, node.name)) issues.push(`${where}: unknown image ${node.name}`);
      if (node.type === "link") {
        const known = node.target.kind === "scene" ? scenes.has(node.target.id)
          : node.target.kind === "npc" ? has(value.npcs, node.target.id) : has(value.locations, node.target.id);
        if (!known) issues.push(`${where}: unknown ${node.target.kind} ${node.target.id}`);
      }
      if ("children" in node) visit(node.children, where, depth + 1);
    }
  };
  for (const chapter of value.chapters) {
    visit(chapter.intro, `${locale}/${chapter.id}`, 1);
    for (const item of chapter.scenes) {
      const where = `${locale}/${chapter.id}/${item.id}`;
      visit(item.blocks, where, 1);
      if (item.location && !has(value.locations, item.location)) issues.push(`${where}: unknown location ${item.location}`);
      for (const npc of item.npcs) if (!has(value.npcs, npc)) issues.push(`${where}: unknown npc ${npc}`);
      if (item.sceneBoard && !has(document.sceneBoards, item.sceneBoard)) issues.push(`${where}: unknown scene board ${item.sceneBoard}`);
    }
  }
  for (const [id, npc] of Object.entries(value.npcs)) visit(npc.statBlock, `${locale}/npc:${id}`, 1);
  for (const [id, location] of Object.entries(value.locations)) {
    visit(location.blocks, `${locale}/location:${id}`, 1);
    if (location.image && !has(document.images, location.image)) issues.push(`${locale}/location:${id}: unknown image ${location.image}`);
  }
  for (const id of Object.keys(document.sheets)) if (!has(value.npcs, id)) issues.push(`${locale}: sheet for unknown npc ${id}`);
  for (const [id, mystery] of Object.entries(value.mysteries ?? {})) visit(mystery.blocks, `${locale}/mystery:${id}`, 1);
  return issues;
}

export type ParseScenarioResult = { ok: true; document: ScenarioDocument } | { ok: false; issues: string[] };

/** Supply the trusted version licence when available to recheck inherited seed derivations. */
export function parseScenarioDocument(raw: unknown, versionLicence?: string | null): ParseScenarioResult {
  if (exceedsDepth(raw, SCENARIO_LIMITS.blockDepth * 2 + 40)) return { ok: false, issues: ["nested too deep"] };
  if (hasProtoKey(raw)) return { ok: false, issues: ["__proto__ key"] };
  let parsed: ReturnType<typeof documentShape.safeParse>;
  try {
    // Per-item limits cannot bound the aggregate of many localized handouts and the nested pack.
    if (raw && typeof raw === "object" && ("inventory" in raw || "newTable" in raw || "seedPack" in raw)) {
      if (new TextEncoder().encode(JSON.stringify(raw)).length > SCENARIO_LIMITS.payloadBytes) {
        return { ok: false, issues: ["payload too large"] };
      }
    }
    parsed = documentShape.safeParse(raw);
  } catch {
    return { ok: false, issues: ["unreadable"] };
  }
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.slice(0, 20).map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
  }
  const document = parsed.data as ScenarioDocument;
  const issues: string[] = [];
  const locales = Object.entries(document.locales) as [string, ScenarioLocaleText][];
  if (locales.length === 0) issues.push("no locale");
  if (!document.locales[document.defaultLocale]) issues.push(`default locale ${document.defaultLocale} missing`);
  for (const [locale, value] of locales) issues.push(...referenceIssues(document, locale, value));
  issues.push(...mysteryIssues(document));
  // Keep the reader's existing 20-message ceiling, reserving the final slot for an omitted count.
  const diagnostics = importDiagnostics(Math.max(0, 19 - issues.length));
  for (const { code, detail } of importIssues(document, versionLicence, diagnostics)) issues.push(`${code}: ${detail}`);
  return issues.length ? { ok: false, issues: issues.slice(0, 20) } : { ok: true, document };
}
