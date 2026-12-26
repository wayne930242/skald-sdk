# Contributing

Thanks for helping. This repository holds the Skald sheet SDK, two open systems, Fate Condensed
and D&D 2024 (SRD 5.2.1), and a Call of Cthulhu 7e character sheet. The maintainer reads every diff before merging.

## What we accept

- Scenarios and their assets, in a data-only pull request (see below).
- Bug fixes, tests, docs, and accessibility fixes.
- Improvements to the sheet SDK, the previewer, the Fate Condensed and D&D 2024 SRD systems, and the Call of Cthulhu 7e sheet's
  fields, layout and controls.
- New systems whose rules text and data you wrote yourself, whose licence allows commercial use and relicensing with this project (for example CC-BY, CC0, MIT), or that a publisher's fan or community content policy allows here (below).

## What we never accept

Provenance is the one hard rule. Do not contribute:

- text, tables, or art from commercial publisher books, or anything else a publisher has not allowed
  for this use, by a licence or by a fan or community content policy (below);
- translations or data under non-commercial or share-alike licences (such as CC BY-NC-SA), translations
  you did not write yourself, or any unlicensed publisher text;
- content pack files, or text from one. Text you may use at your own table but not redistribute belongs
  in a content pack that each player keeps for themselves: see [docs/content-packs.md](docs/content-packs.md).

State the source and licence of anything not written by you in the pull request. D&D rules content comes
from SRD 5.2.1 (CC-BY-4.0) and Fate content from the Fate SRD (CC-BY-3.0), unless a fan or community
content policy covers it as below. Give the attribution for new third-party material in the pull
request; the maintainer adds it to `NOTICE`. CC-BY data keeps its attribution.

## Material under a fan or community content policy

Some publishers let fans share parts of their games under a fan or community content policy. Such
material may become built-in content when the policy allows it to be redistributed in a project like
this one, which means both:

- a free, public, open-source repository that anyone can copy, under Apache-2.0 for its code; and
- the Skald service at skald.tw, where built-in content is free for everyone to read, and which also
  sells memberships.

Many policies allow non-commercial fan works only, or forbid content behind a paywall or in software
others can copy; read the policy with both uses in mind. In the pull request, link the policy, quote
the terms that allow the use, and give the notice it asks for; the maintainer adds the notice to
`NOTICE`. Such material keeps the publisher's terms: it is not relicensed under Apache-2.0, and it
leaves the repository if the publisher withdraws or narrows the policy.

## Contributor licence

Sign the CLA (`CLA.md`) when the cla-assistant.io bot asks on your first pull request; its
`license/cla` check stays red until you do. You keep
your copyright; the licence lets the maintainer use your work in this repository and in the
private Skald service.

## Check and submit a scenario

[Scenario format](docs/scenarios.md) shows every part of a pack with an example.

From the SDK root, run both examples without a login or database:

```bash
bun install --frozen-lockfile
bun run check:scenario scenarios/examples/low-tide
bun run check:scenario scenarios/examples/low-tide-cited
```

Both pilots have the same Echo Sounding stunt in `sheets/pilot.json`.
Compare the `pilot` entry under `inventory` in each `scenario.yaml`:

- [Low Tide](scenarios/examples/low-tide/scenario.yaml) lists the scenario as the source, with its credits and licence.
- [The Sunken Bell](scenarios/examples/low-tide-cited/scenario.yaml) adds `citations` with `field: Echo Sounding`, `book: The Ferryman's Almanac` and `locator: p. 9`.
  The book is fictional.
  Omit `citations` to leave out the book reference without changing the stunt.

For a handout in `scenario.yaml`, put the front in `body` and the optional reverse in `back`.
Choose separately for each language: the English note below is one-sided, while the Traditional Chinese edition has a translation on the back.
Each side takes plain text (up to 32,768 UTF-16 code units) and preserves line breaks.
Omit `back` rather than leaving it blank.
Players who receive the handout can read both sides, so keep GM notes elsewhere.

