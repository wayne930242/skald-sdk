/**
 * Starts a folder of your own, which the previewer opens at once.
 *
 *   bun run new scenario <id> [--locale en|zh-TW] [--system coc7e]
 *   bun run new system <id> [name] [--locale en|zh-TW]
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

const root = join(import.meta.dirname, "..");
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EXAMPLE = "packages/sheet-sdk/src/scripts/system-pack/example";
const WORDS = {
  en: { title: "New scenario", summary: "One or two sentences for the GM.", chapter: "Beginning", intro: "What the GM should know before the first scene.", scene: "First scene", text: "What happens here.", credits: "Text by", system: "One sentence about this game." },
  "zh-TW": { title: "新劇本", summary: "用一兩句話告訴 GM 這是什麼故事。", chapter: "開場", intro: "第一個場景開始前，GM 要知道的事。", scene: "第一個場景", text: "這裡發生什麼事。", credits: "文字：", system: "用一句話介紹這個遊戲。" },
};

function scenario(id: string, locale: keyof typeof WORDS, system?: string): Record<string, string> {
  const words = WORDS[locale];
  return {
    "scenario.yaml": `# yaml-language-server: $schema=../../../schemas/scenario.schema.json
schema: skald/scenario-src/v1
key: "${id}"
title: { ${locale}: ${words.title} }
summary: { ${locale}: ${words.summary} }
chapters: [opening]
${system ? `system: ${system}\n` : ""}defaultLocale: ${locale}
locales: [${locale}]
licence: cc-by-4.0
credits: { ${locale}: ["${words.credits}"] }
inventory: []
`,
    [`${locale}/chapters/01-opening.md`]: `---
id: opening
title: ${words.chapter}
---

${words.intro}

## ${words.scene}

\`\`\`scene
id: first
\`\`\`

${words.text}
`,
  };
}

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

const usage = "usage: bun run new scenario <id> [--locale en|zh-TW] [--system <id>] | bun run new system <id> [name] [--locale en|zh-TW]";
const { values, positionals: [kind, id, ...rest] } = parseArgs({
  allowPositionals: true, options: { locale: { type: "string" }, system: { type: "string" } },
});
const { system, locale = kind === "system" ? "zh-TW" : "en" } = values;
if (!id || (kind !== "scenario" && kind !== "system") || (kind === "scenario" && rest.length)) fail(usage);
if (id.length > 64 || !ID.test(id) || (system && !ID.test(system))) fail("An ID uses lowercase letters, digits and single hyphens, such as last-ferry, and at most 64 of them.");
if (locale !== "en" && locale !== "zh-TW") fail(usage);

const folder = kind === "scenario" ? `scenarios/drafts/${id}` : `system-packs/${id}`;
if (existsSync(join(root, folder))) fail(`${folder} already exists.`);
if (kind === "scenario") {
  for (const [path, text] of Object.entries(scenario(id, locale, system))) {
    mkdirSync(dirname(join(root, folder, path)), { recursive: true });
    writeFileSync(join(root, folder, path), text);
  }
} else {
  cpSync(join(root, EXAMPLE), join(root, folder), { recursive: true, filter: (file) => !file.endsWith("README.md") });
  const name = JSON.stringify(rest.join(" ") || id).slice(1, -1);
  for (const file of readdirSync(join(root, folder)).filter((entry) => entry.endsWith(".json"))) {
    const path = join(root, folder, file);
    writeFileSync(path, readFileSync(path, "utf8").replaceAll("lantern-bearers", id)
      .replace('"$schema": "../../../data/', '"$schema": "../../packages/sheet-sdk/src/data/').replaceAll('"name": "提燈人"', () => `"name": "${name}"`));
  }
  const about = join(root, folder, "system.json");
  const settings = JSON.parse(readFileSync(about, "utf8")) as Record<string, unknown>;
  writeFileSync(about, `${JSON.stringify({ ...settings, locale, description: WORDS[locale].system }, null, 2)}\n`);
}
console.log(`${folder} is ready. Run \`bun run dev\` and open http://localhost:3100/${locale}/${kind === "scenario" ? "scenario" : "pack"}`);
