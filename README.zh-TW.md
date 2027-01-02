# 個人系統分析 AI 工作台 / System Analysis AI Workspace

[![npm version](https://img.shields.io/npm/v/@loviusc/sa-spec.svg)](https://www.npmjs.com/package/@loviusc/sa-spec)
[![Companion: @loviusc/sa-qa](https://img.shields.io/npm/v/@loviusc/sa-qa.svg?label=sa-qa)](https://www.npmjs.com/package/@loviusc/sa-qa)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

> A lightweight system analysis documentation workspace CLI that turns ideas into verifiable, auditable, and conflict-checked specifications for AI-driven development.
> 輕量級系統分析文件工作台，用固定流程把需求想法整理成可確認、可歸檔、可檢查的規格文件。

<p align="center">
  <b>🌐 Languages:</b>
  <a href="./README.en.md"><b>English</b></a> |
  <a href="./README.zh-TW.md"><b>繁體中文</b></a> |
  <a href="./README.zh-CN.md"><b>简体中文</b></a> |
  <a href="./README.ja.md"><b>日本語</b></a> |
  <a href="./README.ko.md"><b>한국어</b></a>
</p>

---

### Quick Start

```bash
# 1. Global installation via npm
npm install -g @loviusc/sa-spec

# 2. Initialize clean project spec workspace (supports zh-TW, en, zh-CN, ja, ko)
sa-spec init
```

**🤖 Core AI Workflow in Chat (VS Code / Claude / Antigravity / Cursor):**
- `spec:init` (`sci`) → 鎖定專案主要語言與系統規格基準
- `spec:propose` (`scp`) → **AI 自動開分支與草稿（含既有 `REQ-xxx` 修訂＋自動風險預檢）**
- `spec:analyze` (`sca`) → AI 過濾關聯與衝突檢查後起草規格
- `spec:commit` (`scc`) → **AI 自動定號、合併回主分支、推送並清理 feature 分支！**
- `spec:deprecate` (`scd`) → **棄用已定號需求並備份至 `_deprecated/`（永久保留 ID＋AI 移除／人工 DB 門檻指引）**
- `spec:restore` (`scr`) → **將 `_deprecated/` 需求恢復啟用回 `project/`（保留原 ID 並重設待確認）**
- `spec:pdf` (`spd`) → **一鍵匯出單檔或整包需求規格書 PDF！**
- `spec:map` (`spm`) → **關聯風險心智圖（平時自動執行，亦可隨時 `spm` 重檢並修正）**

👉 **Language Guides: [English](./README.en.md) | [繁體中文](./README.zh-TW.md) | [简体中文](./README.zh-CN.md) | [日本語](./README.ja.md) | [한국어](./README.ko.md)**

---

`sa-spec` 是一個輕量的系統分析文件工作台，用固定流程把需求想法整理成可確認、可歸檔、可檢查的文件。

> **日常使用超簡單**：你在終端機只需要用到 **`sa-spec init`**（初始化）與 **`sa-spec upgrade`**（升級）；其餘所有分析、開分支、修訂、定號、合併、棄用／還原、風險檢查與匯出，全部在 **AI Chat 用以下 8 個簡寫** 觸發即可：

| 標準指令 | 簡寫 | 說明 |
|---|---|---|
| `spec:init` | `sci` | 初始化專案與規則 |
| `spec:propose` | `scp` | 提出新需求或修訂既有 `REQ-xxx`（自動開分支、推 remote 並執行風險預檢） |
| `spec:analyze` | `sca` | 透過 `impact` / `riskMap` 檢查衝突與起草規格 |
| `spec:commit` | `scc` | 確認歸檔、建立 commit、自動合併主分支並清理分支 |
| `spec:deprecate` | `scd` | 棄用並備份已定號 `REQ-xxx` 至 `project/_deprecated/`（保留 ID，注入 AI 移除與人工 DB 介入指引） |
| `spec:restore` | `scr` | 將 `project/_deprecated/REQ-xxx-*` 恢復啟用回 `project/`（保留原編號並重設待確認） |
| `spec:pdf` | `spd` | 將指定 `.md` 或需求目錄匯出為 PDF |
| `spec:map` | `spm` | 重新檢查關聯與風險心智圖（1-hop/2-hop 爆炸半徑）並修正不一致 |

每個需求歸檔後固定包含：

```text
project/
  index.md            # 現行需求清單索引
  refs.md             # Table / API ↔ 功能雙向關聯對照表（自動維護）
  master-schema.md    # 現行系統 DB Schema 最新欄位快照（As-Is Snapshot）
  _deprecated/        # 已棄用需求備份（含獨立 index.md 與含日期／原因的 refs.md）
  REQ-001-login/
    srs.md
    uml/
      sequence.puml
    openapi.yaml
    db-schema.md
    handoff.md
    history.md
```

> **專案級客製規則擴充（選用）**：若團隊需要加入內部命名、資安或錯誤碼規範，可在 `.sa-spec/rules/*.md` 新增規則檔（或與內建規則同名的補充檔），`sa-spec rules` 與 `sa-spec instructions` 會自動載入且不會被 `sa-spec upgrade` 移除。

## 設計理念

`sa-spec` 的定位不是單純的 AI 文件產生器，而是 AI 開發前的系統分析工作台。

它的核心價值，是在 OpenSpec、Codex、Claude、Gemini 等 AI 開發工具開始實作之前，先把需求、限制、衝突、權限、資料、API、DB 與驗收條件釐清，讓後續開發有明確邊界。

從資深系統分析師的角度看，最重要的是 `spec:analyze` 會強制進行影響評估，特別檢查新需求是否改變既有角色、權限或資料存取規則。這些區域通常是系統迭代中最高風險的地方，一旦被新需求無意間覆寫，可能造成資安漏洞、資料外洩或業務邏輯崩壞。

`sa-spec` 透過 `propose -> analyze -> commit` 的狀態機，避免 AI 為了產出完整答案而自行補上未確認的欄位、狀態、流程或商業規則。若發現衝突，AI 必須停止產出文件，只列出衝突與待釐清問題，等使用者確認後才能繼續。

每個需求都固定產出 SRS、UML、OpenAPI、DB Schema、handoff 與 history，讓需求從業務邏輯、流程狀態、系統介面、資料結構到開發交接都有跡可循。`handoff.md` 則作為 OpenSpec 或其他 AI 開發工具的入口文件，讓 AI 先讀已確認的限制與驗收條件，再開始開發。

換句話說，在完整的 AI 驅動開發生命週期中：

```text
@loviusc/sa-spec（系統分析與規格產出） → AI 開發實作（OpenSpec / Claude Code / Codex / Gemini） → @loviusc/sa-qa（QA 測試設計與人工驗收）
```

`sa-spec` 先把需求說清楚，AI 開發工具再把需求做出來，最後交由下游姊妹套件 [`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) 根據已確認規格產出可追溯的測試案例與驗收報告。

## 安裝前準備

請先安裝：

- Node.js 18 或以上版本。
- npm。
- Git。

確認版本：

```bash
node --version
npm --version
git --version
```

## 一鍵腳本管理（安裝 / 更新 / 解除安裝）

專案內建獨立的跨平台腳本，直接執行對應檔案即可完成安裝、更新或解除安裝：

### macOS / Linux (`.sh`)
```bash
./install.sh      # 安裝 sa-spec
./update.sh       # 更新 sa-spec 至最新版本
./uninstall.sh    # 解除安裝 sa-spec
```

### Windows (`.bat`)
可直接雙擊執行，或在 CMD / PowerShell 輸入：
```bat
install.bat       &:: 安裝 sa-spec
update.bat        &:: 更新 sa-spec 至最新版本
uninstall.bat     &:: 解除安裝 sa-spec
```

## macOS 安裝

使用 npm 安裝：

```bash
npm install -g @loviusc/sa-spec
```

使用 Git 下載專案：

```bash
git clone https://github.com/lovius215/ai_spec.git
cd ai_spec
npm install
npm link
```

確認 CLI 可用：

```bash
sa-spec help
```

若 `sa-spec` 找不到，請確認 npm global 路徑是否在 `PATH`：

```bash
npm prefix -g
```

macOS 常見執行檔路徑會是該目錄底下的 `bin` 資料夾。

## Linux 安裝

使用 npm 安裝：

```bash
npm install -g @loviusc/sa-spec
```

使用 Git 下載專案：

```bash
git clone https://github.com/lovius215/ai_spec.git
cd ai_spec
npm install
npm link
```

確認 CLI 可用：

```bash
sa-spec help
```

若遇到權限問題，建議調整 npm global prefix，不建議直接使用 `sudo npm link`：

```bash
mkdir -p ~/.npm-global
npm config set prefix ~/.npm-global
```

再把以下內容加入 shell 設定檔，例如 `~/.bashrc` 或 `~/.zshrc`：

```bash
export PATH="$HOME/.npm-global/bin:$PATH"
```

重新載入 shell 後再執行：

```bash
npm link
sa-spec help
```

## Windows 安裝

請使用 PowerShell。

使用 Git 下載專案：

```powershell
npm install -g @loviusc/sa-spec
```

或使用 Git 下載專案：

```powershell
git clone https://github.com/lovius215/ai_spec.git
cd ai_spec
npm install
npm link
```

確認 CLI 可用：

```powershell
sa-spec help
```

若 PowerShell 找不到 `sa-spec`，請確認 npm global 路徑是否在 `Path` 環境變數：

```powershell
npm prefix -g
```

常見路徑類似：

```text
C:\Users\你的使用者名稱\AppData\Roaming\npm
```

把該路徑加入 Windows 的使用者環境變數 `Path` 後，重新開啟 PowerShell，再執行：

```powershell
sa-spec help
```

## 專案初始化

在你要管理需求文件的資料夾執行：

```bash
sa-spec init
```

這會建立乾淨的文件骨架：

```text
AGENTS.md
readme.md
project/
  index.md
  system-spec.md
```

完整分析規範（原 `SKILL.md`）與補充規則（`spec`、`simplicity`、`uml-style`、`wireframe`、`db-table`、`estimation`、`system-spec`、`file-style`、`history`、`review`）皆已內建於 `@loviusc/sa-spec` CLI 中，AI 與開發者可透過 `sa-spec instructions`、`sa-spec rules` 與 `sa-spec templates` 即時讀取；**專案目錄內不會出現 `skills/` 與 `rules/` 資料夾**，保持規格專案整潔並避免規範副本與套件更新脫鉤（註：`@loviusc/sa-spec` 為公開開源套件，隱藏資料夾僅為維持工作區整潔，並非將規範加密保密）。

`spec:init` 規則會檢查 Git 狀態；若目前資料夾還不是 Git repository，會自動執行 `git init`。

### `init` 與 `--full` 相容說明

| 指令 | 會建立什麼 | 說明 |
|---|---|---|
| `sa-spec init` | 乾淨工作區骨架：`AGENTS.md`、`readme.md`、`project/index.md`、`project/system-spec.md`。 | 推薦用法；完整系統分析規範與補充規則改由 CLI 內建動態提供。 |
| `sa-spec init --full` | 同上（為向下相容保留參數，不額外建立 `skills/` 與 `rules/`）。 | 既有腳本或習慣指令可繼續執行，完整規則同樣透過 `sa-spec instructions` / `sa-spec rules` 取得。 |

簡單範例：

```bash
mkdir my-spec
cd my-spec
sa-spec init
sa-spec check
```

既有檔案不會被覆蓋；已存在的檔案會顯示為 `SKIPPED`。若想升級舊版已包含 `skills/` 與 `rules/` 的專案，執行 `sa-spec upgrade`（可先加 `--dry-run` 預覽）即可更新 `AGENTS.md` 並自動清除套件內建管理的舊版 `skills/` 與 `rules/` 檔案（專案內自訂的非預設檔案會保留並發出提示）。

## CLI 指令（日常只需 `init` 與 `upgrade`）

一般使用者在終端機**只需執行這 2 個指令**；其餘建立草稿、修訂、定號、風險圖譜與檢核指令皆由 AI Chat（`sci` / `scp` / `sca` / `scc` / `spd` / `spm`）在背景自動呼叫：

| 指令 | 用途 |
|---|---|
| `sa-spec init [--full] [--hooks] [--lang zh-TW\|en\|zh-CN\|ja\|ko]` | 建立乾淨的專案文件骨架（支援 5 種語言，預設 `zh-TW`；加 `--hooks` 可一併安裝 Git `pre-commit` 護欄）。 |
| `sa-spec upgrade [--dry-run] [--keep-legacy]` | 將既有專案升級為最新版本：更新 `AGENTS.md`、自動清理舊版 `skills/`/`rules/`，並同步版本鎖定。（別名：`sa-spec update`） |

<details>
<summary>進階：AI 背景呼叫與 CI 用 CLI 指令（日常免手打）</summary>

| 指令 | 用途 |
|---|---|
| `sa-spec new [--id REQ-001] --name login [--slug login] [--branch] [--no-ui]` | 建立需求資料夾與對應語言模板（中文/日文/韓文請搭配 `--slug <ascii-slug>`；`--no-ui` 建立純後端無 UI 規格；未帶 `--id` 時啟用草稿模式並可選 `--branch` 切換至 `feat/<slug>`）。 |
| `sa-spec revise --id REQ-001 [--no-branch]` | 針對已歸檔需求從最新主分支新開修訂分支 `feat/REQ-001-<slug>`（自動推上 remote、將狀態重設為 `待確認` 並保留原 `REQ-001` 編號不跳號）。 |
| `sa-spec finalize --name <login\|REQ-001> [--slug login] [--auto-merge \| --pr \| --no-merge] [--keep-branch]` | 將草稿定號歸檔（或保留既有 `REQ-xxx` 修訂編號），預設自動合併回 `master`/`main`、推送遠端並刪除已合併的 feature 分支（若遠端主分支受保護推送失敗則自動退回保留分支；需走 PR 請加 `--pr` 或設 `合併策略：pr`）。 |
| `sa-spec deprecate --id REQ-001 [--reason "..."] [--superseded-by REQ-002] [--force] [--auto-merge \| --pr \| --no-merge]` | 棄用並備份已定號需求至 `project/_deprecated/`（永久保留 `REQ-001` 序號不重用；未定號草稿會被拒並提示直接刪除）、自動注入 AI 程式移除／遷移指引至 `handoff.md`，並在有 1-hop 關聯依賴時阻擋（可加 `--force` 放行）。 |
| `sa-spec restore --id REQ-001 [--auto-merge \| --pr \| --no-merge]` | 將 `project/_deprecated/` 中的棄用需求恢復啟用回 `project/`（保留原編號、清除棄用區塊並重設狀態為 `待確認`）。 |
| `sa-spec instructions [init\|propose\|analyze\|commit\|deprecate\|restore\|pdf\|map] [--with-rules] [--json]` | 輸出目前工作區狀態、對應階段步驟與套件內建完整系統分析規範（供 AI 動態讀取）。 |
| `sa-spec rules [name\|all] [--list] [--json]` | 讀取或列出套件內建補充規則（`spec`、`simplicity`、`uml-style`、`wireframe`、`db-table`、`estimation`、`system-spec`、`file-style`、`history`、`review`）。 |
| `sa-spec templates [name] [--lang <code>] [--list] [--json]` | 讀取或列出套件內建規格與圖表範本（依專案語言或 `--lang` 輸出對應語系的 `srs`、`db-schema`、`handoff`、`history`、`uml-sequence`、`uml-wireframe` 等）。 |
| `sa-spec pdf <target> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml \| --no-uml-render]` | 將指定 `.md` 或需求目錄匯出為 PDF（或加 `--html` 輸出不依賴瀏覽器的獨立 HTML；優先使用本機 `plantuml` 轉繪 SVG，預設不外傳公開伺服器）。 |
| `sa-spec impact [--json]` | 掃描 `project/` 產出跨需求 API / DB 輕量影響矩陣並偵測潛在重疊碰撞（亦自動注入 `sa-spec instructions analyze`）。 |
| `sa-spec map [--focus <REQ-001\|table\|api>] [--puml] [--html] [--output <path>] [--json]` | 產出全專案**關聯與風險心智圖**（含 1-hop 直接影響、2-hop 連鎖爆炸半徑、紅／黃／綠可解釋風險評級，支援 PlantUML `@startmindmap` 與離線互動 HTML 圖譜；`new`、`revise`、`instructions analyze` 會自動觸發預檢）。 |
| `sa-spec ui [--port 4310] [--no-open] [--export [dir]] [--online-uml]` | 啟動本機 **Web 規格工作台**（或透過根目錄 `ui.sh` / `ui.bat` 一鍵啟動，自動檢查 Node.js 18+）：支援切換本機多專案、瀏覽 SRS／UML／OpenAPI／DB Schema／Risk Map、`REQ-xxx` 與 `refs.md` 快速跳轉、`master-schema` 資料表快速定位與 `TOP` 按鈕；加 `--export [dir]` 可匯出純靜態網站部署至 GitHub / GitLab / Bitbucket Pages。 |
| `sa-spec pages [--provider github\|gitlab\|bitbucket\|none]` | 查詢或設定靜態 **Pages 自動部署**偏好（寫入 `project/system-spec.md` 並於未存在 CI 設定時建立 GitHub Actions / GitLab CI / Bitbucket Pipelines 工作流）；初次 `scc`（`spec:commit`）前 AI 會詢問一次並記住選擇，後續不再重複詢問（亦可搭 `finalize --pages` 設定）。 |
| `sa-spec reindex` | 掃描 `project/REQ-*` 目錄，依專案鎖定語言與序號重新生成 `project/index.md`（自動從 `srs.md` 擷取標題與 `## 摘要`）。 |
| `sa-spec check [--strict] [--json] [--allow-multi-req]` | 檢查核心檔案、規範版本鎖定、重複序號、跨文件契約一致性、OpenAPI/PlantUML 語法與**已審核需求佔位內容完整度**（加 `--json` 輸出結構化規則碼與修復建議；加 `--strict` 時版本不一致、舊版 `skills/`/`rules/` 或未授權多 `REQ-*` 修改皆回傳 exit code `1`）。 |
| `sa-spec hooks [install\|remove\|status] [--force]` | 安裝、移除或查詢 Git `pre-commit` hook（於每次 `git commit` 前自動執行 `sa-spec check --strict`，並保護既有自訂 hook）。 |
| `sa-spec status` | 顯示系統規格與需求索引狀態。 |
| `sa-spec doctor` | 檢查必要檔案與本機 PDF/PlantUML 環境。 |

</details>

> **CLI 確定性保證 vs. AI 規範約束**：
> - **CLI 程式保證（確定性）**：檔案結構、序號唯一與遠端防撞、`index.md` 同步、OpenAPI 3.0.3 / YAML / PlantUML 語法預檢、跨文件 UI/狀態/API 契約比對、已審核需求佔位文字阻擋、多需求範圍鎖定，以及 `pre-commit` hook 攔截。
> - **AI 規範約束（指引層）**：業務語意衝突判斷（先依 `sa-spec impact` 與 `riskMap` 過濾相關需求再細讀）、不臆測未確認規則、執行前任務清單與流程/業務雙重檢查清單，以及**風險門檻 Subagent 審查**（`LOW` / `MEDIUM` 且關聯 < 3 直接自審；僅當 `HIGH` 風險或關聯需求 ≥ 3 個時才派 1 個唯讀 Subagent 針對相關 `REQ-*` 做反方挑錯，兼顧品質與 Token 成本）。

## 本機 Web 規格工作台（`sa-spec ui`）與 Pages 部署

不想只在編輯器裡開一堆 Markdown 與 `.puml`？可以直接用內建的本機 Web UI 瀏覽整份系統規格：

### 啟動方式
- **CLI 啟動**：在專案目錄執行 `sa-spec ui`（預設開啟 `http://127.0.0.1:4310`，支援 `--port <port>` 與 `--no-open`）。
- **一鍵腳本啟動**：在專案根目錄直接執行 `./ui.sh`（macOS / Linux）或雙擊 `ui.bat`（Windows），會自動檢查 Node.js 18+ 是否安裝並啟動工作台。
- **自動註冊專案**：執行 `sa-spec init` 或 `sa-spec upgrade` 時會自動將該專案加入工作區選單。

### 主要使用功能
- **多專案切換與加入**：頂部下拉選單可切換多個本機 `sa-spec` 專案，點選 `+ 加入專案目錄` 可用系統原生資料夾選擇器加入其他專案。
- **快速跳轉與導覽**：
  - 任何文件中的 `REQ-xxx` 編號皆可直接點擊跳轉至該需求的 **SRS** 畫面。
  - `關聯對照表 (refs.md)` 內的 Table / API 關聯需求可直接點擊進入對應規格。
  - `DB 快照 (master-schema)` 提供上方資料表標籤列與總覽表超連結，點選 Table 名稱立即捲動並高亮定位。
  - 長頁面右下角（捲動後顯示）與頁尾皆提供 `↑ TOP` 按鈕一鍵回到頂部。
- **需求分頁與視覺化**：左側搜尋列可依 `REQ-xxx` 或標題過濾，右側支援切換 `SRS 規格`、`UML`（自動轉繪 SVG）、`OpenAPI`（端點與 Schema 卡片）、`DB Schema`、`Handoff`、`History` 與互動式 `Risk Map`。
- **一鍵操作**：右上角可直接執行 `Check --strict`、`Reindex`、`匯出 PDF` 與 `重新整理`（同工作階段切換已讀需求具快取與載入進度回饋）。

### 靜態 Pages 自動部署（GitHub / GitLab / Bitbucket）
- 初次透過 AI Chat 執行 `scc`（`spec:commit`）歸檔前，AI 會詢問一次是否啟用 Pages 自動部署，選擇後會記錄在 `project/system-spec.md`（之後不再重複詢問）並自動建立 CI 設定（如 `.github/workflows/sa-spec-pages.yml`）。
- 之後每次合併回主分支，CI 會自動執行 `sa-spec ui --export` 產生純靜態唯讀網站並發布到 Pages（亦可手動執行 `sa-spec ui --export [dir]` 或 `sa-spec pages --provider <github|gitlab|bitbucket|none>`）。

## CLI 與 VS Code 用法

`sa-spec ...` 是 CLI 指令，要在終端機執行，例如 macOS/Linux 的 Terminal、Windows 的 PowerShell，或 VS Code 內建 Terminal。

`spec:...` 是 AI 工作流程指令，要輸入在 VS Code 的 AI 對話側邊欄，例如 Codex、Claude Code、Gemini CLI，或其他已載入本專案規則的 AI 對話工具。

### 建議安裝的 VS Code 套件

至少需要安裝一個能和專案檔案協作的 AI 對話套件。不同使用者可以依自己的帳號與模型選擇其中一種：

| 類型 | 套件或工具 | 是否必要 | 用途 |
|---|---|---|---|
| AI 對話 | OpenAI Codex / ChatGPT 類型的 VS Code AI 套件 | 擇一 | 在側邊欄輸入 `spec:init`、`spec:propose`、`spec:analyze`、`spec:commit`。 |
| AI 對話 | Claude Code 類型的 VS Code AI 套件或 CLI 整合 | 擇一 | 用 Claude 讀取工作區規則並協作產出需求文件。 |
| AI 對話 | Gemini 類型的 VS Code AI 套件或 CLI 整合 | 擇一 | 用 Gemini 讀取工作區規則並協作產出需求文件。 |
| Markdown | Markdown 預覽或 Markdown All in One 類型套件 | 選用 | 預覽 `srs.md`、`history.md`、`system-spec.md`。 |
| UML | PlantUML 類型套件 | 選用 | 預覽需求內的 `uml/*.puml`。 |
| YAML | YAML 類型套件 | 選用 | 編輯與檢查 `openapi.yaml`。 |
| Git | GitLens 類型套件 | 選用 | 查看需求文件修改歷程。 |

最小可用組合：

```text
VS Code
+ 一個 AI 對話套件
+ VS Code 內建 Terminal
+ Git
+ sa-spec CLI
```

Markdown、PlantUML、YAML、GitLens 這類套件可以提升閱讀與檢查體驗，但不是執行 `sa-spec` 或 `spec:*` 流程的必要條件。

| 類型 | 指令範例 | 使用位置 | 用途 |
|---|---|---|---|
| CLI | `sa-spec init` | 終端機或 VS Code Terminal | 建立乾淨的文件工作區骨架。 |
| CLI | `sa-spec check` | 終端機或 VS Code Terminal | 檢查必要文件是否存在。 |
| CLI | `sa-spec status` | 終端機或 VS Code Terminal | 查看系統規格與需求索引狀態。 |
| CLI | `sa-spec instructions sca` | 終端機或 AI 代理工具 | 動態取得階段步驟與內建分析規範。 |
| AI 工作流程 | `spec:init` / `sci` | VS Code AI 對話側邊欄 | 載入內建規則並確認工作區狀態。 |
| AI 工作流程 | `spec:propose` / `scp` | VS Code AI 對話側邊欄 | 整理使用者提出的需求。 |
| AI 工作流程 | `spec:analyze` / `sca` | VS Code AI 對話側邊欄 | 檢查衝突並產出待確認草稿。 |
| AI 工作流程 | `spec:commit` / `scc` | VS Code AI 對話側邊欄 | 歸檔已確認版本並建立本機 Git commit。 |
| AI 工作流程 | `spec:pdf` / `spd` | VS Code AI 對話側邊欄 | 將指定 `.md` 或需求目錄匯出為 PDF 規格書。 |

建議操作順序：

```bash
mkdir my-spec
cd my-spec
sa-spec init
code .
```

接著在 VS Code 的 AI 對話側邊欄輸入：

```text
spec:init    # 或簡寫 sci
spec:propose # 或簡寫 scp
spec:analyze # 或簡寫 sca
spec:commit  # 或簡寫 scc
```

如果你有安裝 prompts 或 slash commands，可以用對應的快捷指令；沒有安裝也可以直接手動輸入上面的文字指令。

## AI 工作流程

| 指令 | 簡寫 | 用途 |
|---|---|---|
| `spec:init` | `sci` | 初始化並透過 `sa-spec instructions init` 載入內建完整規範與必要規則。 |
| `spec:propose` | `scp` | 使用者提出需求後，整理需求摘要、目標、初步流程與待確認事項。 |
| `spec:analyze` | `sca` | 檢查是否與既有需求衝突；無衝突才產出 SRS、UML、OpenAPI、DB Schema 草稿。 |
| `spec:commit` | `scc` | 使用者確認無衝突版本後，將版本歸檔到 `project/`，並建立本機 Git commit。 |
| `spec:deprecate` | `scd` | 棄用已定號需求（草稿直接刪除），移入 `project/_deprecated/` 永久保留編號並於 `handoff.md` 寫入 AI 移除／人工 DB 門檻指引。 |
| `spec:restore` | `scr` | 將已棄用需求從 `project/_deprecated/` 恢復回 `project/`，保留原編號並重設狀態為 `待確認`。 |
| `spec:pdf` | `spd` | 將指定的 `.md` 檔或需求（如 `REQ-001`）匯出為高品質 PDF。 |
| `spec:map` | `spm` | 重新檢查 1-hop / 2-hop 爆炸半徑與風險（平時於 `scp` / `sca` / `scc` 自動執行，可手動呼叫修正不一致）。 |

完整端到端流程圖請見下方[完整工作流程與多人協作圖](#多人協作解決方案git-flow-與延遲綁定-id)。

狀態機：

```text
init (sci) -> propose (scp) -> analyze (sca, impact + riskMap 過濾)

analyze 有衝突 -> 釐清問題 -> analyze (sca)
analyze 無衝突 -> 產出待確認版本 -> 風險門檻審查 (LOW/MEDIUM 且關聯 <3 自審 / HIGH 或 >=3 派 1 唯讀 Subagent) -> commit (scc)

commit (scc) -> 先推分支 -> 定號歸檔 -> 自動合併回主分支並 push -> 自動刪除 feature 分支

# 需求下線與恢復（僅限已定號 REQ-xxx；未定號草稿直接刪除不進入備份）
deprecate (scd REQ-xxx) -> 檢查 1-hop 依賴 -> 移入 project/_deprecated/ (保留 ID) + 注入 AI 移除／人工 DB 門檻指引至 handoff.md
restore (scr REQ-xxx) -> 從 _deprecated/ 移回 project/ (保留 ID、重設待確認) -> 建議重新 analyze (sca)
```

`spec:analyze` 若發現衝突，只會列出衝突與待釐清問題，不會修改任何需求文件，也不會產出最終文件。釐清後應再次執行 `spec:analyze`，重新檢查並產出草稿。

`handoff.md` 是給 OpenSpec 或其他 AI 開發工具的開發交接摘要。它會從已確認的 SRS、UML、OpenAPI、DB Schema 與限制整理出「要開發什麼」、「不要開發什麼」、「已確認規則」、「API 契約」、「DB 變更」、「驗收條件」與「開發限制」。它只能整理已確認內容，不得新增未確認的開發假設。

交給 OpenSpec 或其他 AI 開發工具時，應指定它先閱讀 `handoff.md`，並以 `handoff.md` 作為開發入口與限制摘要；其他規格文件作為詳細來源。可使用以下提示：

```text
請先閱讀 project/REQ-001-pomodoro-timer/handoff.md。
以 handoff.md 作為本次開發入口與限制摘要。
如需完整需求細節，再查閱同資料夾內的 srs.md、uml/、openapi.yaml、db-schema.md 與 history.md。
不得自行新增 handoff.md 未確認的角色、權限、流程、狀態、API 或 DB 欄位。
若發現 handoff.md 與既有程式或規格衝突，請停止開發並回報。
```

`spec:commit` 完成歸檔後會自動建立本機 Git commit。commit message 會以需求編號與需求名稱為主，並加上簡短需求說明：

```text
docs(REQ-001): 番茄時鐘 - 新增專注與休息計時需求
```

**鐵律**：只要 Git repository 有設定 remote（例如 `origin`），在 `scp` 建立分支與 `scc` 歸檔合併時，都會**自動執行 `git push` 推送至 remote**。如果 push 失敗，只回報認證或網路問題，不會回滾已完成的文件歸檔與本機 commit。

### 選配 MCP 專案管理整合（Jira / Trello 等）

`sa-spec` **不強制依賴任何外部專案管理工具**，無需額外設定即可 100% 本地運作；若你的團隊使用 **Jira、Trello、Linear 或 GitHub Issues**，且 AI 工具已啟用對應的 **MCP Server**（例如 Atlassian 官方 Jira / Trello MCP 或各 AI 工具外掛市集），即可直接在 Chat 無縫串接：

* **提案讀取（`scp`）**：直接在對話提供外部單號或網址（如 `scp PROJ-123` 或貼上 Jira / Trello URL），AI 會透過 MCP 讀取票券內容起草，並將來源單號／連結記於 `srs.md`（支援 `外部單號`、`外部連結`、`External Ref`、`Jira`、`Trello` 等前綴，如 `- 外部單號：[PROJ-123](https://...)`）。
* **歸檔與棄用回寫（`scc` / `scd`）**：歸檔或棄用完成後，若 `srs.md` 有記錄外部票券，AI 可依指示透過 MCP 將 `handoff.md` 摘要、歸檔狀態或棄用說明寫回原票券。
* **索引保留完整連結**：`sa-spec reindex` 與 `finalize` 會自動從 `srs.md` 擷取外部單號／完整 URL 並保留於 `project/index.md` 的敘述欄（不受 80 字摘要截斷影響），日後可隨時點擊追溯原單：
  ```markdown
  | REQ-001 | OAuth 登入 | [PROJ-123](https://your-org.atlassian.net/browse/PROJ-123) 提供第三方登入流程 | 已歸檔 | ... |
  ```

## 多人協作解決方案（Git-Flow 與延遲綁定 ID）

在單人開發時，循序流水號（`REQ-001`、`REQ-002`）簡單直覺；但在多人平行協作時，容易引發兩大痛點：
1. **序號競爭撞車**：Alice 與 Bob 同時在各自的分支開發，雙方本機都取了 `REQ-003`，合併回主幹時發生目錄重名衝突。
2. **中心化檔案衝突**：每次歸檔都要修改 `project/index.md`，導致頻繁的 Git merge conflict。

`sa-spec v0.2.0` 引進 **「Feature Branch 隔離 + 延遲綁定序號（Late-Binding ID）」** 完整解決方案：

![sa-spec 完整端到端工作流程圖（繁體中文）](https://raw.githubusercontent.com/lovius215/ai_spec/master/docs/workflow.zh-TW.svg)

### 多人協作四步流程

#### 1. 提出需求（草稿與分支隔離）
開需求時**不搶序號**，直接以語意名稱建立分支與草稿目錄。支援兩種方式：

* **方式 A（純 AI 自動化，最推薦）**：在 AI 側邊欄直接輸入：
  ```text
  scp 購物車結帳需求
  ```
  AI 收到後，會**自動在背景執行 `git checkout -b feat/cart-checkout` 建立並切換分支**，檢查若有設定 Git remote 則自動將分支推上遠端（`git push -u origin feat/cart-checkout`），並在 `project/cart-checkout/` 建立草稿目錄！
* **方式 B（CLI 終端指令）**：
  ```bash
  sa-spec new --name cart-checkout --branch
  ```
* **特點**：目錄名稱為 `project/cart-checkout/`，內部所有檔案皆使用 `{{REQ_ID}}` 佔位符。多人同時提出需求互不干擾、零衝突。即使需求中途放棄，直接刪除分支即可，絕不留下幽靈跳號。

#### 2. 分析與衝突檢查（規格基線同步）
在分支上執行 `spec:analyze`（或 `sca`）前，工具會確認已取得 `master`（或 `origin/master`）的最新規格，確保是以全專案最新基準進行影響評估，避免因分支落後而漏檢權限、API 或資料表衝突。

#### 3. 確認歸檔與延遲定號（先推分支 + 自動領號 + 自動合併並推上 Remote）
當需求規格經使用者確認無誤，準備歸檔時：

* **方式 A（純 AI 自動化，最推薦）**：在 AI 側邊欄直接輸入：
  ```text
  scc
  ```
  AI 收到後會自動完成全自動 Git-Flow 閉環作業：
  1. **先推分支至 Remote 並同步遠端**：若 Git 有設定 remote，先將目前分支推送至遠端並執行 `git fetch` 同步最新狀態。
  2. **自動向主分支查詢並取得新號**：查詢 master/main（含遠端主分支）目前最大序號（例如最大是 `REQ-005`，自動領取最新號 `REQ-006`），避免號碼競爭。
  3. **自動定名更名**：使用 `git mv` 將目錄重命名為 `project/REQ-006-cart-checkout`，並將目錄內所有檔案的 `{{REQ_ID}}` 批次置換為 `REQ-006`。
  4. **自動建立提交並推送分支**：在 feature 分支自動建立 commit `docs(REQ-006): cart-checkout - 規格確認歸檔`，若有 remote 則同步推送至遠端。
  5. **自動合併至主分支並推送至 Remote**：自動切換至主分支（`git checkout master`），將 feature 分支自動合併回主分支（`git merge feat/cart-checkout`），重新生成主分支的 `project/index.md`，若有 remote 則自動將主分支推送至遠端（`git push origin master`），保證主分支規格最新且永遠不衝突！
* **方式 B（CLI 終端指令）**：
  ```bash
  sa-spec finalize --name cart-checkout
  ```
  CLI 同樣會先推分支至 remote、查詢主分支最新序號定號、置換佔位符、完成提交、自動合併回 master 並推送至 remote！若想保留在當前分支手動處理，可加上 `--no-merge` 參數。

#### 4. 消除索引合併衝突（`sa-spec reindex`）
`project/index.md` 改為由目錄動態生成的「衍生清單」，不再依賴脆弱的手動 append：

```bash
sa-spec reindex
```
* 任何時候若有 PR 合併產生 index 衝突，只要執行 `sa-spec reindex`，即可依序號重新排序生成乾淨的總表，無需人工手動解 conflict。

## 語言與國際化支援（i18n）

`sa-spec` 支援 5 種主要語言的系統分析規格產出與規範手冊：

| 語系代碼 | 語言名稱 | 內文與風格規範 | 專有名詞處理準則 |
|---|---|---|---|
| `zh-TW` | **繁體中文**（預設） | 台灣技術常用語（如：伺服器、支援、專案） | 強制保留原生英文（如 `REST API`, `Webhook`, `JWT`） |
| `en` | **English** | 100% 標準技術英文，不可出現中/日/韓文字符 | 原生技術英文 |
| `zh-CN` | **简体中文** | 大陸技術常用語（如：服务器、支持、项目） | 強制保留原生英文（如 `REST API`, `Webhook`, `JWT`） |
| `ja` | **日本語** | 日語技術文體（です/ます 或 である），外來詞尊重 Katakana 慣例 | 強制保留原生英文（如 `REST API`, `Webhook`, `JWT`） |
| `ko` | **한국어** | 韓語專業技術文體與規範敬語 | 強制保留原生英文（如 `REST API`, `Webhook`, `JWT`） |

### 語言管理核心原則

1. **初始化強制鎖定（Init-Time Lock）**：
   * 語言由初始化階段決定，不可模稜兩可。
   * **CLI 指令**：可直接指定語系參數，例如 `sa-spec init --lang en`。
   * **AI 工作流**：在對話中輸入 `spec:init`（或 `sci`）時，若未指定語言，**AI 必須主動列出 5 種語言選單詢問使用者**，選定後寫入 `project/system-spec.md` 作為全專案唯一的真理之源（Single Source of Truth）。
2. **全專案語言單一純粹（Single-Language Purity）**：
   * 選定語言後，全專案的所有產出（`srs.md`、`openapi.yaml`、`db-schema.md`、`handoff.md`、`history.md`）必須 100% 統一使用該語言，禁止在同一專案內出現語言混雜。
3. **專有名詞保留原生英文（Technical Terms Exception）**：
   * 在非英語系模式（繁中、簡中、日文、韓文）下，業界公認標準之技術術語、協定、資料格式與元件名稱（例如：`REST API`、`Webhook`、`JWT`、`OAuth 2.0`、`Payload`、`Idempotency Key`、`Redis`、`UUID` 等），**一律強制維持原生英文**，嚴禁生硬直譯。
4. **升級保護（Upgrade Inheritance）**：
   * 執行 `sa-spec upgrade` 時，系統會**自動偵測並繼承現有專案語言**（讀取 `project/system-spec.md`），不會詢問或變更既有專案語言，確保升級零干擾。

## 完整範例：番茄時鐘

以下示範從空資料夾開始，建立一個「番茄時鐘」需求。

### 1. 建立工作資料夾

```bash
mkdir pomodoro-spec
cd pomodoro-spec
sa-spec init
```

確認狀態：

```bash
sa-spec check
sa-spec status
```

預期會看到 `AGENTS.md`、`project/index.md`、`project/system-spec.md` 都存在。

### 2. 啟動 AI 流程

在支援此專案規則的 AI 對話中輸入：

```text
spec:init
```

AI 會讀取規則、確認 `project/` 結構，並回報 Git 狀態。

### 3. 提出需求

輸入：

```text
spec:propose

我想做一個番茄時鐘，使用者可以設定專注 25 分鐘、休息 5 分鐘。
可以開始、暫停、繼續、重設計時。
時間結束時要通知使用者。
先不用登入，也不用同步到雲端。
```

AI 應先整理，而不是直接歸檔：

```text
需求摘要：
- 建立番茄時鐘功能，支援專注與休息計時。

目標：
- 讓使用者可以用固定週期管理工作與休息時間。

初步流程：
1. 使用者設定專注時間與休息時間。
2. 使用者開始專注計時。
3. 使用者可暫停、繼續或重設。
4. 專注時間結束後，系統通知使用者並進入休息計時。
5. 休息時間結束後，系統通知使用者。

待確認事項：
1. 時間結束通知要用瀏覽器通知、音效，還是畫面提示？
2. 是否需要記錄完成幾輪番茄鐘？
3. 設定時間是否需要保存到下次開啟？
```

使用者補充確認：

```text
1. 通知先用畫面提示和音效。
2. 需要記錄本次開啟頁面後完成幾輪，不需要永久保存。
3. 設定時間只保留在本次頁面，不需要資料庫。
```

### 4. 分析與起草

輸入：

```text
spec:analyze
```

AI 必須先檢查 `project/` 內所有既有需求，包括：

- 是否與既有需求目標或流程重疊。
- 是否改變既有角色、權限或資料存取規則。
- 是否影響既有 API。
- 是否影響既有 DB Table。
- 是否與既有驗收條件矛盾。

若沒有衝突，AI 會產出待確認草稿，包含：

```text
需求編號：REQ-001
需求名稱：番茄時鐘
狀態：待確認

SRS 草稿：
- 需求摘要
- 業務目標
- 使用者與角色
- 前置條件
- 主要流程
- 例外流程
- 功能需求
- 非功能需求
- 驗收條件
- 待確認事項

UML 草稿：
- 依需求選擇活動圖或狀態圖。

OpenAPI 草稿：
- 若本需求不需要後端 API，需明確標示「無 API 需求」。

DB Schema 草稿：
- 若本需求不需要資料庫，需明確標示「無 DB 需求」。

Handoff 交接摘要草稿：
- 整理給 OpenSpec 或 AI 開發工具使用的開發交接摘要。
- 明確列出要開發什麼、不要開發什麼、已確認規則、API 契約、DB 變更、驗收條件與開發限制。

project/system-spec.md 更新建議：
- 建議新增番茄時鐘模組摘要。

本次未修改其他需求。
```

番茄時鐘的 UML 可能選擇狀態圖，因為此需求重點是計時器狀態：

```plantuml
@startuml
title REQ-001 番茄時鐘狀態圖

[*] --> 閒置
閒置 --> 專注計時中 : 開始
專注計時中 --> 暫停 : 暫停
暫停 --> 專注計時中 : 繼續
專注計時中 --> 休息計時中 : 專注時間結束
休息計時中 --> 閒置 : 休息時間結束
專注計時中 --> 閒置 : 重設
休息計時中 --> 閒置 : 重設
暫停 --> 閒置 : 重設

@enduml
```

### 5. 使用者確認

若草稿內容正確，輸入：

```text
我確認這版番茄時鐘需求，可以歸檔。
```

接著輸入：

```text
spec:commit
```

AI 才能把已確認版本寫入需求資料夾、更新索引與歷程，並建立本機 Git commit。

### 6. 歸檔後結構

完成後預期會有：

```text
project/
  index.md
  system-spec.md
  REQ-001-pomodoro-timer/
    srs.md
    uml/
      state.puml
    openapi.yaml
    db-schema.md
    handoff.md
    history.md
```

`handoff.md` 會整理給 OpenSpec 或 AI 開發工具使用的交接內容，例如：

```text
要開發什麼：番茄時鐘前端計時功能。
不要開發什麼：登入、雲端同步、永久資料保存。
API 契約：無 API 需求。
DB 變更：無 DB 需求。
開發限制：不得自行新增未確認的角色、狀態、API 或 DB 欄位。
```

交給 OpenSpec 開發時，可以直接指定：

```text
請先閱讀 project/REQ-001-pomodoro-timer/handoff.md，並以 handoff.md 作為本次開發入口與限制摘要。
```

`project/index.md` 會新增一列：

```text
| REQ-001 | 番茄時鐘 | 使用者可進行專注與休息計時 | 待確認或已審核 | 建立時間 | 更新時間 |
```

`history.md` 會記錄本次歸檔，例如：

```text
| 版本 | 日期 | 異動類型 | 異動摘要 | 影響範圍 | 狀態 |
|---|---|---|---|---|---|
| v0.1 | 2026-05-29 | 新增 | 建立番茄時鐘需求草稿與核心規格 | SRS、UML、OpenAPI、DB Schema、Handoff | 待確認 |
```

### 7. Git commit 與 remote push

`spec:commit` 完成後，AI 會自動建立本機 Git commit，例如：

```text
docs(REQ-001): 番茄時鐘 - 新增專注與休息計時需求
```

可以用以下指令確認：

```bash
git status
git log -1 --oneline
```

若 Git 有設定 remote，AI 與 CLI 會在建立分支與歸檔合併時自動執行 `git push` 推送至遠端；若當時尚未設定 remote，事後也可手動執行：

```bash
git push origin main
```

若分支是 `master`：

```bash
git push origin master
```

## 注意事項

- 未經使用者確認，不得標示為 `已審核`。
- `spec:analyze` 發現衝突時不得產出最終文件，也不得修改既有需求文件。
- `project/system-spec.md` 只能在 `spec:commit` 依使用者確認內容更新。
- **鐵律**：只要 Git 有設定 remote，`scp` 與 `scc` 都會自動推送至 remote；`scc` 預設合併回主分支、推送成功後自動刪除已合併的 feature 分支（若遠端主分支受保護推送失敗則自動退回保留分支改走 PR；亦可設 `合併策略：pr`）。
- 一次最多問 3 個待確認問題，優先詢問會影響範圍、資料、權限、API、DB 或驗收的問題。

## 下游配套工具：[`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa)（QA 測試設計與驗收工作台）

[`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) 是 `@loviusc/sa-spec` 的零外部依賴下游姊妹套件，專門負責**開發實作完成後的 QA 測試設計與人工驗收**，與 `sa-spec` 形成完整的「需求分析 → 程式開發 → 測試驗收」閉環：

- **上游與下游關係**：
  - **上游 `@loviusc/sa-spec`**：產出經過衝突檢查與定號歸檔的系統規格（`project/index.md`、`system-spec.md`、`REQ-*`、`refs.md` 與 `_deprecated/`），並透過 `handoff.md` 交接給 AI 開發工具實作。
  - **下游 `@loviusc/sa-qa`**：直接讀取 `sa-spec` 專案目錄作為唯一真相來源（Single Source of Truth），自動產出可追溯至 `REQ-xxx` 的測試案例，確保測試範圍與最新規格完全對齊。
- **核心串接能力**：
  - **5 大測試分類 + `REG` 回歸測試**：依 `sa-spec` 規格產出 `UI` / `BIZ` / `FLOW` / `EDGE` / `PERM` 測試案例，並結合 `sa-spec` 的共享 API / DB 關聯自動標註 `REG` 回歸測試（純後端 `--no-ui` 需求自動將 `UI` 標註為 `N/A`）。
  - **上游規格異動偵測 (`sa-qa diff`)**：自動比對 `sa-spec` 規格變更與 `project/_deprecated/`，精準偵測過時測試（`STALE`）、未覆蓋需求（`UNCOVERED`）與已棄用需求（`DEPRECATED`）。
  - **案例庫與執行輪次分離 + 多格式匯出**：靜態測試案例（`qa/test-cases/`）與每次 SIT / UAT 測試輪次（`qa/test-runs/`）分離管理，支援離線互動 HTML 測試板、CSV（Excel / Jira 相容）、A4 驗收報告 PDF 與 Markdown 匯出。
  - **一致的 5 語系與極簡架構**：比照 `sa-spec` 支援 `zh-TW`、`en`、`zh-CN`、`ja`、`ko`，工作區同樣不複製 `skills/` 與 `rules/` 資料夾。

```bash
# 安裝並綁定既有的 sa-spec 規格專案
npm install -g @loviusc/sa-qa
mkdir my-qa && cd my-qa
sa-qa init --spec-dir ../my-spec
```

## 範例專案（完整產出、多語系 i18n 與衝突示範）

想直接看實際產出的完整規格、跨語系範例與衝突攔截示範，可參考 [`examples/`](examples/)：
- **繁體中文旗艦完整模擬**：[`examples/basic-login/`](examples/basic-login/)
  - 已審核需求（含 Jira 外部連結）：[`examples/basic-login/project/REQ-001-user-login/`](examples/basic-login/project/REQ-001-user-login/)
  - 衝突攔截示範（`passwordless-login` 草稿）：[`examples/basic-login/CONFLICT-DEMO.md`](examples/basic-login/CONFLICT-DEMO.md)
  - 棄用備份與遷移指引：[`examples/basic-login/project/_deprecated/REQ-002-legacy-cookie-auth/`](examples/basic-login/project/_deprecated/REQ-002-legacy-cookie-auth/)
  - 自動生成關聯表、欄位快照與客製規則：[`refs.md`](examples/basic-login/project/refs.md)、[`master-schema.md`](examples/basic-login/project/master-schema.md)、[`.sa-spec/rules/company-security.md`](examples/basic-login/.sa-spec/rules/company-security.md)（可切換至 `examples/basic-login` 執行 `sa-spec check --strict --json`、`sa-spec impact --json` 或 `sa-spec map --json` 實測）。
- **其他 4 種支援語系完整範例（皆通過 `sa-spec check --strict`）**：
  - English (`en`)：[`examples/i18n/en/`](examples/i18n/en/)
  - 简体中文 (`zh-CN`)：[`examples/i18n/zh-CN/`](examples/i18n/zh-CN/)
  - 日本語 (`ja`)：[`examples/i18n/ja/`](examples/i18n/ja/)
  - 한국어 (`ko`)：[`examples/i18n/ko/`](examples/i18n/ko/)

## 更新紀錄

### v0.3.1
- **v0.3.0 全方位 QA 審查修復、資安強化與生命週期加固**：
  - 補齊 `package.json` 打包 `ui.sh`/`ui.bat` 並強化跨平台腳本與 Windows UTF-8／CMD 版本檢查；強化 SVG XSS 與 Symlink 逃逸防護、Pages CI 離線安裝 `plantuml` + CJK 字型、unborn Git repo 首次歸檔閉環、`deprecate`/`restore`/`revise` 版號同步、OpenAPI `:cancel` 與 `array<T>` 解析、非規格目錄啟動引導，以及 5 語系 `AGENTS.md` / `SKILL.md` / `instructions` 的 `pagesDeploy` 同步。

### v0.3.0
- **本機 Web 規格工作台 (`sa-spec ui`) 與靜態 Pages 自動部署**：
  - 新增 `sa-spec ui`（含總覽首頁、`REQ-xxx` / `refs.md` 超連結、`master-schema` 快速跳表、站內與 Risk Map `← 返回`、頁尾與浮動 `↑ TOP`、原生資料夾選擇器與一鍵 `ui.sh` / `ui.bat`），支援 `sa-spec ui --export` 匯出靜態網站與初次 `scc` 詢問／記憶 `Pages 自動部署`。

### v0.2.18
- **Salt Wireframe、OpenAPI Flow Mapping、PDF 排版與 `srs/history` 一致性增強**：
  - 修正 `@startsalt` 大括號誤判與 OpenAPI `title` flow mapping，新增 `SRS_HISTORY_MISMATCH` 檢查，並強化 PDF 中文字型與長圖自適應排版。

### v0.2.16
- **選配 MCP 專案管理串接、反過度設計規則 (`simplicity`) 與全語系 i18n 範例**：
  - `scp` / `scc` / `scd` / `scr` 支援選配 Jira / Trello / Linear / GitHub Issue MCP 協作，且 `reindex` / `finalize` 自動將 `srs.md` 檔頭外部單號與完整 URL 保留於 `project/index.md`；新增內建規則 `simplicity`（YAGNI）並補齊 `examples/i18n/{en,zh-CN,ja,ko}/` 與升級版 `examples/basic-login/`。

### v0.2.15
- **雙向關聯表 (`refs.md`)、`master-schema.md`、`.sa-spec/rules` 與 `@loviusc/sa-qa` 串接文件**：
  - 自動生成 `project/refs.md`、`project/_deprecated/refs.md` 與 `project/master-schema.md` 快照，支援 `.sa-spec/rules/*.md` 專案客製規則擴充，並於全語系 README 加入下游 QA 姊妹套件 `@loviusc/sa-qa` 說明。

### v0.2.14
- **關聯與風險心智圖 (`sa-spec map`) 與全語系文件同步**：
  - 新增 `sa-spec map [--focus <REQ-001|table|api>] [--puml] [--html] [--json]`，自動計算 1-hop 直接影響、2-hop 連鎖爆炸半徑與紅／黃／綠風險評級，並於 `new`、`revise`、`instructions analyze` 自動檢查、`finalize` 同步更新 `project/mindmap.puml`；同步補齊 5 語系 `README*.md`。

### v0.2.13
- **`scc` 預設自動合併清分支、既有 `REQ-xxx` 修訂分支與多語佔位詞閘門強化**：
  - `sa-spec finalize` 預設自動合併回 `master`/`main`、推送遠端並刪除已合併 feature 分支（遠端主分支受保護時自動退回保留分支）；新增 `sa-spec revise --id REQ-xxx` 開立 `feat/REQ-xxx-<slug>` 修訂分支且保留原編號；補齊獨立段落與簡中 `待补充` 佔位詞檢查。

### v0.2.12
- **純後端 `--no-ui` 旗標與 OpenAPI / DB 解析精度強化**：
  - `sa-spec new --no-ui` 支援全 5 語系純後端建檔；OpenAPI 冒號路徑／引號 schema 與 `extractDbTables` 解析精度強化。

### v0.2.11
- **預設安全 PR 合併、`已審核` 佔位閘門與 `sequence.puml` 語意命名**：
  - `sa-spec finalize` 預設改為 `pr` 模式（`--auto-merge` / `合併策略：auto-merge` 為顯式 opt-in），`SKILL.md` 與 `AGENTS.md` 同步更新。
  - `sa-spec check` 新增 `已審核` 需求佔位內容閘門（`APPROVED_HAS_PLACEHOLDER`），並將 `analyze` 改為優先透過 `impactIndex` 過濾相關 `REQ-*`。
  - 預設 UML 範本由 `uml/main.puml` 更名為 `uml/sequence.puml`，並新增完整範例專案 [`examples/basic-login/`](examples/basic-login/)。

> 完整歷史版本紀錄請見 [CHANGELOG.md](CHANGELOG.md)。