`style` picks the paper that the page is on at the table, for both sides and every language: `clipping`, `journal`, `letter`, `note`, `typed` (forms, reports, telegrams) or `book`.
Omit it for a plain page.
Any other value fails the check.

```yaml
inventory:
  - kind: handout
    key: note
    style: note
    locales:
      en: { title: Note, body: Meet me at the pier. }
      zh-TW: { title: 紙條, body: Meet me at the pier., back: 到碼頭找我。 }
```

To put a picture above the text on the front, add `image` with a file from `images/`.
Every language shows the same picture, so avoid words in it.
`caption` is optional: one line of up to 200 characters, in every language or in none.
A handout takes one picture, and the back takes text only.

```yaml
inventory:
  - kind: handout
    key: pier-photo
    style: clipping
    image: images/pier.webp
    locales:
      en: { title: Clipping, caption: The pier last spring., body: Ferry fails to return }
      zh-TW: { title: 剪報, caption: 去年春天的碼頭。, body: 渡輪未歸 }
```

A scenario pack can include encounters, decks and roll tables.
When a table owner imports an official scenario, they reach the table with its other material, and only the GMs see them.
A private pack that includes any of them still can’t be imported, not even in part.

For an encounter in `scenario.yaml`, give the GM a `title` that identifies the scene.
At the table, only the GM sees that title.
Once the encounter starts, players see `publicTitle` instead.
Give it 1–80 characters in every language of the scenario, or omit it in all languages.
If you omit it, players see “Encounter” in English or 「遭遇」 in Traditional Chinese.
Neither name appears in the public listing, reader or search results.
The files you submit are public, so anyone can read both titles and the GM notes in `scenario.yaml`.

```yaml
inventory:
  - kind: encounter
    key: pier
    locales:
      en: { title: Smugglers in the fog, publicTitle: At the pier }
      zh-TW: { title: 霧中的走私客, publicTitle: 碼頭邊 }
    participants:
      - count: 2
        locales:
          en: { name: Stranger }
          zh-TW: { name: 陌生人 }
```

### Write the public introduction

A scenario can carry a public introduction for its own page, separate from the text only the GM reads.
Skald checks and stores it, and shows it to the admin who reviews your scenario.
For now only official scenarios have a public page.
Preview yours in the scenario previewer, where the text sits on the same dark or letter background as on Skald.
Write as if anyone can read it, even if the scenario stays private, so leave out what players should discover.
The files in a public submission can be read by everyone too.

Add `promotion` to `scenario.yaml`, with an entry for every language of the scenario.
[Low Tide](scenarios/examples/low-tide/scenario.yaml) is a complete example.

```yaml
promotion:
  images: [images/cover.webp]
  locales:
    en:
      teaser: The last ferry is waiting, and a bell is ringing where no boat should be.
      title: Low Tide
      players: 2–4 players
      duration: 2–3 hours
      credit: A. Writer · CC BY 4.0
      theme: letter
      cover: { asset: images/cover.webp, alt: A brass bell on an empty pier }
      css: promotion/letter.css
```

| Field | What to write |
| --- | --- |
| `teaser` | Required. The introduction, up to 1000 characters. |
| `title`, `subtitle` | Up to 120 characters each. |
| `kicker` | A short line above the title, up to 100 characters. |
| `players`, `duration` | How many people and how long, up to 80 characters each. |
| `credit` | Authors and licence, up to 500 characters. |
| `version` | Your own version label, up to 40 characters. |
| `theme` | `paper` (the default) or `letter`. |
| `animation` | `cat-letter`, a cat delivering the letter. It uses the `letter` theme unless you set another. |
| `cover` | `asset` is an image in `images/` and `alt` describes it. Both are required. |
| `css` | A file named `promotion/<name>.css`. Languages can share one. |

Only `teaser` is required; Skald never fills an empty field from the scenario.

`promotion.images` lists every image you make public.
A cover or CSS background must be on that list, even if the scenario already uses the image.
Use PNG, JPEG or WebP; export an SVG drawing to one of these first.

