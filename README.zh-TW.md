# Skald SDK

[English](README.md)

[Skald](https://skald.tw) 是桌上角色扮演遊戲（TRPG）的輔助工具，可以管理角色卡、擲骰和開團。
本儲存庫包含 Skald 的角色卡 SDK、Fate Condensed、D&D 2024（SRD 5.2.1）與《克蘇魯的呼喚》第七版三套遊戲系統，以及本機預覽器。

## 快速開始

請使用 [Bun](https://bun.sh) 1.4.4（CI 使用的版本）和 [Node.js](https://nodejs.org) 24。
在儲存庫根目錄執行：

```sh
bun install
bun run ci
```

`bun run ci` 會檢查型別和程式碼、執行測試，並建置預覽器。
要以開發模式啟動預覽器，請執行：

```sh
bun run dev
```

開啟 [localhost:3100/zh-TW](http://localhost:3100/zh-TW) 或 [localhost:3100/en](http://localhost:3100/en)，選擇遊戲系統。
預覽器有遊玩、編輯與列印三種模式，角色資料的改動會儲存在瀏覽器中。
[預覽器指南](apps/previewer/README.md)列出各模式的網址和送出 PR 前的檢查步驟。

## 預覽系統擴充包

想做自己的遊戲系統，先照[系統擴充包](docs/system-packs.zh-TW.md)試玩附帶的《提燈人》，再複製它的來源檔來改。

## 試讀範例劇本

執行 `bun run dev`，開啟[試讀劇本](http://localhost:3100/zh-TW/scenario)，就能切換兩部完整的劇本：

- [《婆婆的春日大掃除》](scenarios/examples/dnd-aid-the-elderly/scenario.yaml)：D&D 2024，一到三名玩家，約兩到三小時。
- [《異樣的光》](scenarios/examples/coc-in-a-different-light/scenario.yaml)：《克蘇魯的呼喚》七版，三到四名玩家，兩到三次跑完。角色可以直接用《克蘇魯的呼喚》第七版的角色卡打開。

要寫自己的劇本，先看[劇本格式](docs/scenarios.zh-TW.md)：每種內容都有範例，也說明劇本包目前能做什麼。
檢查和投稿的步驟在[劇本試稿與投稿](CONTRIBUTING.md#劇本試稿與投稿)。

## 畫面

![D&D 2024 遊戲桌（GM 視角）：桌務、角色卡、聊天與擲骰](docs/screenshots/zh-TW/table-gm.webp)

| | |
|---|---|
| ![D&D 2024 角色卡遊玩畫面](docs/screenshots/zh-TW/sheet-play.webp) | ![D&D 2024 建角精靈](docs/screenshots/zh-TW/wizard.webp) |
| D&D 2024 角色卡 | 建角精靈 |
| ![D&D 2024 列印預覽](docs/screenshots/zh-TW/print.webp) | ![Fate Condensed 角色卡](docs/screenshots/zh-TW/fate-sheet.webp) |
| 列印預覽 | Fate Condensed 角色卡 |
| ![手機版角色卡](docs/screenshots/zh-TW/mobile.webp) | ![深色模式](docs/screenshots/zh-TW/dark.webp) |
| 手機版 | 深色模式 |

## 儲存庫結構

| 路徑 | 內容 |
| --- | --- |
| [`packages/`](packages/) | 角色卡 SDK（結構處理工具、渲染器和列印元件）、共用型別、擲骰與公式。 |
| [`systems/`](systems/) | 系統外掛：Fate Condensed 和 D&D 2024 附規則資料，另有[《克蘇魯的呼喚》第七版](systems/coc7e/README.md)角色卡。 |
| [`apps/previewer/`](apps/previewer/) | 在本機試用角色卡、試讀劇本的 Next.js 應用程式。 |
| [`scenarios/examples/`](scenarios/examples/) | 範例劇本。 |
| [`scripts/`](scripts/) | 儲存庫的檢查指令碼，包括受保護路徑檢查。 |

## 新增系統或修改角色卡

- 修改角色卡的欄位時，從該系統的 `schema.json` 和 `template.json` 下手。這裡附的角色卡，遊玩和編輯畫面由 `systems/<名稱>/sheet/` 裡的元件繪製，在頁面上新增的區塊，畫面上可能看不到。以克蘇魯的呼喚角色卡來說，新欄位放進 `credit-gear-assets` 區塊，遊玩和列印時會出現；放進 `basic-info-fields`，編輯時看得到，遊玩時看不到。改標籤時，也要搜尋該系統的 `messages/` 資料夾，因為編輯畫面可能另有一份文字。[Fate Condensed 資料](systems/fate/data/fate-condensed/)示範如何定義欄位，再用範本安排版面；欄位與版面的格式見[結構與範本型別][sheet-types]。
- 新增系統時，可以參考 [Fate 外掛](systems/fate/plugin.ts)。依照 [`SystemPlugin` 介面][plugin-contract]實作，讓 `loadBuiltinData` 傳回符合 [`BuiltinLocalSystemData`][builtin-data] 型別的結構、範本與預設角色資料，並在[預覽器的系統登錄檔](apps/previewer/lib/systems.ts)註冊外掛。
- 在預覽器的遊玩、編輯及列印模式中檢查角色卡。
- 要撰寫 D&D 2024 內容包、檢查它並在預覽器載入，見[內容包](docs/content-packs.zh-TW.md)。

## 編寫雙面講義

講義（`handout`）的正面填在 `body`，背面填在 `back`，只要單面就省略 `back`。
每種語言可以分開設定。[劇本試稿與投稿](CONTRIBUTING.md#劇本試稿與投稿)示範如何只在繁中版的背面附上譯文。
講義要像剪報、日記或書信，可以加上[`style`](CONTRIBUTING.md#劇本試稿與投稿)。
試稿時可在預覽器翻面檢查，講義會畫在指定的紙張上。私人劇本包只要附有講義，不論單面或雙面，目前仍然整包不能匯入遊戲桌。

## 為劇本裡的遭遇命名

劇本包可以附上遭遇、牌組和擲骰表。
桌主匯入官方劇本時，這些素材會跟著其他內容一起上桌，只有 GM 看得到。
私人劇本包只要含有其中一項，目前仍然整包不能匯入。

在遊戲桌上，只有 GM 看得到遭遇的 `title`。
遭遇開始後，玩家看到的是 `publicTitle`；若省略這個欄位，繁體中文介面顯示「遭遇」，英文介面顯示「Encounter」。
投稿檔案是公開的，任何人都能在檔案裡讀到這兩個名稱和主持備註。
`scenario.yaml` 的欄位寫法和檢查指令見[劇本試稿與投稿](CONTRIBUTING.md#劇本試稿與投稿)。

## 貢獻方式

提交 PR 前請先讀[貢獻指南](CONTRIBUTING.md)。
較大的改動請先開 issue 討論；PR 若含第三方素材，請註明來源與授權。
首次提交 PR 時，請依 cla-assistant 的提示簽署[貢獻者授權協議（CLA）](CLA.md)。
PR 必須經 [CODEOWNERS 所列的維護者](CODEOWNERS)審查，並通過 CLA、受保護路徑和 CI 檢查（型別、程式碼檢查、測試與預覽器建置）。

## 授權與來源標示

本專案採 [Apache-2.0 授權](LICENSE)，第三方素材沿用各自的授權。
D&D SRD 5.2.1 素材採 CC BY 4.0，Fate SRD 素材採 CC BY 3.0。
兩部完整的範例劇本不適用 Apache-2.0：《婆婆的春日大掃除》採 CC BY-SA 4.0，《異樣的光》採 CC BY-NC-SA 4.0，不得用於商業用途。改作後公開任一部，都須採用相同授權，或 Creative Commons 列為相容的授權。
Game-Icons.net 圖示採 CC BY 3.0，另有標為 CC0 或公有領域的圖示。
完整來源標示見 [NOTICE](NOTICE)，商標使用條款見 [TRADEMARKS.md](TRADEMARKS.md)。
本儲存庫不能再散布的文字，例如你擁有的書中的內容，應放在每位玩家自己保管的內容包；兩者的界線見[內容包](docs/content-packs.zh-TW.md)。

[sheet-types]: packages/types/src/schema.ts
[plugin-contract]: packages/sheet-sdk/src/modules/systems/domain/system-plugin.ts
[builtin-data]: packages/sheet-sdk/src/modules/systems/domain/builtin-local-system-data.ts
