/**
 * The compiled scenario (`skald/scenario/v1`), stored as a Library Version's payload (ADR 0017,
 * plan §3). Text is a closed block tree with no markup: the reader re-parses it with
 * `blocks-schema.ts` and refuses anything else.
 */
import type { LibraryLocale } from "@skald/sheet-sdk/modules/library/licensing";
import type { ScenarioImportItem, ScenarioNewTable, ScenarioSeedPack } from "./import-package";
import type { ScenarioPromotion } from "./promotion/schema";
import type { ScenarioMysteryShape, ScenarioMysteryText } from "./mysteries/document";

export const SCENARIO_SCHEMA = "skald/scenario/v1";
export const SCENARIO_SOURCE_SCHEMA = "skald/scenario-src/v1";

/**
 * The licence of a package its host does not redistribute. A package may name it only when
 * compiled with `privateExtension`; a Library upload, a built-in and anything exported are refused.
 */
export const PRIVATE_EXTENSION_LICENCE = "all-rights-reserved";

export const SCENARIO_LIMITS = {
  chapters: 60,
  /** Scenes per locale. */
  scenes: 400,
  npcs: 300,
  locations: 300,
  inventory: 500,
  // The offline SDK exports Systems, not Table Turns. Checked against TURN_LIMITS in gm-materials.test.ts.
  participants: 40,
  participantCount: 99,
  participantName: 60,
  encounterName: 80,
  gmNote: 500,
  // The table map's own limits, checked against MAP_LIMITS in gm-materials.test.ts.
  mapMarkers: 200,
  markerLabel: 60,
  markerNote: 500,
  deckCards: 200,
  cardTitle: 120,
  materialText: 2000,
  // rollTableProblems enumerates every face and scans every row. Allow percentile tables, not unbounded work.
  rollFaces: 100,
  rollRows: 100,
  /** Text files of the source package together, in UTF-8 bytes. */
  sourceBytes: 1.5 * 1024 * 1024,
  /** The compiled document as JSON, in UTF-8 bytes. */
  payloadBytes: 1.5 * 1024 * 1024,
  images: 20,
  imageBytes: 2 * 1024 * 1024,
  sheetBytes: 64 * 1024,
  /** One text file of the source package, in UTF-8 bytes. */
  textFileBytes: 256 * 1024,
  /** Block nesting depth the reader accepts; the compiler's pre-scan also caps Markdown container nesting here. */
  blockDepth: 32,
  /** Markdown lines in one file, and across the package. */
  markdownFileLines: 5000,
  markdownLines: 40_000,
  /** Lines with a `|` in one Markdown file, `|` in one line, and the package's table work (sum of per-file pipe lines squared). */
  tableLinesPerFile: 1000,
  pipesPerLine: 100,
  tableWork: 4_000_000,
  /** Possible GFM autolinks (`@`, `www.`, `://`) across the package. */
  autolinkCandidates: 10_000,
  /** Inline delimiters (`* _ ~ \` [ ] <`) in one Markdown block, a run of non-blank lines. */
  inlineDelimitersPerBlock: 500,
  /** The package's inline delimiter work: the sum over blocks of their delimiter count squared. */
  inlineDelimiterWork: 4_000_000,
  /** JSON nesting depth of a sheet patch. */
  sheetDepth: 32,
  zipEntries: 500,
  zipUncompressedBytes: 25 * 1024 * 1024,
} as const;

export const CALLOUT_KINDS = ["observation", "action", "stress", "gm", "sidebar"] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];

export const NPC_ROLES = ["npc", "pregen", "creature"] as const;
export type NpcRole = (typeof NPC_ROLES)[number];

export type ImageMime = "image/png" | "image/jpeg" | "image/webp";

/** A link inside the scenario: `#<scene-id>`, `#npc:<id>` or `#location:<id>` in the source. */
export interface LinkTarget {
  kind: "scene" | "npc" | "location";
  id: string;
}

