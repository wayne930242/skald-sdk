# System packs

[繁體中文](system-packs.zh-TW.md)

## Preview the example

[Lantern Bearers](../packages/sheet-sdk/src/scripts/system-pack/example/) is a small system that you can play at once. Its content is in Traditional Chinese. Run these commands from the SDK root:

```sh
bun run system-pack build packages/sheet-sdk/src/scripts/system-pack/example --out lantern.json
bun run system-pack check lantern.json
bun run dev
```

Open <http://localhost:3100/en/pack> and choose `lantern.json`. Change the character’s name in Edit, roll an attribute in Play, and look at the roll log. Read a section of the rules reference, or search it for `燈油`. Print shows the sheet with the new name. A reload clears the pack and your changes.

If the file does not load, the page lists each problem’s code, JSON pointer and reason. For example, `/manifest/version` is the `version` field inside `manifest`. Correct the source file and build again. Don’t edit the generated `lantern.json`: its contents would no longer match its hashes.

The previewer does not run the character creation wizard. Import the pack on the site, read the import report, then try the wizard with the owner’s account.

## Write your own

Start from a copy of the example, then start the previewer:

```sh
bun run new system my-game "My Game" --locale en
bun run dev
```

The first command makes `system-packs/my-game/` with your ID and name. Change `description` and `notice` in its `system.json` to your own, then open <http://localhost:3100/en/pack>. The page opens the pack you changed last.
Each time you save a file, the page builds the pack again, says whether it compiled and shows the new sheet. The character you filled in stays.
If the build fails, the page shows the same errors as `bun run system-pack build` and keeps the last sheet that worked.
Reload the page after you add a folder. Git leaves `system-packs/` out, so keep a copy elsewhere.

To write it with an AI agent, start the agent in the SDK folder and ask it to make a system with you. The [writing-systems](../.agents/skills/writing-systems/SKILL.md) skill tells it how to work: it edits the files, and you try the sheet.
Select the text you want changed, choose **Talk to your agent** and say what you want. The agent answers in the same place. The conversation stays on your computer, in `.skald/`.

## Source files and format

`skald/system-pack/v1` describes a whole game system. To add entries to a built-in system, write a [content pack](content-packs.md) instead; the two kinds of file are not interchangeable.

A pack’s folder holds these files. Change one at a time:

| Source | Purpose |
| --- | --- |
| `system.json` | Name, version, category and content language. `id` becomes `manifest.packId`; keep it when you update the same pack. |
| `schema.json`, `template.json`, `default-data.json` | The character’s fields, their layout and their starting values. Play, edit and print share this template. |
| `dsl-roll-rules.json`, `roll-macros.json` | Optional. Roll rules and macros. |
| `game/*.json` | Game data that the sheet or the wizard can read. |
| `rules/*.md` | The rules text. Headings become sections, and a link such as `#basics` points to a section’s id. |
| `entries/*.md`, `entries/*.json` | Each file is one collection, such as moves or gear. `entry:moves/brace` points to `brace` in `moves`. |
| `wizard.json`, `field-migration.json` | Optional. The first defines the character creation steps; the second maps fields when a new version changes the template. |

[Fields, formulas and rolls](sheet-fields.md) explains what goes in `schema.json` and `dsl-roll-rules.json`, with examples.

The smallest `wizard.json` has one step that fills in a field of the sheet, here a `select` field named `vehicle`:

```json
{
  "$schema": "skald/wizard/v1",
  "steps": [
    { "id": "ride", "type": "fill", "title": "What do you ride?", "inputs": [{ "target": { "field": "vehicle" }, "required": true }] }
  ]
}
```

[wizard.schema.json](../packages/sheet-sdk/src/data/schemas/wizard.schema.json) lists every kind of step.

A pack has one content language. Switching the previewer’s language does not translate its rules. A pack can’t contain code, HTML, images or CSS `url()`. It can use the built-in Game-Icons, and rules text can link to HTTPS addresses.

Run `bun run system-pack build <source folder> --out my-game.json` to make the JSON file with its hashes, then `bun run system-pack check my-game.json`. A pass means that the format, hashes and links are valid, and that the sheet’s formulas and styles work. A refusal names the word or style at fault. The site runs its own import check as well. The wizard’s structure is checked offline, but whether each step finds the data it needs, and how the wizard looks, can only be checked on the site.
