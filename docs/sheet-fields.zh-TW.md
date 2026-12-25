# 欄位、公式與擲骰

[English](sheet-fields.md)

這一頁說明[系統包](system-packs.zh-TW.md)的角色卡怎麼做：玩家填的欄位、自動算出的數值，還有擲骰。

欄位寫在 `schema.json`，位置寫在 `template.json`，擲骰總和代表什麼結果則寫在 `dsl-roll-rules.json`。

## 角色卡做不到的事

- 按鈕和擲骰不能改動清單裡的某一列，例如某把武器的彈藥。角色本身的欄位則[可以改動](#會改動欄位的按鈕與擲骰)。
- 選了某個選項，不會自動填好其他欄位。不過公式可以讀取玩家選了什麼。
- 擲骰不能自動查表。請把表格放進 `rules/`，讓玩家自己對照。
- 預覽器不能上傳頭像，只有網站可以。

## 欄位

`schema.json` 的 `fields` 裡，每個欄位都有 `id` 和 `type`，通常也有 `label`。欄位的名稱要和 `id` 相同。

| 類型 | 用途 | 常用設定 |
| --- | --- | --- |
| `text` | 名字或筆記 | `multiline`、`rows`、`placeholder` |
| `number` | 玩家填的整數，小數會被捨去 | `min`、`max`、`defaultValue` |
| `computed` | 自動算出的值 | `formula`、公式算出文字時，`format` 設為 `"text"` |
| `select` | 從清單選一項 | `options`：`[{ "value": "diver", "label": "潛水員" }]` |
| `toggle` | 開或關 | `defaultValue`、`icon`（圖示，例如 `game:lantern-flame`） |
| `resource` | 會消耗、會恢復的數值，附加減按鈕 | `max`：數字，或用 `{ "from": "breathMax" }` 取自動算出的欄位 |
| `checkbox-track` | 一排格子 | `boxes` |
| `list` | 玩家自己新增的列 | `rowTemplate`、`maxItems` |
| `image` | 頭像 | `aspectRatio`、`allowUpload` |
| `action-button` | 會改動其他欄位的按鈕，例如「休息」 | `changes`、`icon`、`tooltip` |

欄位加上 `roll` 就能擲骰。

全部的類型和設定見 [`schema.schema.json`](../packages/sheet-sdk/src/data/schemas/schema.schema.json)。

清單的每一列有自己的欄位：

```json
"gear": {
  "id": "gear",
  "type": "list",
  "label": "裝備",
  "maxItems": 30,
  "rowTemplate": {
    "layout": { "type": "stack", "direction": "row", "gap": "xs" },
    "children": [
      { "id": "item", "type": "text", "label": "物品" },
      { "id": "weight", "type": "number", "label": "重量", "min": 0, "defaultValue": 1 }
    ]
  }
}
```

## 安排位置

欄位要放進 `template.json` 才會出現：

```json
{ "type": "field-ref", "fieldId": "gear" }
```

如果 `schema.json` 沒有這個 `fieldId`，執行 `bun run system-pack check` 時會看到警告，預覽器也打不開這個包。網站則會略過這個欄位。

想讓欄位符合條件才出現，請把 `visibleWhen` 寫在這裡，不要寫在 `schema.json`。區塊也可以用：

```json
{ "type": "field-ref", "fieldId": "boatName", "visibleWhen": "{{hasBoat}}" }
```

`template.json` 的 `scopedStyles` 可以設定顏色、框線、間距和字型。先替區塊或欄位加上 `skald-user-` 開頭的 `customClass`，再替這個 class 寫樣式。不能用陰影、圖片和下載的字型。

## 怎麼引用欄位

寫法有三種，看用在哪裡：

| 用在 | 寫法 | 範例 |
| --- | --- | --- |
| `formula` | `[欄位]` | `=[grit]+1` |
| 清單列裡的 `formula` | 同一列用 `[@欄位]`，角色用 `[欄位]` | `=[@count]*[@weight]` |
| 加總清單的 `formula` | `[List.清單.欄位]` | `=SUM([List.gear.weight])` |
| `roll` | `{{@欄位}}` | `2d6+{{@grit}}` |
| `visibleWhen` | `{{欄位}}` | `{{hasBoat}}`、`{{age >= 18}}`、`{{class == 'diver'}}` |

`visibleWhen` 讀不到自動算出的欄位。
擲骰讀了不存在的欄位時，`bun run system-pack check` 和預覽頁都會提醒你。

## 公式

公式和試算表很像，以 `=` 開頭：

```json
"gritRoll": {
  "id": "gritRoll",
  "type": "computed",
  "label": "膽識（擲骰用）",
  "formula": "=[grit]+IF([playbook]=\"diver\",1,0)-IF([soaked],1,0)"
}
```

公式讀取的每個欄位都要有起始值：設定 `defaultValue`（`0`、`false` 或 `""`），或寫進 `default-data.json`。少了起始值，玩家填好之前，結果都會是空的。

```json
"soaked": { "id": "soaked", "type": "toggle", "label": "濕透", "defaultValue": false }
```

上面的公式讓潛水員 +1，打開「濕透」的人則 −1。想讓狀態影響擲骰，請用 `toggle`；公式讀不到 `conditions` 欄位的各個項目。

- **函式：** `ABS`、`AND`、`AVERAGE`、`CEILING`、`COUNT`、`FLOOR`、`IF`、`LOOKUP`、`MAX`、`MIN`、`NOT`、`OR`、`ROUND`、`ROUNDDOWN`、`ROUNDUP`、`SUM`。`ROUND`、`ROUNDDOWN` 和 `ROUNDUP` 要寫小數位數，例如 `ROUNDDOWN([str]/2,0)`。結果不會自動取整數。
- **運算子：** `+ - * / = <> < <= > >=`。文字要用雙引號包住。

### 清單加總

把清單的一整欄交給 `SUM`，寫成 `[List.<清單>.<欄位>]`：

```json
"carried": { "id": "carried", "type": "computed", "label": "總負重", "formula": "=SUM([List.gear.weight])" }
```

新增、修改或刪除一列，總和都會跟著變。只想加某幾列，或要先乘上數量，就在列裡放一個 `computed` 欄位，再加總它：

```json
{ "id": "load", "type": "computed", "label": "負重", "formula": "=IF([@stored],0,[@count]*[@weight])" }
```

```json
"carried": { "id": "carried", "type": "computed", "label": "總負重", "formula": "=SUM([List.gear.load])" }
```

- `AVERAGE`、`COUNT`、`MAX`、`MIN` 也可以讀一整欄。`COUNT` 算的是填了數字的列數。
- 一整欄只能放進這幾個函式，而且欄位要是數字。
- 沒填的列會略過。清單裡沒有任何數字時，結果是 0。
- 總和要放在角色本身的欄位。列裡的公式可以用 `[carried]` 讀它。

## 擲骰

```json
"roll": { "expression": "2d6+{{@gritRoll}}" }
```

| 寫法 | 結果 |
| --- | --- |
| `2d6+3` | 兩顆骰加三 |
| `4d6kh3`、`2d20kl1` | 取最高的三顆，或取最低的一顆 |
| `1d6!` | 擲出最大面就再擲一次並加上去 |
| `1d100<={{@stealth}}` | 和目標值比較，可用 `<=`、`>=`、`<`、`>`、`=` |

想讓玩家臨時加減值，可以在擲骰前加上選項。直接點會立刻擲骰；長按或按右鍵會先詢問。

```json
"roll": {
  "expression": "2d6+{{@gritRoll}}+{{@mod}}",
  "dialog": {
    "options": {
      "id": "mod",
      "label": "情況",
      "options": [
        { "label": "有人幫忙 +1", "value": 1 },
        { "label": "一片漆黑 -1", "value": -1 }
      ]
    }
  }
}
```

## 會改動欄位的按鈕與擲骰

要改動哪些欄位，寫在 `changes`。`action-button` 是按鈕，按下就改：

```json
"rest": {
  "id": "rest",
  "type": "action-button",
  "label": "休息",
  "changes": [
    { "field": "breath", "set": { "from": "breathMax" } },
    { "field": "supplies", "spend": 1 },
    { "field": "soaked", "set": false }
  ]
}
```

擲骰也能帶同樣的清單，擲的時候一起改：

```json
"roll": {
  "expression": "2d6+{{@gritRoll}}",
  "changes": [{ "field": "breath", "spend": 1 }]
}
```

每一項寫一個 `field`，再從下面選一種改法：

| 寫法 | 作用 |
| --- | --- |
| `"set": 3` | 把欄位改成這個值，可以是數字、`true`、`false` 或文字 |
| `"add": 2` | 加上這個數字，寫 `-2` 就是減。碰到欄位的上下限就停住 |
| `"spend": 1` | 夠扣才扣。不夠的話什麼都不改，骰子也不擲，並告訴玩家原因 |

- 想用另一個欄位的數字，就把數字換成 `{ "from": "breathMax" }`。讀到的是改動前的值。
- `field` 可以是 `number`、`resource`、`checkbox-track`、`toggle`、`text`，或單選的 `select`。
- 擲骰公式讀到的也是改動前的值。
- 按下按鈕後會列出改了什麼，玩家可以按「復原」。
- 只能看卡的人按不了按鈕，擲骰也不會改到這張卡。
- 用 Discord 機器人擲骰時，不會改動欄位。

如果有做不到的改動，`bun run system-pack check` 和預覽器都會提醒你。

## 替結果取名字

`dsl-roll-rules.json` 決定總和代表什麼結果：

```json
{
  "default": "tide",
  "rules": {
    "tide": {
      "type": "roll-over",
      "dice": "2d6",
      "totalRollDice": ["2d6"],
      "successLevels": [
        { "id": "strong", "label": "順潮", "condition": "{{@total >= 10}}", "style": "success" },
        { "id": "weak", "label": "逆流", "condition": "{{@total >= 7 && @total < 10}}", "style": "partial" },
        { "id": "miss", "label": "滅頂", "condition": "{{@total < 7}}", "style": "failure" }
      ]
    }
  }
}
```

請保留 `totalRollDice`。少了它，沒有目標值的擲骰只會顯示總和。只要擲的是這裡列出的骰子，都會套用這些名稱，所以隨機表請改用別種骰子。

預覽器的擲骰紀錄會顯示你取的名稱。

## 出錯的時候

`bun run system-pack check` 會檢查公式和樣式，並指出是哪個字：

```
reference_not_found /formulas/derived:breathMax: Unknown field reference [girt].
```

這裡是 `breathMax` 的公式把 `grit` 拼錯了。修改原始檔後重新建置，再到預覽器載入一次。