The CSS can style `.letter`, `.kicker`, `.title`, `.subtitle`, `.cover`, `.teaser` and `.details`.
It accepts colours, fonts, text size and alignment, spacing, rounded corners and background images.
Selectors for anything else, `@` rules, `!important`, CSS variables and web addresses are refused.
`bun run check:scenario` prints the file and line of the first problem.

### Copy, check and submit

Move your finished draft from `scenarios/drafts/<id>/` to `scenarios/submissions/<id>/`. Without a draft, copy `low-tide` or `low-tide-cited` there, leaving the example intact.
The two complete scenarios beside them show a finished pack, but their licences (SA and NC-SA) rule out a submission based on them.
Use up to 64 lowercase ASCII letters and digits separated by single hyphens, and set `key` to that ID if present.
Keep `scenario.yaml` at the top of that folder and use the same chapter, scene and NPC IDs in each language.
Run `bun run check:scenario scenarios/submissions/<id>` with the actual folder name.
For an error report, include the SDK version, format, scenario hash and file location printed by the command.
A missing system still permits format and reference checks.
The command lists skipped system checks and rejects scene boards without a provider.

Local trials allow compatible NC and SA licences.
[CLA §4](CLA.md) excludes both from public submissions, including adaptations, images and seeds.
A `seeds/pack.yaml` without `licence` inherits the scenario licence.
Identify each asset's source and terms in the PR for manual review.
Commit only regular, non-executable scenario files and assets together, without links, content packs or code.
Check committed changes from a trusted SDK checkout containing both commits:

```bash
bun run check:submissions "$(git rev-parse origin/main)" "$(git rev-parse HEAD)"
```

The checker reads Git objects, so uncommitted edits do not count.
Maintainers review and merge scenario PRs in this repository.

To take your scenario down, open a PR that deletes its whole `scenarios/submissions/<id>/` folder and changes nothing else.
After a maintainer approves and merges it, the scenario is delisted from Skald.
Tables that already use it keep its content, and the files stay in the Git history.

## Code workflow

1. Open an issue first for anything larger than a small fix.
2. Fork, branch, and keep each pull request to one change.
3. Run `bun install --frozen-lockfile`, then `bun run ci` (typecheck, lint, tests and the previewer build) before you push, and
   check the sheets you changed in the previewer (`bun run dev`, see `apps/previewer/README.md`).
4. Fill in the pull request template, including provenance.

How a code PR lands: the maintainer imports accepted code pull requests into the private source
repository, and they reappear in this repository's history under your author line. The pull request
is then closed with "Landed in <commit>"; a closed PR is not a rejection. Changes to dependencies,
lockfiles, configuration, scripts or CI, and binary files, need prior agreement in an issue or the
maintainer refuses them.

Rules for files:

- Generated data and overlay files (including `NOTICE`) are read-only, and CI fails a pull request
  that edits them: `.github/protected-paths.json` lists them, and
  `bun scripts/check-protected-paths.ts origin/main` runs the same check locally. Report data errors
  in an issue, and give attributions for new material in the pull request; the maintainer updates
  `NOTICE`.
- User-facing strings go through next-intl messages in both `zh-TW` and `en`. Chinese text is
  Traditional Chinese, never Simplified.
- Regenerating the Fate rules corpus needs `--zh <pinned MDX blob>` from outside this repository;
  ask in your issue if you need it.
- Code for the SDK must not import Supabase or read environment variables. Reach the host through
  the ports in `modules/systems`.
- Never commit a content pack file. `bun run ci` runs `bun run check:packs`, which fails on any pack
  file except the documented example.

## Thank-you for contributions

Accepted contributions may earn a discretionary membership thank-you from the maintainer: usually 30
days, at most 90 for large work. It is not payment and is not guaranteed. To opt in, add your Skald
ID (profile page, 投稿 tab) to the pull request. A pull request is public: adding your Skald ID
links your GitHub and Skald accounts publicly. Leaving it blank is fine.

## Conduct and security

See `CODE_OF_CONDUCT.md`. Report security problems privately as described in `SECURITY.md`, not in a public issue.

---

## 貢獻指南（繁體中文）

