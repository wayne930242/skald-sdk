/**
 * Writes `schemas/scenario.schema.json`: what `scenario.yaml` may hold, for an editor's hints. It is made from the
 * schema the scenario check uses, so the two cannot disagree; the check also knows rules a JSON Schema cannot say.
 *
 *   bun run schema:scenario            write it
 *   bun run schema:scenario --check    fail if it is out of date
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { scenarioManifestSchema } from "@skald/sheet-sdk/modules/scenarios/domain/source";

type Json = Record<string, unknown>;
type Node = Json & { properties?: Record<string, Node>; items?: Node | Node[]; oneOf?: Node[]; additionalProperties?: unknown; propertyNames?: { enum?: string[] } };

/** By field, wherever it stands; `kind.field` where a kind of inventory entry needs words of its own. */
const HELP: Record<string, string> = {
  schema: "Always skald/scenario-src/v1.",
  key: "Its ID: lowercase letters, digits and single hyphens.",
  system: "The game this is written for, such as coc7e. Leave it out if the scenario fits any game.",
  defaultLocale: "The language you wrote first.",
  locales: "The text in each language.",
  title: "The name players and GMs see.",
  summary: "What a GM reads before choosing this scenario.",
  chapters: "Chapter IDs in reading order. Each has a file such as en/chapters/01-arrival.md.",
  licence: "What others may do with your work.",
  derivedFrom: "The work this one adapts or translates.",
  credits: "One line for each writer, artist and source.",
  mysteries: "Case IDs in order. Each has a file such as en/mysteries/dark-lamp.md.",
  inventory: "What a GM can bring to the table: characters, handouts, maps, encounters, decks and roll tables.",
  newTable: "How a new table starts when it is made from this scenario.",
  compatibility: "native-only: do not offer this scenario to compatible systems.",
  promotion: "The public introduction. Players read it: no spoilers.",
  kind: "What this entry is.",
  sheet: "The ID of a file in sheets/ and of the character's own file in npcs/.",
  casting: "How a player chooses this character.",
  label: "A short name.",
  blurb: "One or two sentences for the player who may choose this character.",
  image: "A picture in this folder, such as images/harbour.webp.",
  citations: "Where in a book this comes from. Shown to the GM only.",
  style: "The paper it is on. Without one, a plain page.",
  body: "The front. Players read it once the GM shares it.",
  back: "The other side, such as a translation.",
  caption: "One line under the picture, in every language or none.",
  imageWidth: "With image only. Whole percent of the page width (20–100). Defaults to 100 in the center, 40 on either side.",
  imageAlign: "With image only. Center above the text, or wrap text beside a left or right picture where space permits.",
  markers: "Places on the map. Set them on the preview page with Set places.",
  at: "Percent from the left and from the top of the picture.",
  icon: "The marker's sign. Without one, a pin.",
  visibility: "gm (the usual) or public: whether players see it from the start.",
  note: "What the marker says when it is opened.",
  mode: "How turns go.",
  publicTitle: "The name players see. Without one, they see the title.",
  gmNote: "For the GM only.",
  participants: "Who takes part. A group is one entry with a count.",
  count: "How many of them.",
  npc: "The key of an NPC in this inventory.",
  hidden: "true: players don't see them until the GM shows them.",
  cards: "The cards of the deck.",
  explanation: "The text on the card.",
  die: "What to roll: d6, d66, or dN with a number of sides.",
  rows: "The results. Together they cover every number of the die once.",
  min: "The lowest number of this row.",
  max: "The highest number of this row.",
  value: "What this result says.",
  hiddenTabs: "Table tabs that start closed.",
  genre: "The look of the table.",
  config: "The settings of a table, as Skald saves them.",
  houseRules: "Rules of this scenario, for the table's rules tab.",
  brightness: "personal: each player's own choice. light or dark: the same for everyone.",
  authors: "Who wrote the original.",
  publisher: "Who published the original.",
  url: "Where the original is, starting with https://.",
  notice: "The words the original asks you to repeat.",
  changes: "What you changed.",
  sources: "The exact files you worked from.",
  file: "The file's name.",
  sha256: "Its SHA-256.",
  seedPack: "seeds: this folder also holds adventure seeds, in seeds/.",
  book: "The book's title.",
  locator: "The page or chapter.",
  field: "What was taken from there.",
  name: "The name in the turn order.",
  id: "The card's ID.",
  sides: "How many sides the die has.",
  images: "The only pictures the introduction may use.",
  teaser: "The introduction's text.",
  subtitle: "A line under the title.",
  kicker: "A short line above the title.",
  players: "How many players.",
  duration: "How long it takes.",
  credit: "Who made this.",
  version: "The version of the original.",
  cover: "The picture at the top.",
  asset: "One of the images named in promotion.images.",
  alt: "What the picture shows, for those who can't see it.",
  theme: "The introduction's look.",
  animation: "How the introduction moves.",
  css: "A file in promotion/ with your own styles.",
  "encounter.title": "The name the GM sees.",
  "map.title": "The map's name.",
};

