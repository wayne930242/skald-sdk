# Fields, formulas and rolls

[繁體中文](sheet-fields.zh-TW.md)

How to build the sheet of a [system pack](system-packs.md): the fields a player fills in, the values the sheet works out, and the rolls it makes.

Fields go in `schema.json`, their places in `template.json`, and what a total means in `dsl-roll-rules.json`.

## What a sheet can’t do

- A button or a roll can’t change a list row, such as the ammunition of one weapon. It can change [the character’s own fields](#buttons-and-rolls-that-change-fields).
- Choosing an option doesn’t fill in other fields. A formula can read the choice, though.
- A roll can’t look its result up in a table. Put the table in `rules/` and let the player read it.
- A portrait can’t be uploaded in the previewer, only on the site.

## Fields

Each entry under `fields` in `schema.json` has an `id`, a `type` and usually a `label`. The entry’s name and its `id` are the same.

| Type | For | Useful settings |
| --- | --- | --- |
| `text` | A name or a note | `multiline`, `rows`, `placeholder` |
| `number` | A whole number the player sets; decimals are cut off | `min`, `max`, `defaultValue` |
| `computed` | A value the sheet works out | `formula`, `format`: `"text"` when the formula gives words |
| `select` | One choice from a list | `options`: `[{ "value": "diver", "label": "Diver" }]` |
| `toggle` | On or off | `defaultValue`, `icon` such as `game:lantern-flame` |
| `resource` | Something spent and regained, with minus and plus buttons | `max`: a number, or `{ "from": "breathMax" }` for a computed field |
| `checkbox-track` | A row of boxes | `boxes` |
| `list` | Rows the player adds | `rowTemplate`, `maxItems` |
| `image` | A portrait | `aspectRatio`, `allowUpload` |
| `action-button` | A button that changes other fields, such as “Rest” | `changes`, `icon`, `tooltip` |

Add `roll` to a field to make it rollable.

The full list of types and settings is in [`schema.schema.json`](../packages/sheet-sdk/src/data/schemas/schema.schema.json).

A list row holds fields of its own:

```json
"gear": {
  "id": "gear",
  "type": "list",
  "label": "Gear",
  "maxItems": 30,
  "rowTemplate": {
    "layout": { "type": "stack", "direction": "row", "gap": "xs" },
    "children": [
      { "id": "item", "type": "text", "label": "Item" },
      { "id": "weight", "type": "number", "label": "Weight", "min": 0, "defaultValue": 1 }
    ]
  }
}
```

## Placing fields

A field shows up only where `template.json` places it:

```json
{ "type": "field-ref", "fieldId": "gear" }
```

If the `fieldId` isn’t in `schema.json`, `bun run system-pack check` warns you and the previewer won’t open the pack. The site leaves the field out.

To show a field only sometimes, put `visibleWhen` here, not in `schema.json`. It works on a section too:

```json
{ "type": "field-ref", "fieldId": "boatName", "visibleWhen": "{{hasBoat}}" }
```

`scopedStyles` in `template.json` sets colours, borders, spacing and fonts. Give a section or field a `customClass` that starts with `skald-user-`, then style that class. Shadows, images and downloaded fonts aren’t allowed.

## Referring to a field

There are three ways to write it, depending on where you are:

| Where | Write | Example |
| --- | --- | --- |
| `formula` | `[field]` | `=[grit]+1` |
| `formula` of a field in a list row | `[@field]` for the same row, `[field]` for the character | `=[@count]*[@weight]` |
| `formula` that totals a list | `[List.list.field]` | `=SUM([List.gear.weight])` |
| `roll` | `{{@field}}` | `2d6+{{@grit}}` |
| `visibleWhen` | `{{field}}` | `{{hasBoat}}`, `{{age >= 18}}`, `{{class == 'diver'}}` |

`visibleWhen` can’t read a computed field.
If a roll reads a name that no field has, `bun run system-pack check` and the previewer warn you.

## Formulas

Formulas look like a spreadsheet’s and start with `=`:

```json
"gritRoll": {
  "id": "gritRoll",
  "type": "computed",
  "label": "Grit to roll",
  "formula": "=[grit]+IF([playbook]=\"diver\",1,0)-IF([soaked],1,0)"
}
```

Give every field a formula reads a starting value: a `defaultValue` (`0`, `false` or `""`), or a value in `default-data.json`. Without one, the result stays empty until the player fills the field in.

```json
"soaked": { "id": "soaked", "type": "toggle", "label": "Soaked", "defaultValue": false }
```

The formula above gives divers +1, and −1 to anyone whose “Soaked” toggle is on. To let a condition affect a roll, use a `toggle`: a formula can’t read the items of a `conditions` field.

- **Functions:** `ABS`, `AND`, `AVERAGE`, `CEILING`, `COUNT`, `FLOOR`, `IF`, `LOOKUP`, `MAX`, `MIN`, `NOT`, `OR`, `ROUND`, `ROUNDDOWN`, `ROUNDUP`, `SUM`. `ROUND`, `ROUNDDOWN` and `ROUNDUP` need the number of decimals: `ROUNDDOWN([str]/2,0)`. Results aren’t rounded for you.
- **Operators:** `+ - * / = <> < <= > >=`. Text goes in double quotes.

### Totals over a list

Give `SUM` a whole column of a list, written `[List.<list>.<field>]`:

```json
"carried": { "id": "carried", "type": "computed", "label": "Carried", "formula": "=SUM([List.gear.weight])" }
```

The total follows as rows are added, changed or removed. To count only some rows, or to multiply by a quantity, put a `computed` field in the row and total that one:

```json
{ "id": "load", "type": "computed", "label": "Load", "formula": "=IF([@stored],0,[@count]*[@weight])" }
```

```json
"carried": { "id": "carried", "type": "computed", "label": "Carried", "formula": "=SUM([List.gear.load])" }
```

- `AVERAGE`, `COUNT`, `MAX` and `MIN` take a column too. `COUNT` counts the rows that hold a number.
- A column is only for these functions, and it must hold numbers.
- Rows left empty are passed over. A list without numbers gives 0.
- A total belongs in a field of the character. A row can read it as `[carried]`.

## Rolls

```json
"roll": { "expression": "2d6+{{@gritRoll}}" }
```

| Write | Result |
| --- | --- |
| `2d6+3` | Two dice plus three |
| `4d6kh3`, `2d20kl1` | Keep the highest three, or the lowest one |
| `1d6!` | Roll again and add on the highest face |
| `1d100<={{@stealth}}` | Compare with a target: `<=`, `>=`, `<`, `>` or `=` |

To offer one-off bonuses, add a question to the roll. A click rolls at once; a long press or right-click asks first.

```json
"roll": {
  "expression": "2d6+{{@gritRoll}}+{{@mod}}",
  "dialog": {
    "options": {
      "id": "mod",
      "label": "Situation",
      "options": [
        { "label": "Someone helps +1", "value": 1 },
        { "label": "In the dark -1", "value": -1 }
      ]
    }
  }
}
```

## Buttons and rolls that change fields

`changes` lists what to change. An `action-button` changes the fields when pressed:

```json
"rest": {
  "id": "rest",
  "type": "action-button",
  "label": "Rest",
  "changes": [
    { "field": "breath", "set": { "from": "breathMax" } },
    { "field": "supplies", "spend": 1 },
    { "field": "soaked", "set": false }
  ]
}
```

A roll takes the same list, and changes the fields as it is made:

```json
"roll": {
  "expression": "2d6+{{@gritRoll}}",
  "changes": [{ "field": "breath", "spend": 1 }]
}
```

Each change names one `field` and one of these:

| Write | Does |
| --- | --- |
| `"set": 3` | Gives the field this value: a number, `true` or `false`, or text |
| `"add": 2` | Adds to a number; `-2` subtracts. It stops at the field’s limits |
| `"spend": 1` | Subtracts, but only if there is enough. Otherwise nothing changes, the roll isn’t made, and the player is told why |

- To use another field’s number, write `{ "from": "breathMax" }` in place of the number. It is read before anything changes.
- `field` can be a `number`, `resource`, `checkbox-track`, `toggle`, `text` or single-choice `select` field.
- The roll itself reads the values from before the change.
- After a press, a message lists what changed and offers **Undo**.
- Someone who can only read the sheet can’t press the button. Their rolls change nothing.
- A roll made with the Discord bot changes nothing.

`bun run system-pack check` and the previewer warn you about a change that can’t work.

## Naming the result

`dsl-roll-rules.json` turns a total into words:

```json
{
  "default": "tide",
  "rules": {
    "tide": {
      "type": "roll-over",
      "dice": "2d6",
      "totalRollDice": ["2d6"],
      "successLevels": [
        { "id": "strong", "label": "With the tide", "condition": "{{@total >= 10}}", "style": "success" },
        { "id": "weak", "label": "Against the tide", "condition": "{{@total >= 7 && @total < 10}}", "style": "partial" },
        { "id": "miss", "label": "Under", "condition": "{{@total < 7}}", "style": "failure" }
      ]
    }
  }
}
```

Keep `totalRollDice`. Without it, a roll that has no target shows only its total. Every roll of those dice is named this way, so use different dice for a random table.

The previewer’s roll log shows your labels.

## When something is wrong

`bun run system-pack check` finds mistakes in formulas and styles, with the word at fault:

```
reference_not_found /formulas/derived:breathMax: Unknown field reference [girt].
```

Here the formula of `breathMax` misspells `grit`. Fix the source file, build again, and reload the file in the previewer.
