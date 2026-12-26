# 劇本格式

[English](scenarios.md)

劇本包能放的每一種內容，各附一段範例。
講義的紙張樣式、公開宣傳和送出 PR 的步驟，見[劇本試稿與投稿](../CONTRIBUTING.md#劇本試稿與投稿)。

## 現在能拿劇本包做什麼

- **在自己的電腦檢查和試讀。** 不用帳號。
- **投稿。** 送出 PR，由維護者審查後上架。
- **還不能把私人劇本包匯入自己的桌**：只要含有講義、遭遇、牌組或擲骰表，就整包不能匯入。

## 檔案

```text
my-scenario/
  scenario.yaml
  zh-TW/chapters/01-arrival.md
  zh-TW/npcs/keeper.md
  zh-TW/locations/lighthouse.md
  zh-TW/mysteries/dark-lamp.md
  en/…                         另一種語言，檔案相同
  sheets/keeper.json           角色卡，檔名和 NPC 檔案相同
  images/harbour.webp          PNG、JPEG 或 WebP
  promotion/letter.css
```

必要的只有 `scenario.yaml` 和一個章節。
識別碼用小寫英文字母、數字和單個連字號。
章節檔名是編號、連字號，再接識別碼。
每種語言都要有相同的章節、場景、NPC、地點和案件。

上限：圖片 20 張，每張 2 MB；角色卡每張 64 KB；文字檔每個 256 KB；60 章、400 個場景。

## scenario.yaml

```yaml
schema: skald/scenario-src/v1
key: last-ferry
title: { zh-TW: 霧尾港末班船 }
summary: { zh-TW: 燈塔已經九天沒亮。 }
chapters: [arrival]
mysteries: [dark-lamp]
system: coc7e
defaultLocale: zh-TW
locales: [zh-TW]
licence: cc-by-4.0
credits: { zh-TW: [某某 文字] }
inventory: []
```

劇本若不限遊戲系統，就省略 `system`。

## 章節與場景

`zh-TW/chapters/01-arrival.md`：

````markdown
---
id: arrival
title: 傍晚的渡船
---

第一個場景之前，GM 要先知道的事。

## 上船

```scene
id: ferry
location: lighthouse
npcs: [keeper]
materials: [fog-table]
```

> 這段可以唸給玩家聽：船頭的小燈照得出三公尺的水面。

> [!gm] 真相
> 燈是守燈人自己熄的。

```npc keeper
```

守燈人躲在[燈塔](#location:lighthouse)裡。
他要是逃走，就回到[渡船](#ferry)。
````

- 每個 `##` 標題開始一個場景。`scene` 區塊緊接在標題下面。填了 `id`，場景改名或搬動後連結仍然有效。
- `materials` 列出這個場景用到的遭遇、牌組和擲骰表。講義和地圖不能列在這裡，請在內文寫出名稱。
- 要唸給玩家聽的文字，用一般的 `>` 引文。`> [!gm]` 是 GM 筆記，另外還有 `observation`（觀察）、`action`（行動）、`stress`（壓力）和 `sidebar`（補充）。方括號後面的字會成為標題。
- `npc` 或 `location` 區塊加上識別碼，會在文中顯示那張卡片。
- 連結：`#ferry` 連到場景，`#npc:keeper` 連到 NPC，`#location:lighthouse` 連到地點。網址要用 `https`。目前不能連到講義或地圖。
- `![圖片說明](images/harbour.webp)` 放一張圖。不能用 HTML 和核取清單。

章節是寫給 GM 看的。要交給玩家的文字，請放進講義。

## NPC 與預建角色

`zh-TW/npcs/keeper.md`：

```markdown
---
name: 老陳
role: npc
summary: 守燈人。已經九天沒睡好。
---

![戴毛線帽的老陳](images/keeper.webp)

**想要：** 沒有人去點燈。
```

`role` 填 `npc`、`creature`（怪物）或 `pregen`（預建角色）。
檔頭沒有頭像欄位，頭像請放在內文。

要附上可以擲骰的角色卡，就加上 `sheets/keeper.json`，並在 `inventory` 列一項。
最省事的做法是在預覽器裡把角色填好，按**匯出 JSON**，再把匯出的內容放進 `data`：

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
      zh-TW: { label: 帶著相機的記者, blurb: 你認得守燈人的字。 }
```

玩家選角前就看得到 `casting`，請別在裡面洩漏秘密。
角色卡的文字由各語言共用。
本機檢查不會核對系統欄位，請在預覽器打開角色卡，看數值有沒有出現。

## 地點

`zh-TW/locations/lighthouse.md`：

```markdown
---
name: 霧尾燈塔
image: images/lighthouse.webp
---

白色石塔，八十七級樓梯。
```

`image` 可以省略。

## 案件與線索

先在 `scenario.yaml` 的 `mysteries` 列出案件，再寫 `zh-TW/mysteries/dark-lamp.md`：

```markdown
---
title: 燈塔為什麼不亮？
clues:
  - key: photo
    title: 多了一道影子的照片
    detail: 三個人，四道影子。
    icon: photo
    image: images/photo.webp
---

寫給 GM：這些線索怎麼拼在一起。
```

`icon` 可填 `ticket`、`letter`、`key`、`clock`、`photo`、`document`、`object` 或 `place`。
`detail`、`icon` 和 `image` 都可以省略。
要給玩家看圖，可以用線索，也可以用[附圖的講義](../CONTRIBUTING.md#劇本試稿與投稿)。
在 `image` 同一層填 `imageWidth`（寬度百分比，填 20 到 100 的整數）和 `imageAlign`（`left`、`center` 或 `right`），也可以在本機預覽時按「調整圖片位置與寬度」。
圖片置中時，文字排在下方；靠左或靠右時，預設圖寬為 40%，空間夠寬就會在旁邊排文字。

## 地圖

```yaml
inventory:
  - kind: map
    key: harbour
    image: images/harbour.webp
    locales:
      zh-TW: { title: 霧尾港 }
```

要在圖上標地點，請用[試讀頁](#檢查與試讀)打開劇本，在**匯入清單**找到地圖，按**標地點**。在地圖上按一下就能新增地點，接著可以拖曳、命名，並決定誰看得到。按**存回 scenario.yaml**，只會寫入這張地圖的 `markers`：

```yaml
    markers:
      - key: lighthouse
        at: [42.5, 31]
        icon: flag
        visibility: public
        locales:
          zh-TW: { label: 燈塔, note: 已經九天沒亮。 }
```

- `at` 是地點在圖上的百分比位置，先寫離左邊多少，再寫離上面多少，最多三位小數。
- 沒寫 `visibility: public` 的地點，只有 GM 看得到。
- `icon` 可填 `pin`（預設）、`skull`、`coins`、`eye`、`flag`、`home`、`users`、`star`、`unknown` 或 `rumor`。
- `note`（說明）可以省略；要寫就每種語言都寫。

圖上若有秘密，請另外準備一張完整的地圖，讓 GM 到時候換上。

## 遭遇

```yaml
  - kind: encounter
    key: lamp-room
    mode: initiative
    locales:
      zh-TW: { title: 回音爬上燈室, publicTitle: 燈室, gmNote: 有人應聲才開始。 }
    participants:
      - { npc: echo, count: 1, hidden: true, locales: { zh-TW: { name: 門外的聲音 } } }
      - { count: 2, locales: { zh-TW: { name: 水手 } } }
```

`mode` 填 `initiative`、`popcorn`、`free` 或 `cards`；省略就照遊戲桌的設定。
`npc` 填 NPC 的識別碼。`hidden` 的參與者一開始不讓玩家看到。
玩家看不到 `title` 和 `gmNote`；`publicTitle` 的寫法見[劇本試稿與投稿](../CONTRIBUTING.md#劇本試稿與投稿)。

## 牌組

```yaml
  - kind: deck
    key: tide-cards
    locales: { zh-TW: { title: 潮汐牌 } }
    cards:
      - id: lamp
        image: images/card-lamp.webp
        locales: { zh-TW: { title: 燈, explanation: 下一次檢定得到一顆獎勵骰。 } }
```

`image` 和 `explanation` 可以省略。一副牌最多 200 張。

## 擲骰表

```yaml
  - kind: roll-table
    key: fog-table
    locales: { zh-TW: { title: 霧裡來了什麼 } }
    die: { kind: d6 }
    rows:
      - { min: 1, max: 4, value: { zh-TW: 遠遠的汽笛聲。 } }
      - { min: 5, max: 6, value: { zh-TW: 有人叫了你的名字。 } }
```

`die` 填 `{ kind: d6 }`、`{ kind: d66 }`，或 `{ kind: dN, sides: 20 }`，最多 100 面。
每個點數都要落在一列裡，而且只能有一列。

## 新桌的設定

GM 用這個劇本開新桌時，會套用這些設定：

```yaml
newTable:
  genre: neutral
  brightness: dark
  hiddenTabs: [calendar, relations]
  houseRules:
    zh-TW: 開桌前請先建立一個六格的「潮汐」時鐘。
```

- `genre` 填 `neutral`、`metropolitan`、`sci-fi`、`fantasy`、`medieval`、`eastern`、`hardboiled` 或 `cozy`。不能自訂遊戲桌的顏色。
- `brightness` 填 `light`、`dark` 或 `personal`（照每個人自己的設定）。只有 `neutral` 用得到這一項，其他主題的明暗是固定的。
- `hiddenTabs` 可以隱藏 `character`（角色卡）、`party`（隊伍）、`shelf`（筆記與講義）、`clocks`（時鐘）、`calendar`（月曆）、`turns`（行動順序）、`map`（地圖）、`relations`（關係）、`cases`（案件）、`rules`（規則書）、`scenario`（劇本）、`info`（資訊）和 `scene`（場景板）。

劇本包不能建立時鐘，也不能播音樂。需要的話，請寫在 `houseRules` 或內文裡，請 GM 準備。

## 檢查與試讀

先建立自己的劇本，再啟動本機伺服器：

```sh
bun run new scenario my-scenario --locale zh-TW --system coc7e
bun run dev
```

第一行會建立 `scenarios/drafts/my-scenario/`，裡面的 `scenario.yaml` 和一個章節已經可以編譯。劇本不限系統時，請省略 `--system`。Git 會略過 `scenarios/drafts/`，請在別處另存一份。
支援 YAML schema 的編輯器（例如裝了 YAML 擴充功能的 VS Code）會讀 `scenario.yaml` 的第一行：打字時列出可用的欄位、說明用途，並標出寫錯的地方。

開啟[試讀劇本](http://localhost:3100/zh-TW/scenario)，畫面會打開你最近改過的劇本。
每次存檔，頁面都會重新檢查整個資料夾，顯示編譯成功或失敗，並更新劇本。
編譯失敗時，頁面會列出問題在哪個檔案的哪一行或哪個欄位，並保留上一次成功的版本。按**複製問題清單**，可以拿去發問或交給 AI 助理修改。
新增劇本資料夾後，請重新整理頁面。

### 用表單新增內容

在**匯入清單**按**新增內容**，可以加講義、NPC、重要遭遇、自訂牌組或擲骰表。填好劇本的每一種語言，按**加進劇本**：內容會寫到 `scenario.yaml` 的 `inventory` 最後面，NPC 則存成自己的檔案，畫面隨即更新。檔案的其他部分不會變動。之後要修改，請直接改檔案。

### 和 AI agent 一起寫

在 SDK 資料夾啟動你的 agent，請它和你一起寫劇本。[writing-scenarios](../.agents/skills/writing-scenarios/SKILL.md) 技能說明了合作方式：agent 改檔案，你在試讀頁看結果。
想改哪裡，就在頁面上選取那段文字，按**和 agent 討論**，寫下要怎麼改。agent 會收到你的留言和選取的文字，並在同一個地方回覆。
agent 用 `bun run feedback wait` 收留言，用 `bun run feedback reply "…"` 回覆，所以只要能執行指令的 agent 都能用。留言也會出現在執行 `bun run dev` 的終端機。
對話只存在你電腦的 `.skald/` 裡，Git 會略過。

### 其他檢查方式

劇本放在別處時，可以按**開啟本機 ZIP**。壓縮整個劇本資料夾，或只壓縮裡面的檔案，都可以。

要在終端機檢查，執行 `bun run check:scenario scenarios/drafts/my-scenario`，檢查項目相同。

試讀頁會顯示內文、卡片、地圖、角色卡、講義和公開宣傳。
**匯入清單**會列出每個遭遇、牌組和擲骰表的內容，**分頁**會列出新桌的設定；這裡不能實際操作。