const convert = (schema: z.ZodType): Node => {
  const { $schema: _, ...json } = z.toJSONSchema(schema, {
    target: "draft-7", io: "input", unrepresentable: "any",
    // A value read as `unknown` first, so that its own keys can be looked at: an editor wants what comes after.
    override: ({ zodSchema, jsonSchema }) => {
      const { def } = zodSchema._zod;
      if (def.type !== "pipe") return;
      const { in: from, out } = def as unknown as { in: z.ZodType; out: z.ZodType };
      if (from._zod.def.type === "unknown") Object.assign(jsonSchema, convert(out));
    },
  }) as Node;
  return json;
};

/** Names each language as a field, so an editor offers it, and says what each field is for. */
function finish(node: Node, kind?: string): Node {
  // An editor may not read these as Unicode; the check still does.
  if (typeof node.pattern === "string" && node.pattern.includes("\\p{")) node.pattern = "^https://";
  const languages = node.propertyNames?.enum;
  if (languages && node.additionalProperties && typeof node.additionalProperties === "object") {
    const text = node.additionalProperties as Node;
    delete node.propertyNames;
    node.properties = Object.fromEntries(languages.map((language) => [language, structuredClone(text)]));
    node.additionalProperties = false;
  }
  const own = node.properties?.kind?.const;
  const within = typeof own === "string" ? own : kind;
  if (own === "handout") node.dependencies = { imageWidth: ["image"], imageAlign: ["image"] };
  // Saved from a table's settings, never written by hand.
  if (node.properties?.config) node.properties.config = { type: "object" };
  for (const [name, field] of Object.entries(node.properties ?? {})) {
    const help = HELP[`${within}.${name}`] ?? HELP[name];
    if (help && !languages) field.description = help;
    finish(field, within);
  }
  if (node.items && !Array.isArray(node.items)) finish(node.items, kind);
  for (const choice of node.oneOf ?? []) finish(choice, kind);
  return node;
}

function scenarioJsonSchema(): string {
  const manifest = finish(convert(scenarioManifestSchema));
  manifest.properties!.locales.description = "The languages this scenario is written in. Each has a folder of its own.";
  const schema = { $schema: "http://json-schema.org/draft-07/schema#", title: "Skald scenario (scenario.yaml)", ...manifest };
  return `${JSON.stringify(schema, null, 2)}\n`;
}

const file = join(import.meta.dirname, "../schemas/scenario.schema.json");
if (!process.argv.includes("--check")) writeFileSync(file, scenarioJsonSchema());
else if (readFileSync(file, "utf8") !== scenarioJsonSchema()) {
  console.error("schemas/scenario.schema.json is out of date. Run `bun run schema:scenario`.");
  process.exit(1);
}