感謝你願意幫忙。本儲存庫包含 Skald 角色卡 SDK，Fate Condensed 與 D&D 2024
（SRD 5.2.1）兩套開放系統，以及《克蘇魯的呼喚》第七版角色卡。維護者會逐一閱讀每個 diff 後才合併。

**來源是唯一的硬性規則。** 請勿貢獻：商業出版品的文字、表格或美術，以及其他出版商未以授權或粉絲、社群創作政策允許用於此處的內容；非商業或相同方式分享授權（例如 CC BY-NC-SA）的翻譯或資料、
非你自己撰寫的翻譯，以及任何未經授權的出版商文字；內容包檔案或其中的文字。你可以在自己牌桌上使用、但不能再散布的文字，應放在每位玩家自己保管的內容包，見 [docs/content-packs.zh-TW.md](docs/content-packs.zh-TW.md)。
非你自己撰寫的內容，請在 PR 中註明來源與授權。
D&D 規則內容來自 SRD 5.2.1（CC-BY-4.0），Fate 內容來自 Fate SRD（CC-BY-3.0），粉絲或社群創作政策涵蓋的素材除外；其他來源須允許商業使用並可與本專案一併再授權（如 CC-BY、CC0、MIT）。

**粉絲或社群創作政策涵蓋的素材：** 政策允許在這類專案中再散布時，可以收錄為內建內容。「這類專案」同時指兩件事：一是免費、公開、任何人都能複製的開放原始碼儲存庫（程式碼採 Apache-2.0）；二是 skald.tw 服務，內建內容任何人都能免費閱讀，而服務同時販售會員方案。
許多政策只允許非商業的粉絲創作，或禁止把內容放在付費牆後或他人可複製的軟體中，請同時對照這兩種用途閱讀政策。請在 PR 中附上政策連結、引用允許此用途的條文，並提供政策要求的標示，由維護者加入 `NOTICE`。這類素材沿用出版商的條件，不會改以 Apache-2.0 再授權；出版商撤回或縮小政策時，素材會從儲存庫移除。

首次提交 PR 時，請依 cla-assistant.io 機器人的指示簽署 CLA（`CLA.md`）。你保有著作權。

### 劇本試稿與投稿

劇本包的每一種內容怎麼寫，見[劇本格式](docs/scenarios.zh-TW.md)。

在 SDK 根目錄執行 `bun install --frozen-lockfile`，不用登入或啟動資料庫就能試稿。

```bash
bun run check:scenario scenarios/examples/low-tide
bun run check:scenario scenarios/examples/low-tide-cited
```

兩份範例的領航員都有「回聲探測」，能力寫在 `sheets/pilot.json`。
對照兩份 `scenario.yaml` 裡 `inventory` 下的 `pilot`：

- [《退潮》](scenarios/examples/low-tide/scenario.yaml) 只標劇本來源、署名與授權。
- [《沉鐘》](scenarios/examples/low-tide-cited/scenario.yaml) 另在 `citations` 填上能力名稱（`field`）、虛構書名（`book`）與第 9 頁（`locator`）。
  省略 `citations` 就不列書目，能力照常使用。

在 `scenario.yaml` 編寫講義時，正面填在 `body`，背面填在 `back`。
每種語言可以分開設定，像下面這張紙條，英文版只有正面，繁中版翻到背面就能讀到譯文。
兩面都用純文字，各限 32,768 個 UTF-16 編碼單元，換行會保留。
只寫正面就省略 `back`，不能留白。
收到講義的玩家看得到兩面，請把主持備註寫在別處。

`style` 決定這一頁在遊戲桌上用哪種紙，兩面和各語言共用：`clipping`（剪報）、`journal`（日記）、`letter`（書信）、`note`（字條）、`typed`（打字文件，如公文、報告、電報）、`book`（書頁）。
省略 `style` 就是一般文件。
填其他值，檢查不會通過。

```yaml
inventory:
  - kind: handout
    key: note
    style: note
    locales:
      en: { title: Note, body: Meet me at the pier. }
      zh-TW: { title: 紙條, body: Meet me at the pier., back: 到碼頭找我。 }
```