export interface TextBlock { type: "text"; value: string }
export interface CodeBlock { type: "code"; value: string }
export interface BreakBlock { type: "break" }
export interface ThematicBreakBlock { type: "thematicBreak" }
export interface StrongBlock { type: "strong"; children: Block[] }
export interface EmphasisBlock { type: "emphasis"; children: Block[] }
export interface ParagraphBlock { type: "paragraph"; children: Block[] }
export interface HeadingBlock { type: "heading"; depth: 3 | 4; children: Block[] }
export interface ListBlock { type: "list"; ordered: boolean; start: number; children: Block[] }
export interface ListItemBlock { type: "listItem"; children: Block[] }
export interface TableBlock { type: "table"; align: ("left" | "right" | "center" | null)[]; children: Block[] }
export interface TableRowBlock { type: "tableRow"; children: Block[] }
export interface TableCellBlock { type: "tableCell"; children: Block[] }
export interface BlockquoteBlock { type: "blockquote"; children: Block[] }
export interface CalloutBlock { type: "callout"; kind: CalloutKind; title?: string; children: Block[] }
export interface LinkBlock { type: "link"; target: LinkTarget; children: Block[] }
export interface ExternalBlock { type: "external"; url: string; children: Block[] }
/** `name` keys `ScenarioDocument.images`. */
export interface ImageBlock { type: "image"; name: string; alt: string }
export interface NpcCardBlock { type: "npcCard"; id: string }
export interface LocationCardBlock { type: "locationCard"; id: string }

export type Block =
  | TextBlock
  | CodeBlock
  | BreakBlock
  | ThematicBreakBlock
  | StrongBlock
  | EmphasisBlock
  | ParagraphBlock
  | HeadingBlock
  | ListBlock
  | ListItemBlock
  | TableBlock
  | TableRowBlock
  | TableCellBlock
  | BlockquoteBlock
  | CalloutBlock
  | LinkBlock
  | ExternalBlock
  | ImageBlock
  | NpcCardBlock
  | LocationCardBlock;

export interface ScenarioScene {
  id: string;
  title: string;
  location?: string;
  npcs: string[];
  sceneBoard?: string;
  /** Ordered encounter, deck and roll-table inventory keys. GM only. */
  materials?: string[];
  blocks: Block[];
}

export interface ScenarioChapter {
  id: string;
  title: string;
  intro: Block[];
  scenes: ScenarioScene[];
}

export interface ScenarioNpc {
  name: string;
  role: NpcRole;
  summary?: string;
  statBlock: Block[];
}

export interface ScenarioLocation {
  name: string;
  /** Key of `ScenarioDocument.images`. */
  image?: string;
  blocks: Block[];
}

export interface ScenarioLocaleText {
  title: string;
  summary: string;
  /** Credit lines such as translators, shown with the attribution. */
  credits: string[];
  chapters: ScenarioChapter[];
  npcs: Record<string, ScenarioNpc>;
  locations: Record<string, ScenarioLocation>;
  /** Mystery id → this locale's text (ADR 0026); absent from a scenario without mysteries. */
  mysteries?: Record<string, ScenarioMysteryText>;
}

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

/** One NPC's character data patch for one system, merged over that system's defaults. */
export interface ScenarioSheet {
  system: string;
  data: JsonObject;
}

export interface ScenarioImage {
  /** `<sha256>.<ext>`, relative to the item's folder in the `library-assets` bucket. */
  assetPath: string;
  width: number;
  height: number;
}

