import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { systemPackHash } from "@skald/sheet-sdk/modules/systems";
import { buildSystemPack } from "./build";
import { runSystemPackCli, type SystemPackCliIo } from "./cli";
import { jsonErrorPlace } from "./json-error";
import { jsonCollection, markdownBlocks, markdownCollection, rulesSections, SystemPackBuildError } from "./markdown";
import { RED_FIXTURES, writeRedFixtures } from "./red-fixtures";

const example = path.join(import.meta.dirname, "example");

function memoryIo() {
  const out: string[] = [];
  const err: string[] = [];
  const io: SystemPackCliIo = {
    log: (line) => out.push(line),
    error: (line) => err.push(line),
    read: (file) => readFileSync(file, "utf8"),
    write: () => {
      throw new Error("write is checked through the real io");
    },
  };
  return { io, out, err };
}

let dir: string;
let built: string;

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "system-pack-cli-"));
  built = path.join(dir, "example.system-pack.json");
  expect(await runSystemPackCli(["build", example, "--out", built])).toBe(0);
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("system-pack build and check", () => {
  it("builds the example into a file that check accepts", async () => {
    const { io, out, err } = memoryIo();
    expect(await runSystemPackCli(["check", built], io)).toBe(0);
    expect(err).toEqual([]);
    expect(out[0]).toMatch(/^ok: .+ \(lantern-bearers 1\.0\.0\)/);
  });

  it("names a field the template places but the schema does not define", async () => {
    const { hash: _, ...pack } = await buildSystemPack(example);
    const system = pack.system as { template: { pages: { children: object[] }[] } };
    system.template.pages[0].children.push({ type: "field-ref", fieldId: "omenz" });
    const { io, err } = memoryIo();
    const text = JSON.stringify({ ...pack, hash: await systemPackHash(pack) });
    expect(await runSystemPackCli(["check", "pack"], { ...io, read: () => text })).toBe(0);
    expect(err).toEqual([expect.stringMatching(/^warning: template_page_unknown_field .*omenz/)]);
  });

  it("names what a roll reads and no field holds, and takes a part of a field", async () => {
    const { hash: _, ...pack } = await buildSystemPack(example);
    const system = pack.system as { schema: { fields: Record<string, { roll?: object }> } };
    system.schema.fields.might.roll = { expression: "2d6+{{@mightt}}" };
    system.schema.fields.grace.roll = { expression: "2d6+{{@grace_value}}" };
    const { io, err } = memoryIo();
    const text = JSON.stringify({ ...pack, hash: await systemPackHash(pack) });
    expect(await runSystemPackCli(["check", "pack"], { ...io, read: () => text })).toBe(0);
    expect(err).toEqual([expect.stringMatching(/^warning: roll_unknown_field .*might.*@mightt/)]);
  });

  it("names a change the sheet cannot make, and a macro write it ignores", async () => {
    const { hash: _, ...pack } = await buildSystemPack(example);
    const system = pack.system as { schema: { fields: Record<string, object> }; template: { pages: { children: object[] }[] }; dsl?: object };
    system.schema.fields.camp = {
      id: "camp", type: "action-button", label: "Camp",
      changes: [{ field: "oil", set: 3 }, { field: "oill", add: 1 }],
    };
    system.schema.fields.might = { ...system.schema.fields.might, roll: { expression: "2d6", changes: [{ field: "name", spend: 1 }] } };
    system.schema.fields.idle = { id: "idle", type: "action-button", label: "Idle", change: [] };
    system.template.pages[0].children.push({ type: "field-ref", fieldId: "might", roll: { expression: "2d6", changes: [{ field: "nope", spend: 1 }] } });
    system.dsl = { ...system.dsl, rollMacros: { macros: { burn: { params: [], body: '@oil := 0; return roll("1d6");' } } } };
    const { io, err } = memoryIo();
    const text = JSON.stringify({ ...pack, hash: await systemPackHash(pack) });
    expect(await runSystemPackCli(["check", "pack"], { ...io, read: () => text })).toBe(0);
    expect(err).toEqual([
      expect.stringMatching(/^warning: field_change_invalid \/schema\/fields\/might\/roll\/changes\/0: "name" holds no number/),
      expect.stringMatching(/^warning: field_change_invalid \/schema\/fields\/camp\/changes\/1: "oill" is not a field/),
      expect.stringMatching(/^warning: field_change_invalid \/schema\/fields\/idle\/changes: the button does nothing/),
      expect.stringMatching(/^warning: field_change_invalid \/template\/pages\/0\/children\/\d+\/roll\/changes\/0: "nope" is not a field/),
      expect.stringMatching(/^warning: macro_write_ignored .*burn/),
    ]);
  });

  it("refuses a formula and a style that the sheet cannot use, and names the word", async () => {
    const { hash: _, ...pack } = await buildSystemPack(example);
    const system = pack.system as { schema: { fields: Record<string, object> }; template: { scopedStyles?: object } };
    system.schema.fields.slip = { id: "slip", type: "computed", label: "Slip", formula: "=[girt]+1" };
    system.template.scopedStyles = { css: ".skald-user-panel { box-shadow: 0 0 2px red; }" };
    const { io, out, err } = memoryIo();
    const text = JSON.stringify({ ...pack, hash: await systemPackHash(pack) });
    expect(await runSystemPackCli(["check", "pack"], { ...io, read: () => text })).toBe(1);
    expect(out).toEqual([]);
    expect(err.join("\n")).toMatch(/reference_not_found .*\[girt\]/);
    expect(err.join("\n")).toMatch(/property_forbidden .*"box-shadow"/);
  });

  it("builds the same hash every time", async () => {
    const first = await buildSystemPack(example);
    const second = await buildSystemPack(example);
    expect(first.hash).toBe(second.hash);
    expect(JSON.parse(readFileSync(built, "utf8")).hash).toBe(first.hash);
  });

  it("refuses bad usage with exit code 2", async () => {
    for (const args of [[], ["check"], ["build", example], ["build", example, "--out"], ["lint", built]]) {
      const { io, err } = memoryIo();
      expect(await runSystemPackCli(args, io)).toBe(2);
      expect(err[0]).toMatch(/^usage:/);
    }
  });

  it("exits 1 with the listed code on every red fixture", async () => {
    const files = await writeRedFixtures(built, path.join(dir, "red"));
    expect(files.size).toBe(RED_FIXTURES.length);
    for (const fixture of RED_FIXTURES) {
      const { io, err } = memoryIo();
      expect(await runSystemPackCli(["check", files.get(fixture.name)!], io), fixture.name).toBe(1);
      expect(err.slice(1).some((line) => line.trim().startsWith(`${fixture.code} `)), `${fixture.name}: ${err.join("\n")}`).toBe(true);
    }
  }, 120_000);
});

