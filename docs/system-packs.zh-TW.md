# 系統擴充包

[English](system-packs.md)

## 第一次預覽

[提燈人](../packages/sheet-sdk/src/scripts/system-pack/example/)是一個可直接試玩的範例。請在 SDK 根目錄執行：

```sh
bun run system-pack build packages/sheet-sdk/src/scripts/system-pack/example --out lantern.json
bun run system-pack check lantern.json
bun run dev
```

開啟 <http://localhost:3100/zh-TW/pack>，選擇 `lantern.json`。在編輯模式改角色名，切回遊玩模式擲一次力量，再查看擲骰紀錄。打開規則速查，從「基本規則」點進「出身」，或搜尋「燈油」；列印預覽則可查看改名後的角色卡。重新整理會清除這次載入的包和修改。

若檔案無法載入，頁面會列出問題代碼、JSON 指標與原因。例如 `/manifest/version` 指的是 `manifest` 裡的 `version`。修改來源檔後重新打包，不要直接改產生的 `lantern.json`，否則內容會與雜湊不符。

離線預覽不執行創角精靈。請在網站匯入後查看匯入報告，再用擁有者帳號試跑創角。

## 寫自己的系統

從範例複製一份開始，再啟動預覽器：

```sh
bun run new system my-game "我的遊戲"
bun run dev
```

第一行會用你的 ID 和名稱建立 `system-packs/my-game/`。把 `system.json` 裡的 `description` 和 `notice` 換成你自己的介紹和聲明，再開啟 <http://localhost:3100/zh-TW/pack>，頁面會打開你最近改過的擴充包。
每次存檔，頁面都會重新打包，顯示編譯成功或失敗，並換上新的角色卡。你填過的角色資料會留著。
打包失敗時，頁面列出的錯誤和 `bun run system-pack build` 相同，並保留上一張能用的角色卡。
新增資料夾後，請重新整理頁面。Git 會略過 `system-packs/`，請在別處另存一份。

想和 AI agent 一起寫，就在 SDK 資料夾啟動你的 agent，請它和你一起做系統。[writing-systems](../.agents/skills/writing-systems/SKILL.md) 技能說明了合作方式：agent 改檔案，你試用角色卡。
想改哪裡，就選取那段文字，按**和 agent 討論**，寫下要怎麼改。agent 會在同一個地方回覆。對話只存在你電腦的 `.skald/` 裡。

## 來源檔與格式

`skald/system-pack/v1` 描述一套完整的遊戲系統。若只要替內建系統增加條目，請改用[內容包](content-packs.zh-TW.md)；兩種檔案不能混用。

擴充包的資料夾裡有這些檔案，可以一次改一個：

| 來源 | 用途 |
| --- | --- |
| `system.json` | 設定名稱、版本、分類與內容語言。`id` 會成為 `manifest.packId`；更新同一套包時保留這個值。 |
| `schema.json`、`template.json`、`default-data.json` | 依序定義角色欄位、排列方式與初始值。遊玩、編輯與列印共用這份範本。 |
| `dsl-roll-rules.json`、`roll-macros.json` | 選用。定義擲骰規則與巨集。 |
| `game/*.json` | 可供角色卡或精靈讀取的遊戲資料。 |
| `rules/*.md` | 規則全文。打包時會把標題轉成章節，可用 `#basics` 這類連結指向章節識別碼。 |
| `entries/*.md`、`entries/*.json` | 每個檔案是一組條目，例如行動或裝備。可用 `entry:moves/brace` 指向 `moves` 裡的 `brace`。 |
| `wizard.json`、`field-migration.json` | 選用。前者定義創角步驟；後者描述更新範本時的欄位遷移。 |

`schema.json` 和 `dsl-roll-rules.json` 的寫法，見[欄位、公式與擲骰](sheet-fields.zh-TW.md)，裡面有範例。

最小的 `wizard.json` 只有一個步驟，用來填角色卡的一個欄位。這裡是名為 `vehicle` 的 `select` 欄位：

```json
{
  "$schema": "skald/wizard/v1",
  "steps": [
    { "id": "ride", "type": "fill", "title": "你騎什麼車？", "inputs": [{ "target": { "field": "vehicle" }, "required": true }] }
  ]
}
```

其他步驟種類都列在 [wizard.schema.json](../packages/sheet-sdk/src/data/schemas/wizard.schema.json)。

一套包只用一種內容語言；預覽器切換語言不會翻譯規則。包內不能放程式碼、HTML、圖片或 CSS `url()`。圖示可使用內建 Game-Icons，規則內文可連到 HTTPS 網址。

用 `bun run system-pack build <來源目錄> --out my-game.json` 產生含雜湊的 JSON 檔，再用 `bun run system-pack check my-game.json` 檢查。檢查通過表示檔案格式、雜湊與包內連結沒有問題，角色卡的公式和樣式也能用；沒通過時，會指出是哪個字或哪個樣式有問題。網站匯入時還會再檢查一次。精靈的結構可離線檢查，步驟是否能讀到所需資料則要上站驗證；精靈介面也只能在網站試跑。