export interface ScenarioDocument {
  schema: typeof SCENARIO_SCHEMA;
  system: string | null;
  defaultLocale: LibraryLocale;
  locales: Partial<Record<LibraryLocale, ScenarioLocaleText>>;
  sheets: Record<string, ScenarioSheet>;
  /** Scene board presets by name; each is checked by its system's provider at compile time. */
  sceneBoards: Record<string, unknown>;
  images: Record<string, ScenarioImage>;
  /** The mysteries every locale shares, in `scenario.yaml` order (ADR 0026); absent without any. */
  mysteries?: ScenarioMysteryShape[];
  /** Explicit GM imports only, in author order. Card sheet ids also key the localized NPC text. */
  inventory?: ScenarioImportItem[];
  /** Never applied when importing into or updating an existing table. */
  newTable?: ScenarioNewTable;
  /** Absent: the host's registered system compatibility applies. */
  compatibility?: "native-only";
  /** Nested GM material with its own attribution, not a separately published Library item. */
  seedPack?: ScenarioSeedPack;
  /** Written by the author to be public. Readers of the scenario never get it: `withoutScenarioPromotion`. */
  promotion?: ScenarioPromotion;
}

/** The record of a package image, which is in the scenario's table, the promotion's list or both. */
export function scenarioImage({ images, promotion }: ScenarioDocument, name: string): ScenarioImage | undefined {
  if (Object.hasOwn(images, name)) return images[name];
  return promotion?.images[`images/${name}`];
}

/** Illustrations in the reading text only. Import assets, including deck cards, belong to the GM inventory. */
export function scenarioReaderImageNames({ locales, mysteries }: ScenarioDocument) {
  const names = new Set<string>();
  function visit(blocks: Block[]) {
    for (const block of blocks) {
      if (block.type === "image") names.add(block.name);
      if ("children" in block) visit(block.children);
    }
  }
  for (const mystery of mysteries ?? []) {
    for (const clue of mystery.clues) if (clue.image) names.add(clue.image);
  }
  for (const text of Object.values(locales)) {
    for (const chapter of text.chapters) {
      visit(chapter.intro);
      for (const scene of chapter.scenes) visit(scene.blocks);
    }
    for (const npc of Object.values(text.npcs)) visit(npc.statBlock);
    for (const location of Object.values(text.locations)) {
      visit(location.blocks);
      if (location.image) names.add(location.image);
    }
    for (const mystery of Object.values(text.mysteries ?? {})) visit(mystery.blocks);
  }
  return names;
}

export type ScenarioIssueCode =
  | "manifest-invalid"
  | "yaml-invalid"
  | "yaml-alias"
  | "frontmatter-invalid"
  | "text-encoding"
  | "path-invalid"
  | "unknown-file"
  | "missing-file"
  | "chapter-order"
  | "html"
  | "unsupported-markup"
  | "unsafe-link"
  | "unknown-ref"
  | "duplicate-id"
  | "heading-level"
  | "heading-skip"
  | "scene-block"
  | "scene-id-missing"
  | "unknown-callout"
  | "card-body"
  | "locale-mismatch"
  | "licence"
  | "image-invalid"
  | "image-too-large"
  | "unused-image"
  | "sheet-invalid"
  | "sheet-system-mismatch"
  | "scene-board-unsupported"
  | "roll-table-invalid"
  | "promotion-css"
  | "promotion-image"
  | "issues-omitted"
  | "scene-board-invalid"
  | "scene-board-system-mismatch"
  | "limit"
  | "source-too-large"
  | "payload-too-large"
  | "parse-failed"
  | "zip-invalid"
  | "zip-unsupported"
  | "zip-path"
  | "zip-symlink"
  | "zip-duplicate"
  | "zip-entries"
  | "zip-too-large"
  | "unknown-tag-category"
  | "unknown-tag"
  | "seed-order"
  | "hook-empty"
  | "hook-too-long";

export interface ScenarioIssue {
  severity: "error" | "warning";
  code: ScenarioIssueCode;
  /** Package-relative path, or "" for the package as a whole. */
  path: string;
  /** 1-based line in the file, when known. */
  line?: number;
  /** A short machine-oriented detail, such as the offending id or licence refusal. */
  detail?: string;
}