要在正面的文字上方放一張圖，請加上 `image`，填 `images/` 裡的檔案。
各語言共用同一張圖，圖上最好不要有字。
`caption`（圖說）可以省略；要寫就每種語言都寫，限一行、200 個字元。
一份講義只能放一張圖，背面只能放文字。

```yaml
inventory:
  - kind: handout
    key: pier-photo
    style: clipping
    image: images/pier.webp
    locales:
      en: { title: Clipping, caption: The pier last spring., body: Ferry fails to return }
      zh-TW: { title: 剪報, caption: 去年春天的碼頭。, body: 渡輪未歸 }
```

劇本包可以附上遭遇、牌組和擲骰表。
桌主匯入官方劇本時，這些素材會跟著其他內容一起上桌，只有 GM 看得到。
私人劇本包只要含有其中一項，目前仍然整包不能匯入。

在 `scenario.yaml` 的 `inventory` 裡編寫遭遇（`kind: encounter`）時，請在 `locales` 下填寫 `title`，例如「霧中的走私客」。
在遊戲桌上，只有 GM 看得到這個名稱。
遭遇開始後，玩家看到的是 `publicTitle`，例如「碼頭邊」。
若要填 `publicTitle`，每種語言都要填 1 到 80 個字元；也可以每種語言都省略。
省略時，玩家在繁體中文介面看到「遭遇」，在英文介面看到「Encounter」。
公開的劇本介紹、閱讀器和搜尋結果都不會顯示這兩個名稱。
投稿檔案是公開的，任何人都能在 `scenario.yaml` 讀到這兩個名稱和主持備註。

#### 撰寫公開宣傳

劇本可以附上公開宣傳，放在劇本自己的宣傳頁，與只給 GM 看的正文分開。
Skald 會檢查並保存這些內容，審核劇本的管理員也看得到。
目前只有官方劇本有公開的宣傳頁。
在劇本預覽器可以先看成品，深色底或信紙底都和 Skald 上一樣。
即使劇本不公開，也請當作任何人都讀得到，別寫出要留給玩家發現的事。
公開投稿的檔案同樣人人可讀。

在 `scenario.yaml` 加入 `promotion`，劇本的每種語言都要填一份。
完整範例見[《退潮》](scenarios/examples/low-tide/scenario.yaml)。

```yaml
promotion:
  images: [images/cover.webp]
  locales:
    zh-TW:
      teaser: 末班渡船還在等人，不該有船的地方卻傳來鐘聲。
      title: 退潮
      players: 2 到 4 位玩家
      duration: 2 到 3 小時
      credit: 作者姓名 · CC BY 4.0
      theme: letter
      cover: { asset: images/cover.webp, alt: 空無一人的碼頭，掛著一口銅鐘 }
      css: promotion/letter.css
```

| 欄位 | 填寫內容 |
| --- | --- |
| `teaser` | 必填。介紹文字，最多 1000 個字元。 |
| `title`、`subtitle` | 標題與副標題，各最多 120 個字元。 |
| `kicker` | 標題上方的短句，最多 100 個字元。 |
| `players`、`duration` | 人數與遊玩時間，各最多 80 個字元。 |
| `credit` | 作者與授權，最多 500 個字元。 |
| `version` | 作者自訂的版本名稱，最多 40 個字元。 |
| `theme` | `paper`（預設）或 `letter`。 |
| `animation` | `cat-letter`，貓咪送信的動畫。未另選主題時使用 `letter`。 |
| `cover` | `asset` 填 `images/` 裡的圖片，`alt` 描述畫面，兩項都要填。 |
| `css` | 檔名為 `promotion/<名稱>.css`，各語言可以共用。 |

只有 `teaser` 必填。沒填的欄位會留空，Skald 不會從劇本取內容來補。

`promotion.images` 要列出所有公開的圖片。
封面和 CSS 背景圖都必須列在這裡，劇本已經用到的圖片也一樣。
圖片可用 PNG、JPEG 或 WebP；SVG 圖稿請先轉成其中一種。

