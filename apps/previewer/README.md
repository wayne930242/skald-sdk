# Sheet previewer

A local Next.js app that renders a system's character sheet from this repository's source, so you can
see a change to the SDK or a system before you open a pull request. It has no backend, no account
and no environment variables. Characters stay in your browser (localStorage). It also previews scenarios.

## Run it

From the repository root:

```sh
bun install --frozen-lockfile
bun run dev          # http://localhost:3100, rebuilds as you edit
```

Or a production build: `bun run build`, then `bun run --filter=@skald/previewer start`.

## What you can check

Open `/en` or `/zh-TW` and pick a system and a mode, or go straight to
`/<locale>/<system>?mode=play|edit|print`:

| System | Slug | Locales |
| --- | --- | --- |
| Fate Condensed | `fate-condensed` | en, zh-TW |
| D&D 2024 (SRD 5.2.1) | `dnd5e-2024` | en; zh-TW shows English where the zh-TW text is not in this repository yet, with a notice on the sheet |
| Call of Cthulhu 7e | `coc7e` | en, zh-TW |

- **Play** and **Edit** are the sheet's two modes; edits save to localStorage at once and survive a reload.
- **Print** opens the print preview; the browser's print dialog prints it. Closing it returns to play.
- Rolls you make on the sheet land in the roll log beside it. Nothing is sent anywhere.
- **Character**: load the sample character (`characters/<system>.json`) or a blank sheet, import a
  character JSON file, or export the one on screen.
- **Content packs** (D&D 2024): load a pack file in the `skald/pack/v1` format from your computer. The
  previewer checks it as `bun run pack check` does, lists what it supplies and drops, and shows its
  entries and overlays on the sheet. Packs stay in the tab's memory; a reload clears them. See
  [docs/content-packs.md](../../docs/content-packs.md).

- **System packs**: open `/<locale>/pack` to try your own system from `system-packs/`, the example, or a
  built JSON file. With `bun run dev`, a folder is built again each time you save a file. See
  [docs/system-packs.md](../../docs/system-packs.md).

These features need the Skald service and show as unavailable here: table sessions, portrait upload,
PDF download and Excel formulas.

## Scenarios

Open `/<locale>/scenario` to read your own scenario from `scenarios/drafts/` or `scenarios/submissions/`,
a sample, or a ZIP: its text, cards, handouts, maps and local checks. With `bun run dev`, a folder in
`scenarios/` is checked again each time you save a file, and the page shows whether it compiled. **Open the character sheet** shows a card on its system's sheet as a trial copy;
changes there are not saved. The draft stays in the tab and is not uploaded.

## Manual check before a pull request

For each system (`fate-condensed`, `dnd5e-2024`, `coc7e`), each locale (`en`, `zh-TW`) and each mode
(`play`, `edit`, `print`):

1. Open `http://localhost:3100/<locale>/<system>?mode=<mode>` and wait for the sheet.
2. Play: tap a skill or an ability; the roll appears in the roll log.
3. Edit: change a value, reload the page; the value is still there.
4. Print: the preview shows the character's pages; A4 and Letter switch the paper.
5. D&D in zh-TW: the notice above the sheet says some text shows in English.
6. D&D with packs: load `systems/dnd5e/content-pack/open/example/lantern-table.pack.json`; the pack
   lists one entry and one overlay, and the reference for the Light spell shows the pack's wording.
7. Call of Cthulhu: tap the SAN value, name a loss and roll; the log shows what was lost, with an undo.
8. The browser console shows no errors.