describe("system-pack Markdown", () => {
  it("builds the section tree from # and ## with ids", () => {
    const sections = rulesSections("# Combat {#combat}\n\nText.\n\n## Order\n\n### Step\n\nMore.\n", "x.md");
    expect(sections.map(({ id, parentId, title }) => ({ id, parentId, title }))).toEqual([
      { id: "combat", parentId: null, title: "Combat" },
      { id: "order", parentId: "combat", title: "Order" },
    ]);
    expect(sections[1].blocks[0]).toEqual({ type: "heading", depth: 3, children: [{ type: "text", value: "Step" }] });
  });

  it("converts links to sections, entries and https URLs, and code to text", () => {
    expect(markdownBlocks("[a](#combat) [b](entry:moves/brace) [c](https://Example.com) `x`", "x.md")).toEqual([
      {
        type: "paragraph",
        children: [
          { type: "link", target: "combat", children: [{ type: "text", value: "a" }] },
          { type: "text", value: " " },
          { type: "link", target: "entry:moves/brace", children: [{ type: "text", value: "b" }] },
          { type: "text", value: " " },
          { type: "external", url: "https://example.com/", children: [{ type: "text", value: "c" }] },
          { type: "text", value: " " },
          { type: "text", value: "x" },
        ],
      },
    ]);
  });

  it("refuses HTML, images, unsafe links, deep headings and stray text", () => {
    for (const [text, message] of [
      ["<b>x</b>", "HTML is not allowed"],
      ["![a](https://example.com/a.png)", "images are not allowed"],
      ["[a](http://example.com/)", "neither #section"],
      ["[a](javascript:alert(1))", "neither #section"],
      ["##### deep", "heading level 5"],
    ] as const) {
      expect(() => markdownBlocks(text, "x.md")).toThrow(message);
    }
    expect(() => rulesSections("Text first.\n\n# A {#a}\n", "x.md")).toThrow(SystemPackBuildError);
    expect(() => rulesSections("## Child first\n", "x.md")).toThrow("needs a # section above it");
    expect(() => rulesSections("# 戰鬥\n", "x.md")).toThrow("needs an id");
  });

  it("reads entry metadata from Markdown and JSON collections", () => {
    const fromMarkdown = markdownCollection("moves", "# Moves\n\n## Brace {#brace}\n\nTags: a, b\nSummary: Hold.\n\nRoll.\n", "m.md");
    expect(fromMarkdown).toEqual({
      id: "moves",
      title: "Moves",
      entries: [
        {
          id: "brace",
          name: "Brace",
          tags: ["a", "b"],
          summary: "Hold.",
          blocks: [{ type: "paragraph", children: [{ type: "text", value: "Roll." }] }],
        },
      ],
    });
    const fromJson = jsonCollection("hazards", { title: "Hazards", entries: [{ id: "pit", name: "Pit", text: "Deep." }] }, "h.json");
    expect(fromJson.entries[0]).toEqual({ id: "pit", name: "Pit", blocks: [{ type: "paragraph", children: [{ type: "text", value: "Deep." }] }] });
    expect(() => jsonCollection("h", { title: "H", entries: [{ id: "a", name: "A", html: "<b>" }] }, "h.json")).toThrow('unknown key "html"');
  });
});

