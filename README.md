# Skald SDK

[繁體中文](README.zh-TW.md)

[Skald](https://skald.tw) is a companion for tabletop role-playing games, with character sheets, dice, and tools for running tables.
This repository contains Skald’s character sheet SDK, the Fate Condensed, D&D 2024 (SRD 5.2.1) and Call of Cthulhu 7e systems, and a local previewer.

## Quick start

Use [Bun](https://bun.sh) 1.4.4 (the version used in CI) and [Node.js](https://nodejs.org) 24.
Run these commands from the repository root:

```sh
bun install
bun run ci
```

`bun run ci` checks types, runs lint and tests, and builds the previewer.
To start the previewer in development mode, run:

```sh
bun run dev
```

Open [localhost:3100/en](http://localhost:3100/en) or [localhost:3100/zh-TW](http://localhost:3100/zh-TW) and choose a system.
The previewer has play, edit, and print modes, and saves character edits in the browser.
See the [previewer guide](apps/previewer/README.md) for direct links and what to check before opening a pull request.

## Preview a system pack

Build the bundled [Lantern Bearers example](packages/sheet-sdk/src/scripts/system-pack/example/) and check the resulting file:

```sh
bun run system-pack build packages/sheet-sdk/src/scripts/system-pack/example --out lantern.json
bun run system-pack check lantern.json
bun run dev
```

1. Open [the local pack preview](http://localhost:3100/en/pack) and choose `lantern.json`.
2. In Edit, change the character name. Switch to Play and roll an attribute; check the result in the roll log.
3. Open Rules reference. Read a section, then open an entry from its collection. Search for `燈油` and open a result.
4. Open Print and check the edited name. Reload the page: the file and the character edits are gone.

The character creation wizard runs only on the site. See the [system pack guide](docs/system-packs.md) for the source files and format.

## Read the sample scenarios

Run `bun run dev` and open [the scenario preview](http://localhost:3100/en/scenario) to switch between two complete scenarios:

- [Aid the Elderly](scenarios/examples/dnd-aid-the-elderly/scenario.yaml): D&D 2024, one to three players, about two to three hours.
- [In A Different Light](scenarios/examples/coc-in-a-different-light/scenario.yaml): Call of Cthulhu seventh edition, three or four players, two or three sessions. Its characters open on the Call of Cthulhu 7e sheet.

To write your own, start with the [scenario format](docs/scenarios.md): every part with an example, and what you can do with a pack today.
Then follow the [author guide](CONTRIBUTING.md#check-and-submit-a-scenario) to check and submit it.

## Screenshots

![D&D 2024 table, GM view: table info, character cards, chat and dice](docs/screenshots/en/table-gm.webp)

| | |
|---|---|
| ![D&D 2024 sheet in play mode](docs/screenshots/en/sheet-play.webp) | ![D&D 2024 character wizard](docs/screenshots/en/wizard.webp) |
| D&D 2024 sheet | Character wizard |
| ![D&D 2024 print preview](docs/screenshots/en/print.webp) | ![Fate Condensed sheet](docs/screenshots/en/fate-sheet.webp) |
| Print preview | Fate Condensed sheet |
| ![Table on a phone](docs/screenshots/en/mobile.webp) | ![Dark theme](docs/screenshots/en/dark.webp) |
| On a phone | Dark theme |

## Repository layout

| Path | Contents |
| --- | --- |
| [`packages/`](packages/) | Sheet SDK (schema tools, renderer, and print components), shared types, dice, and formulas. |
| [`systems/`](systems/) | System plugins: Fate Condensed and D&D 2024 with their rules data, and the [Call of Cthulhu 7e](systems/coc7e/README.md) character sheet. |
| [`apps/previewer/`](apps/previewer/) | Local Next.js app for trying character sheets and reading scenarios. |
| [`scenarios/examples/`](scenarios/examples/) | Example scenarios. |
| [`scripts/`](scripts/) | Repository checks, including the protected-paths check. |

## Add a system or change a sheet

- To change a sheet’s fields, start with the system’s `schema.json` and `template.json`. The sheets in this repository draw play and edit modes with their own components in `systems/<name>/sheet/`, so a new section on the page may not appear there. On the Call of Cthulhu sheet, a new field shows in play and print if you put it inside the `credit-gear-assets` section. A field in `basic-info-fields` shows in edit, but not in play. To rename a label, search the system’s `messages/` folders too, because edit mode can have its own text. The [Fate Condensed data](systems/fate/data/fate-condensed/) shows how the schema defines fields and the template arranges them. See the [schema and template types][sheet-types].
- To add a system, use the [Fate plugin](systems/fate/plugin.ts) as an example. Implement the [`SystemPlugin` contract][plugin-contract], have `loadBuiltinData` return the schema, template, and default character data as [`BuiltinLocalSystemData`][builtin-data], and register the plugin in the [previewer registry](apps/previewer/lib/systems.ts).
- Check the sheet in play, edit, and print modes in the previewer.
- To write a D&D 2024 content pack, check it, and load it in the previewer, see [Content packs](docs/content-packs.md).

## Write a two-sided handout

For each language of a `handout`, put the front in `body` and the reverse in `back`.
Omit `back` for a one-sided copy. The [author guide](CONTRIBUTING.md#check-and-submit-a-scenario) shows how to put a translation on the back in just one language.
To put the page on a paper of its own, such as a newspaper clipping, [add a `style`](CONTRIBUTING.md#check-and-submit-a-scenario).
Check both sides in the previewer, which draws them on that paper. A private pack containing a handout still can’t be imported at the table, even in part.

## Name a scenario encounter

A scenario pack can include encounters, decks and roll tables.
When a table owner imports an official scenario, they reach the table with its other material, and only the GMs see them.
A private pack that includes any of them still can’t be imported, not even in part.

At the table, only the GM sees the encounter’s `title`.
Once the encounter starts, players see `publicTitle` or, if you omit it, “Encounter” in English and 「遭遇」 in Traditional Chinese.
Submitted files are public, so anyone can read both titles and the GM notes there.
See the [bilingual example in the author guide](CONTRIBUTING.md#check-and-submit-a-scenario) for the `scenario.yaml` fields and the command to check your draft.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.
Open an issue first for anything larger than a small fix, and give the source and license of any third-party material in the pull request.
On the first pull request, sign the [Contributor License Agreement](CLA.md) when cla-assistant prompts for it.
Pull requests require a [code owner](CODEOWNERS) review and passing checks for the CLA, protected paths, and CI (type checks, lint, tests, and the previewer build).

## License and attribution

The project is licensed under [Apache-2.0](LICENSE), except for third-party material under its own licenses.
D&D SRD 5.2.1 material is CC BY 4.0, and Fate SRD material is CC BY 3.0.
The two complete sample scenarios are not under Apache-2.0: Aid the Elderly is CC BY-SA 4.0, and In A Different Light is CC BY-NC-SA 4.0, which rules out commercial use. If you share an adapted version of either, use the same licence or one that Creative Commons lists as compatible.
Game-Icons.net icons are CC BY 3.0 unless listed as CC0 or public domain.
See [NOTICE](NOTICE) for full attributions and [TRADEMARKS.md](TRADEMARKS.md) for trademark terms.
Text this repository may not redistribute, such as material from a book you own, belongs in a content pack that each player keeps for themselves; [Content packs](docs/content-packs.md) explains where the line runs.

[sheet-types]: packages/types/src/schema.ts
[plugin-contract]: packages/sheet-sdk/src/modules/systems/domain/system-plugin.ts
[builtin-data]: packages/sheet-sdk/src/modules/systems/domain/builtin-local-system-data.ts
