---
name: writing-scenarios
description: Use when an author wants to write, change, translate, check or submit a Skald scenario (劇本, 劇本包) in this SDK.
---

# Writing scenarios

You edit the files; the author reads the result in the browser and tells you there what to change.
Set that up before you write anything, and keep it running until the author is done.

## 1. Start together

1. Run `bun install --frozen-lockfile` once.
2. Work in `scenarios/drafts/<id>/`. For a new scenario, run `bun run new scenario <id> --locale <en|zh-TW> [--system <id>]`: it makes the smallest one that compiles. [docs/scenarios.md](../../../docs/scenarios.md) shows every part you can add, and `schemas/scenario.schema.json` lists every field of `scenario.yaml`.
3. Start `bun run dev` as a background process that outlives your command, and keep its output where you can read it. If port 3100 already answers, open the page: a server of this copy lists your folder, so use it. Otherwise it belongs to another copy: start yours with `bun run dev --port 3101`, and use that number in the address.
4. Give the author the address, `http://localhost:3100/zh-TW/scenario` or `/en/scenario`, and open it for them if you can. Say that the page follows each save, and that **Talk to your agent**（和 agent 討論）sends you a message with the text they selected.

## 2. Work in rounds

1. Agree on the next part with the author: a scene, an NPC, a handout. Story, tone and rulings are theirs; ask when they are open.
2. Write that part only, and save.
3. Run `bun run check:scenario scenarios/drafts/<id>`. Repair every error before you ask the author to look.
4. Say what to look at with `bun run feedback reply "<text>"`, in the author's language.
5. Run `bun run feedback wait`. It prints the author's next messages and ends, or ends after nine minutes without one: run it again. If your tool stops a command sooner, pass fewer seconds: `bun run feedback wait 100`.
6. Each message names the folder. If the author selected text, it also gives that text (`selected`) and mostly the part of the page (`at`); if not, find the passage by what they say. Change it, and go back to step 3.

The author may also edit the files. Read a file again before you change it, and keep their wording and comments.
Messages also appear in the output of `bun run dev`. If the author writes to you in your own chat instead, answer there.

## 3. Formats

- Every part of a scenario, with an example: [docs/scenarios.md](../../../docs/scenarios.md) or [docs/scenarios.zh-TW.md](../../../docs/scenarios.zh-TW.md).
- Handout papers and pictures, the public introduction: [CONTRIBUTING.md](../../../CONTRIBUTING.md#check-and-submit-a-scenario).
- Places on a map: the author sets them on the page, with **Set places**（標地點）under the import list. Ask them to; don’t guess coordinates.
- The author can add a handout, an NPC, an encounter, a deck or a roll table with **Add content**（新增內容）above the import list. It writes the same files, so read them again after they use it.
- Build a character sheet in the previewer and export it as JSON; don't write its numbers by hand.
- For a handout with `image`, set `imageWidth` (whole percent, 20–100) and `imageAlign` (`left`, `center`, `right`) beside it for all languages, or use **Set picture layout** in the local preview. Omit both to keep the original page.
- Everything in a handout reaches players. Keep GM text in chapters, NPCs and `gmNote`.
- Use only text and pictures the author may publish, and record their source and licence in `credits`. Ask about anything unclear.

## 4. Finish

Done means that the check has no errors, that you have named its warnings to the author, and that the author has read every part on the page.
To submit, move the draft to `scenarios/submissions/<id>/`, check it there, and follow [CONTRIBUTING.md](../../../CONTRIBUTING.md#check-and-submit-a-scenario). Commit, push and open the pull request only when the author says so.
Stop the server if you started it.
