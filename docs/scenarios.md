# Scenario format

[繁體中文](scenarios.zh-TW.md)

Everything a scenario pack can hold, with an example of each part.
[Check and submit a scenario](../CONTRIBUTING.md#check-and-submit-a-scenario) covers handout papers, the public introduction and the pull request.

## What you can do with your pack today

- **Check and read it on your computer.** No account is needed.
- **Submit it** in a pull request. A maintainer reviews and publishes it.
- **Not yet: import your own private pack at your table** if it contains a handout, encounter, deck or roll table. Skald refuses the whole pack.

## Files

```text
my-scenario/
  scenario.yaml
  en/chapters/01-arrival.md
  en/npcs/keeper.md
  en/locations/lighthouse.md
  en/mysteries/dark-lamp.md
  zh-TW/…                      the same files in another language
  sheets/keeper.json           a character sheet; same ID as the NPC file
  images/harbour.webp          PNG, JPEG or WebP
  promotion/letter.css
```

Only `scenario.yaml` and one chapter are required.
IDs use lowercase letters, digits and single hyphens.
A chapter’s file name is its number, a hyphen and its ID.
Every language needs the same chapters, scenes, NPCs, places and cases.

Limits: 20 images of up to 2 MB each, 64 KB per sheet, 256 KB per text file, 60 chapters and 400 scenes.

## scenario.yaml

```yaml
schema: skald/scenario-src/v1
key: last-ferry
title: { en: The Last Ferry }
summary: { en: The lighthouse has been dark for nine days. }
chapters: [arrival]
mysteries: [dark-lamp]
system: coc7e
defaultLocale: en
locales: [en]
licence: cc-by-4.0
credits: { en: [Text by A. Writer] }
inventory: []
```

Leave out `system` if the scenario fits any game.

## Chapters and scenes

`en/chapters/01-arrival.md`:

````markdown
---
id: arrival
title: The evening ferry
---

What the GM should know before the first scene.

## On board

```scene
id: ferry
location: lighthouse
npcs: [keeper]
materials: [fog-table]
```

> Read this aloud: the lamp in the bow lights three metres of water.

> [!gm] What is really going on
> The keeper put the lamp out himself.

```npc keeper
```

The keeper hides in the [lighthouse](#location:lighthouse).
If he runs, go back to [the ferry](#ferry).
````

- Each `##` heading starts a scene. Put its `scene` block directly under the heading, and give it an `id` so links keep working when you rename or move the scene.
- `materials` lists the encounters, decks and roll tables that the GM uses in this scene. Handouts and maps can’t be listed; name them in the text.
- A plain `>` quote works well for text to read aloud. `> [!gm]` is a GM note. The other boxes are `observation`, `action`, `stress` and `sidebar`. Text after the brackets becomes the box’s title.
- An `npc` or `location` block followed by an ID shows that card in the text.
- Links: `#ferry` goes to a scene, `#npc:keeper` to an NPC, `#location:lighthouse` to a place. Web links need `https`. There is no link to a handout or map.
- `![What it shows](images/harbour.webp)` adds a picture. HTML and task lists are refused.

The chapters are for the GM. Players see what the GM gives them, so put their text in a handout.

## NPCs and ready-made characters

`en/npcs/keeper.md`:

```markdown
---
name: Old Chen
role: npc
summary: The lighthouse keeper. He has not slept for nine days.
---

![Old Chen in a knitted cap](images/keeper.webp)

**Wants:** nobody to light the lamp.
```

`role` is `npc`, `creature` or `pregen` (a ready-made player character).
The front matter has no portrait field, so put a portrait in the text.

To give one a working character sheet, add `sheets/keeper.json` and an `inventory` entry.
The easiest way to make the file: build the character in the previewer, choose **Export JSON**, and put the exported object in `data`:

```json
{ "system": "coc7e", "data": { } }
```

```yaml
inventory:
  - { kind: npc, key: keeper, sheet: keeper }
  - kind: pc
    key: reporter
    sheet: reporter
    casting:
      en: { label: The reporter with a camera, blurb: You know the keeper’s handwriting. }
```

Players see `casting` before they pick the character, so keep secrets out of it.
A sheet has one text for all languages.
The local check doesn’t compare a sheet with its system’s fields; open it in the previewer to see whether the values appear.

## Places

`en/locations/lighthouse.md`:

```markdown
---
name: Wuwei lighthouse
image: images/lighthouse.webp
---

A white tower with eighty-seven steps.
```

`image` is optional.

## Cases and clues

List the case under `mysteries` in `scenario.yaml`, then write `en/mysteries/dark-lamp.md`:

```markdown
---
title: Why is the lighthouse dark?
clues:
  - key: photo
    title: A photograph with one shadow too many
    detail: Three people, four shadows.
    icon: photo
    image: images/photo.webp
---

How the clues fit together, for the GM.
```

`icon` is `ticket`, `letter`, `key`, `clock`, `photo`, `document`, `object` or `place`.
`detail`, `icon` and `image` are optional.
To show players a picture, use a clue or [a handout with an `image`](../CONTRIBUTING.md#check-and-submit-a-scenario).
Beside `image`, set `imageWidth` (a whole percent from 20 to 100) and `imageAlign` (`left`, `center` or `right`), or choose **Set picture layout** in the local preview.
Text wraps beside a left or right picture where space permits (default width 40%); a centered picture sits above the text.

## Maps

```yaml
inventory:
  - kind: map
    key: harbour
    image: images/harbour.webp
    locales:
      en: { title: Wuwei Harbour }
```

To mark places on it, open your scenario in the [preview](#check-and-preview), find the map under **Import list** and choose **Set places**. Click the map to add a place, drag it, name it, and choose who sees it. **Save to scenario.yaml** writes only that map’s `markers`:

```yaml
    markers:
      - key: lighthouse
        at: [42.5, 31]
        icon: flag
        visibility: public
        locales:
          en: { label: Lighthouse, note: Dark for nine days. }
```

- `at` is the place in percent of the picture: from the left, then from the top, with up to three decimals.
- Without `visibility: public`, only the GMs see the place.
- `icon` is `pin` (the default), `skull`, `coins`, `eye`, `flag`, `home`, `users`, `star`, `unknown` or `rumor`.
- `note` is optional. Write it in every language or in none.

If it hides something, add a second map for the GM to change to.

## Encounters

```yaml
  - kind: encounter
    key: lamp-room
    mode: initiative
    locales:
      en: { title: The Echo climbs in, publicTitle: The lamp room, gmNote: Start when somebody answers. }
    participants:
      - { npc: echo, count: 1, hidden: true, locales: { en: { name: The voice outside } } }
      - { count: 2, locales: { en: { name: Sailor } } }
```

`mode` is `initiative`, `popcorn`, `free` or `cards`; leave it out to use the table’s own.
`npc` takes the ID of an NPC. A `hidden` participant starts out of the players’ sight.
Players never see `title` or `gmNote`; [name an encounter](../CONTRIBUTING.md#check-and-submit-a-scenario) explains `publicTitle`.

## Decks

```yaml
  - kind: deck
    key: tide-cards
    locales: { en: { title: Tide cards } }
    cards:
      - id: lamp
        image: images/card-lamp.webp
        locales: { en: { title: The Lamp, explanation: Take a bonus die on your next roll. } }
```

`image` and `explanation` are optional. A deck holds up to 200 cards.

## Roll tables

```yaml
  - kind: roll-table
    key: fog-table
    locales: { en: { title: What the fog brings } }
    die: { kind: d6 }
    rows:
      - { min: 1, max: 4, value: { en: A distant ferry horn. } }
      - { min: 5, max: 6, value: { en: Something calls you by name. } }
```

`die` is `{ kind: d6 }`, `{ kind: d66 }` or `{ kind: dN, sides: 20 }` with up to 100 sides.
Every result must be in exactly one row.

## The new table

These settings apply when a GM opens a new table from the scenario:

```yaml
newTable:
  genre: neutral
  brightness: dark
  hiddenTabs: [calendar, relations]
  houseRules:
    en: Make a six-step clock named “Tide” before play.
```

- `genre` is `neutral`, `metropolitan`, `sci-fi`, `fantasy`, `medieval`, `eastern`, `hardboiled` or `cozy`. You can’t set your own colours for the table.
- `brightness` is `light`, `dark` or `personal` (each person’s own setting). It only counts with `neutral`, because every other theme is always light or always dark.
- `hiddenTabs` can hide `character` (sheet), `party`, `shelf` (notes and handouts), `clocks`, `calendar`, `turns` (turn order), `map`, `relations`, `cases`, `rules`, `scenario`, `info` and `scene` (scene board).

A pack can’t create a clock or play music. Ask for them in `houseRules` or in the text.

## Check and preview

Start your own scenario, then the local server:

```sh
bun run new scenario my-scenario --locale en --system coc7e
bun run dev
```

The first command makes `scenarios/drafts/my-scenario/` with a `scenario.yaml` and one chapter that already compile. Leave out `--system` if the scenario fits any game. Git ignores `scenarios/drafts/`, so keep a copy elsewhere.
An editor that knows YAML schemas, such as VS Code with the YAML extension, reads the first line of `scenario.yaml`: it offers the fields, says what each is for and marks a wrong one as you type.

Open [the scenario preview](http://localhost:3100/en/scenario). It opens the scenario you changed last.
Each time you save a file, the page checks the folder again, shows whether it compiled and updates the scenario.
If it didn’t compile, the page lists each problem with its file and the line or field, and keeps the last version that did. **Copy the problems** copies the list, for a question or for an AI assistant.
After you add a new scenario folder, reload the page.

### Add content from a form

Under **Import list**, **Add content** makes a handout, an NPC, a key encounter, a deck or a roll table. Fill in the form in every language of the scenario and choose **Add to the scenario**: the entry goes at the end of `inventory` in `scenario.yaml`, or an NPC into its own file, and the page shows it. The rest of your file stays as it was. To change an entry later, edit the file.

### Write it with an AI agent

Start your agent in the SDK folder and ask it to write a scenario with you. The [writing-scenarios](../.agents/skills/writing-scenarios/SKILL.md) skill tells it how to work: it edits the files, and you read the result in the preview.
To ask for a change, select the text on the page, choose **Talk to your agent** and write what should change. The agent gets your message with the selected text and answers in the same place.
The agent reads messages with `bun run feedback wait` and answers with `bun run feedback reply "…"`, so any agent that can run a command will do. Your messages also appear in the terminal that runs `bun run dev`.
The conversation is kept in `.skald/` on your computer, and Git ignores it.

### Other ways to check

To read a draft from somewhere else, choose **Open a local ZIP**. Zip the scenario folder itself or the files in it; both work.

`bun run check:scenario scenarios/drafts/my-scenario` runs the same check in the terminal.

The preview shows the text, cards, maps, sheets, handouts and public introduction.
**Import list** shows what is in each encounter, deck and roll table, and **Table tabs** lists the settings for a new table. You can’t play them here.