CSS 可以設定 `.letter`、`.kicker`、`.title`、`.subtitle`、`.cover`、`.teaser` 和 `.details`，調整顏色、字型、文字大小與對齊、間距、圓角和背景圖。
其他選擇器、`@` 規則、`!important`、CSS 變數和網址都不能用。
`bun run check:scenario` 會列出第一個問題所在的檔案與行號。

#### 複製、檢查與投稿

把寫好的草稿從 `scenarios/drafts/<id>/` 移到 `scenarios/submissions/<id>/`。沒有草稿時，把 `low-tide` 或 `low-tide-cited` 複製過去，保留原範例。
旁邊兩部完整劇本可以參考成品的寫法，但授權分別是相同方式分享與非商業，不能改成投稿。
識別碼最多 64 個字元，使用小寫英文字母與數字，字組之間可用單一連字號相隔。
把 `scenario.yaml` 放在這個目錄下，若填 `key`，須與目錄的識別碼相同。
各語言共用章節、場景與 NPC 識別碼。
將 `bun run check:scenario scenarios/submissions/<id>` 的 `<id>` 換成實際目錄名稱即可檢查。
回報問題時，請附上指令列出的 SDK 版本、格式、劇本雜湊值和檔案位置。
缺少系統仍可檢查格式與引用；指令會列出未執行的系統檢查，場景板缺少對應的提供者則無法通過。

本機試稿可用授權相容的非商業或相同方式分享作品。
依[貢獻者授權協議第 4 條](CLA.md)，公開投稿的劇本、改編來源、圖片與種子都不得有這兩種限制。
`seeds/pack.yaml` 未填 `licence` 時沿用劇本授權。
劇本與素材放在同一份 PR，逐項註明來源與授權，供維護者人工審查。
限一般資料檔，不收連結、可執行檔或內容包，程式碼請另提 PR。
在可信任且具備兩次提交的 SDK 目錄執行下列指令，只會檢查已提交的內容：

```bash
bun run check:submissions "$(git rev-parse origin/main)" "$(git rev-parse HEAD)"
```

維護者在這個儲存庫審查並合併劇本投稿。

要下架自己的劇本，請開一個 PR，刪掉整個 `scenarios/submissions/<id>/` 目錄，其他內容都不要改。
維護者核准並合併後，劇本就從 Skald 下架。
已經使用它的桌仍保有內容，檔案也會留在 Git 歷史裡。

### 程式碼投稿

流程：大改動先開 issue；一個 PR 只做一件事；推送前先跑 `bun run ci`（型別檢查、lint、測試與預覽器建置），並在預覽器（`bun run dev`，見 `apps/previewer/README.md`）看過改到的角色卡；填寫 PR 範本。
自動產生與覆蓋層檔案（含 `NOTICE`）為唯讀，CI 會擋下修改它們的 PR（清單在 `.github/protected-paths.json`，本機可跑 `bun scripts/check-protected-paths.ts origin/main`）；資料錯誤請開 issue，新素材的來源標示請寫在 PR，由維護者更新 `NOTICE`。不要提交內容包檔案：`bun run ci` 會執行 `bun run check:packs`，除了文件中的範例，只要有內容包檔案就會失敗。

程式碼 PR 的處理方式：維護者會把接受的 PR 匯入私有來源儲存庫，再以你的作者署名出現在本儲存庫歷史，PR 會以「Landed in <commit>」關閉，關閉不代表拒絕。變更相依套件、lockfile、設定、腳本、CI 或二進位檔，需先在 issue 取得同意。使用者可見字串須同時提供 zh-TW 與 en，中文一律
使用繁體。

被接受後，維護者可能酌情給予會員感謝（通常 30 天，大型貢獻最多 90 天），不是報酬，也不保證。
若要參加，請在 PR 填入你的 Skald ID（個人頁「投稿」分頁），不填也沒關係。注意 PR 是公開的，填入 Skald ID 會公開連結你的 GitHub 與 Skald 帳號。

安全問題請依 `SECURITY.md` 私下回報。