describe("where a JSON file is broken", () => {
  it.each([
    ['{\n  "a": 1\n  "b": 2\n}', "line 2, column 9: expected , or }"],
    ['{\n  "a": [1 2]\n}', "line 2, column 10: expected , or ]"],
    ['{\n  "a": 1,\n}', 'line 3, column 1: expected a name in "double quotes"'],
    ['{ "a" 1 }', "line 1, column 7: expected :"],
    ["{ a: 1 }", 'line 1, column 3: expected a name in "double quotes" or }'],
    ['{ "a": }', "line 1, column 8: expected a value"],
    ['{ "a": 1', "line 1, column 9: expected , or }"],
    ["{} {}", "line 1, column 4: expected the end of the file"],
    ["", "line 1, column 1: expected a value"],
  ])("%j", (text, place) => expect(jsonErrorPlace(text)).toBe(place));

  it("agrees with JSON.parse on what is broken", () => {
    const text = '{ "a": [1, -2.5e3, true, null, "x\\n\\u00e9"], "b": {}, "c": [] }';
    const parses = (value: string) => {
      try {
        JSON.parse(value);
        return true;
      } catch {
        return false;
      }
    };
    for (let at = 0; at <= text.length; at += 1) {
      for (const changed of [text.slice(0, at) + text.slice(at + 1), ...[",", "}", "]", '"', "1", " "].map((mark) => text.slice(0, at) + mark + text.slice(at))]) {
        expect(jsonErrorPlace(changed) === null, changed).toBe(parses(changed));
      }
    }
  });
});
