---
name: writing-systems
description: Use when an author wants to write, change, check or import their own game system for Skald (系統擴充包, 自訂系統, 角色卡) with this SDK, as a system pack.
---

# Writing systems

You edit the files; the author plays with the sheet in the browser and tells you there what to change.
Set that up before you write anything, and keep it running until the author is done.

This skill is for a system of the author's own. To add entries to D&D 2024, write a [content pack](../../../docs/content-packs.md). To change a sheet built into this repository, read [CONTRIBUTING.md](../../../CONTRIBUTING.md).

## 1. Start together

1. Run `bun install --frozen-lockfile` once.
2. Work in `system-packs/<id>/`. For a new system, run `bun run new system <id> "<name>" --locale <en|zh-TW>`: it copies the example, whose labels and rules are in Chinese, under that ID and name. Then change `description` and `notice` in `system.json`. Git leaves `system-packs/` out, so ask the author where to keep a copy.
3. Start `bun run dev` as a background process that outlives your command, and keep its output where you can read it. If port 3100 already answers, open the page: a server of this copy lists your folder, so use it. Otherwise it belongs to another copy: start yours with `bun run dev --port 3101`, and use that number in the address.
4. Give the author the address, `http://localhost:3100/zh-TW/pack` or `/en/pack`, and open it for them if you can. Say that the page follows each save and keeps the character they filled in, and that **Talk to your agent**（和 agent 討論）sends you a message with the text they selected.
5. Read [what a sheet can’t do](../../../docs/sheet-fields.md#what-a-sheet-cant-do) before you promise anything. Tell the author which of their wishes it rules out, and what the player does by hand instead.

## 2. Work in rounds

1. Agree on the next part with the author: the attributes, one roll, the gear list, a chapter of rules. The rules and the words are theirs; ask when they are open.
2. Write that part only, and save. A new field needs three things: its entry in `schema.json`, a `field-ref` in `template.json`, and a starting value.
3. Run `bun run system-pack build system-packs/<id> --out .skald/<id>.json`. The page shows the same errors and warnings. Repair every one before you ask the author to look.
4. Say what to try with `bun run feedback reply "<text>"`, in the author's language: which mode to open, what to tap, what should happen.
5. Run `bun run feedback wait`. It prints the author's next messages and ends, or ends after nine minutes without one: run it again. If your tool stops a command sooner, pass fewer seconds: `bun run feedback wait 100`.
6. Each message names the folder. If the author selected text, it also gives that text (`selected`); if not, find the place by what they say. Change it, and go back to step 3.

The author may also edit the files. Read a file again before you change it, and keep their wording.
Messages also appear in the output of `bun run dev`. If the author writes to you in your own chat instead, answer there.

## 3. Formats

- The files of a pack: [docs/system-packs.md](../../../docs/system-packs.md) or [docs/system-packs.zh-TW.md](../../../docs/system-packs.zh-TW.md).
- Fields, formulas, rolls and result words: [docs/sheet-fields.md](../../../docs/sheet-fields.md) or [docs/sheet-fields.zh-TW.md](../../../docs/sheet-fields.zh-TW.md). Use only what is described there: the schemas accept some other keys that do nothing.
- Write JSON without comments, and rules text in Markdown without HTML.
- Use only rules text the author may publish. A game's rulebook is usually not theirs to copy: write short rules in the author's own words, and put the source and licence in `notice`. Ask about anything unclear.

## 4. Finish

Before you say it is done, check these with the author on the page:

- Play: each roll gives the total and the word they expect.
- Edit: every field can be filled in and is in the place they want.
- Print: the page holds the whole sheet.
- Rules reference: the sections and entries open, and a search finds one.

Then raise `version` in `system.json`, build once more, and give the author the JSON file.
They import it on Skald under **My systems**, which needs a supporter account, and try the creation wizard there. The previewer can't run the wizard.
Don't upload or publish anything for them unless they say so. Stop the server if you started it.
