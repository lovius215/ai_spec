# Changelog (`@loviusc/sa-spec`)

### v0.3.1
- **v0.3.0 全方位 QA 審查修復、資安強化與生命週期加固**：
  - **資安與轉繪強化**：強化 `sanitizeSvg` 阻斷 SMIL 實體編碼與 HTML5 `<desc>`/`<title>` 整合點 XSS 繞過並正規化 `preserveAspectRatio`；於專案總覽／Risk Map／PDF 合併全面加入 `realpathSync` Symlink 逃逸防護；強化本機 HTTP Server 的 `Host`/`Sec-Fetch-Site`/`Content-Type`/`400`/`413` 防護與 `EADDRINUSE` 錯誤提示，補上 Alpine 無 `curl` 時的 Node `fetch` fallback 與 `spawnAsync` 程序樹清理。
  - **打包、跨平台腳本與 Pages CI**：`package.json` `"files"` 納入 `ui.sh` / `ui.bat`；強化 `ui.sh` symlink 解析與全域 fallback、`ui.bat` UTF-8 / Windows CMD 版本解析 / 雙擊 `pause`；Pages CI 工作流（GitHub / GitLab / Bitbucket）內建離線安裝 `plantuml` + `graphviz` + CJK 字型；`sa-spec pages` 加入未初始化防呆、`none` 自動清理原 GitHub workflow，且 `finalize` 自動納管 workflow 檔。
  - **核心 CLI 生命週期與 Web Studio 體驗**：修正全新 `init` unborn Git repo 的 `new --branch` / `finalize` 閉環、`deprecate`/`restore`/`revise` 同步回寫 `srs.md` 最新版本（消除 `SRS_HISTORY_MISMATCH`）；統一跨模組五語系狀態詞與英文／韓文半形冒號；修正非規格目錄啟動 UI 空狀態引導、OpenAPI `:cancel` 路徑與 `array<T>` 解析、Markdown `externalRef` 超連結、`.code-block`/`.alert*` CSS、`Cmd/Ctrl+Click` 開新分頁、`navHistory` 與 `projectSeq` 防競態，以及 5 語系 `AGENTS.md` / `SKILL.md` / `instructions commit` 的 `pagesDeploy` 指引同步。

### v0.3.0
- **本機 Web 規格工作台 (`sa-spec ui`) 與靜態 Pages 自動部署**：
  - **本機 Web Studio (`sa-spec ui`、`ui.sh` / `ui.bat`)**：零外部依賴本機規格檢視器，支援總覽首頁（KPI、風險評級與分頁直達表）、多工作區切換與原生 OS 資料夾選擇器、`REQ-xxx` 與 `refs.md` 超連結直達、`master-schema` 資料表快速跳轉高亮、站內與 Risk Map `← 返回` 導覽、頁尾與浮動 `↑ TOP` 按鈕、工作階段快取與載入進度條。
  - **靜態 Pages 匯出與初次 `scc` 記憶 (`sa-spec ui --export` / `sa-spec pages` / `finalize --pages`)**：支援匯出唯讀靜態網站，`scc` 歸檔前若 `pagesDeploy` 尚未設定會詢問一次並記錄於 `project/system-spec.md`（後續不再重複詢問）。

### v0.2.18
- **Salt Wireframe、OpenAPI Flow Mapping、PDF 排版與 `srs/history` 一致性增強**：
  - **規格驗證與一致檢查**：修正 `uml/wireframe.puml`（`@startsalt`）遇到 `----` 分隔線與 `{{REQ_ID}}` 佔位符時的大括號誤判；放行 OpenAPI `title: { ... }` 單行 flow mapping；於 `sa-spec check` 新增 `srs.md` 與 `history.md` 最後一列版本／狀態一致性檢查（一般模式輸出 `WARNING` 並提醒檢查 `db-schema.md`／`handoff.md`，`--strict` 視為失敗，新增 `SRS_HISTORY_MISMATCH`）。
  - **PDF 與 PlantUML 匯出修正**：本機呼叫 `plantuml -tsvg -pipe -charset UTF-8` 自動注入跨平台中文字型 `-SdefaultFontName` 避免缺字／亂碼；`sanitizeSvg` 移除內聯固定像素 `width`/`height` style 並將 `.uml-diagram svg` 限制於 `max-height: 210mm !important`，消除長圖被切兩頁與多餘空白頁；強化 `code` / `<pre><code>` 的 `font-variant-ligatures: none`、`box-decoration-break: clone`、`tab-size: 2` 與表格短欄位 `white-space: nowrap`。
  - **內建規範補充**：於 `templates/rules/spec.md` 新增 OpenAPI Schema 欄位說明規則（要求使用 `description` 與 `example`，避免僅依賴 `#` 註解）。

### v0.2.17
- **全模組深度掃描修復與回歸測試補齊 (`#45`–`#47`)**：
  - **Git 與 CLI 生命週期防護**：修正 unborn branch 偵測、`project/_deprecated/` 編號隔離與陳舊分支防重複、保留字／`REQ-xxx` 草稿 slug 防護、`finalize` 主分支預先 `pull --ff-only` 與 `hasHeadCommit` 匯入遺漏、`revise` `origin/<main>` 查找與 `--no-track` 分支切換、數字前綴 slug 棄用解析，以及 `upgrade` 線框圖提示行過濾。
  - **規格驗證、風險圖譜與多語系解析強化**：修正 OpenAPI 頂層欄位／block scalar／外部 `$ref` 解析、PlantUML 去註解 `@start`/`@end` 一致性與 ER 關係括號配對、DB 引號 schema 與 MySQL/Allman 解析、`_deprecated/index.md` 同步檢查、`map.js` XSS 跳脫／日韓排除範圍／外鍵型別過濾，以及 `i18n.js` 語言優先序、粗體冒號與 CRLF 處理。
  - **PDF、指令與跨平台安裝腳本**：強化 SVG 事件屬性與巢狀標籤消毒、`data:` URL 白名單、`<base href>` 與 `htmlOnly` 隔離、原型鍵 (`hasOwnProperty`) 與 symlink 規則掃描防護，並新增 `.gitattributes` 鎖定 Windows `.bat` CRLF 換行與腳本防呆。

### v0.2.16
- **選配 MCP 專案管理串接、反過度設計規則 (`simplicity`) 與全語系 i18n 範例專案**：
  - **選配 MCP 串接與外部單號保留**：於 `propose` (`scp`)、`commit` (`scc`)、`deprecate` (`scd`) 與 `restore` (`scr`) 加入可選的 Jira / Trello / Linear / GitHub Issue MCP 協作指引；`extractSrsMetadata` 新增 `srs.md` 檔頭 `externalRef` 解析（支援多連結、平衡括號 URL 與五語系佔位詞過濾），`reindex` 與 `finalize` 自動將完整可點擊 URL 保留於 `project/index.md` 敘述欄，不受 80 字摘要截斷影響。
  - **新增內建反過度設計規則 (`simplicity`)**：新增 `templates/rules/simplicity.md`（`sa-spec rules simplicity`），規範 YAGNI、禁止擅自引入未確認基礎設施與最小 API / DB 表面積，並掛載至 `propose` / `analyze` 推薦規則與業務檢查清單。
  - **旗艦與全 5 語系 i18n 範例補齊**：升級 `examples/basic-login/`（補齊 Jira 外部連結、`_deprecated/`、`refs.md`、`master-schema.md` 與 `.sa-spec/rules/`），並新增 `examples/i18n/{en,zh-CN,ja,ko}/` 完整範例；強化 `extractDeprecationMeta` 支援粗體 Markdown 鍵名解析。

### v0.2.15
- **雙向關聯對照表 (`refs.md`)、`master-schema.md`、客製規則與 `@loviusc/sa-qa` 串接說明**：
  - **自動維護關聯對照表與 DB 快照**：自動生成 `project/refs.md` 與 `project/_deprecated/refs.md`（Table / API ↔ 需求雙向對照），並彙整 `project/master-schema.md`（As-Is DB Schema 欄位快照），強化 API 路徑參數正規化與敏感領域去噪。
  - **專案級客製規則擴充 (`.sa-spec/rules/*.md`)**：支援團隊自訂或擴充內建規則，不受 `sa-spec upgrade` 清除。
  - **全語系 README 補齊下游 `@loviusc/sa-qa` 說明**：於全部語系 README 與 `templates/readme.md` 補充姊妹套件 [`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) 的上下游串接關係。

### v0.2.14
- **關聯與風險心智圖 (`sa-spec map`) 與全 5 語系文件同步**：
  - **新增 `sa-spec map` 指令**：自動萃取 API、DB Tables、外鍵（`REFERENCES` / `FK ->`）、跨需求 `REQ-xxx` 引用、角色與外部整合，計算 **1-hop 直接影響、2-hop 連鎖爆炸半徑**與可解釋的紅／黃／綠（`HIGH` / `MEDIUM` / `LOW`）風險評級。
  - **多視角輸出**：支援終端機樹狀摘要、`--focus <REQ-001|table|api>`（含 `req:`/`table:`/`db:`/`api:` 前綴）、PlantUML `@startmindmap`（`--puml`）、離線單檔互動 SVG HTML（`--html`）與 `--json`。
  - **自動化串接檢查與 `spm` 簡寫**：於 `sa-spec new`、`sa-spec revise`、`sa-spec instructions analyze/propose` 自動執行關聯與風險檢查，並在 `sa-spec finalize` 時同步更新受追蹤的 `project/mindmap.puml`；新增 AI Chat 指令 `spec:map`（`spm`）支援隨時重檢與修正，並將終端機操作收斂為 `init` / `upgrade` 兩指令。
  - **風險門檻 Subagent 審查**：於 `sca` / `spm` 加入省 Token 門檻（`LOW` 風險直接自審；僅 `HIGH` 風險或關聯需求 ≥ 3 個時派 1 個唯讀審查 Subagent 針對相關 `REQ-*` 挑錯）。
  - **全語系 README 補齊**：同步補齊 `README.zh-CN.md`、`README.ja.md`、`README.ko.md` 的 `revise`、`map`、`spm`、`--no-ui`、預設 `auto-merge` 清分支說明與全 5 語系流程圖。

### v0.2.13
- **`scc` 預設自動合併清分支、既有 `REQ-xxx` 修訂分支與多語佔位詞閘門強化**：
  - **`scc` 預設合併回主分支並自動清理分支**：`sa-spec finalize` 預設採 `auto-merge` 模式，自動切回 `master`/`main` 合併、推送遠端，並自動刪除已合併的本機與遠端 feature 分支；若遠端主分支受保護導致推送失敗，自動退回本機主分支並保留 feature 分支改走 PR（亦支援 `--pr` / `--no-merge` 與 `--keep-branch`）。
  - **支援既有需求修訂 (`sa-spec revise --id REQ-xxx`)**：`scc` 後需再次修改已歸檔需求時，自動從最新主分支建立 `feat/REQ-xxx-<slug>` 修訂分支（自動推送遠端並將審核狀態重設為 `待確認`），再次 `finalize` 時自動識別主分支既有需求並**保留原 `REQ-xxx` 編號不跳號**。
  - **佔位詞閘門與 5 語系規範同步**：`APPROVED_HAS_PLACEHOLDER` 補齊獨立段落佔位詞（如 `db-schema.md` 單行 `待補充。` / `TBD.`）與簡體中文 `待补充` 檢查；全面同步 5 語系 `AGENTS` 與 `SKILL.md`。

### v0.2.12
- **主分支保護、純後端 `--no-ui` 旗標與 OpenAPI / DB 解析精度強化**：
  - **純後端需求建檔旗標 (`--no-ui`)**：`sa-spec new --no-ui` 支援全 5 語系，建立時自動略過 `uml/wireframe.puml` 並於 `srs.md` 與 `handoff.md` 標記無 UI 介面需求。
  - **OpenAPI / DB 解析與 JSON 輸出修正**：支援含冒號自訂動詞路徑（如 `/api/v1/orders/{id}:cancel`）、PathItem 同層欄位接在 HTTP method 後方、巢狀 `components.<section>.<name>` 與引號 schema 名稱檢查；`extractDbTables` 支援章節編號並排除多字英文說明標題誤判；修正非 `--strict` 模式下 `check --json` 的 `SCOPE_LOCK_MULTI_REQ` 一致性。

### v0.2.11
- **預設安全 PR 合併、`已審核` 佔位閘門與 `sequence.puml` 語意命名**：
  - **預設合併策略改為 `pr`**：`sa-spec finalize` 預設只推送 feature 分支，不再未經 `--auto-merge`（或 `合併策略：auto-merge`）直接動主分支。
  - **`已審核` 佔位內容完整度閘門**：`sa-spec check`（`APPROVED_HAS_PLACEHOLDER`）在需求標示為 `已審核` / `Approved` 時，自動阻擋仍殘留「待補充 / TBD」的交付物。
  - **影響索引過濾與誠實邊界說明**：`sa-spec instructions analyze` 與 `SKILL.md` / `AGENTS.md` 同步改為先透過 `impactIndex`（`sa-spec impact`）過濾相關 `REQ-*` 再細讀；README 明確區分 CLI 確定性保證與 AI 規範約束。
  - **預設 UML 範本語意化**：預設圖檔由 `uml/main.puml` 更名為 `uml/sequence.puml`（保留 `uml-main` 向下相容別名）。
  - **完整範例專案**：新增 [`examples/basic-login/`](examples/basic-login/)（含完整已審核 `REQ-001-user-login` 規格套件、`passwordless-login` 碰撞草稿與 `CONFLICT-DEMO.md` 衝突示範）。

### v0.2.10
- **語法層預檢、跨需求影響矩陣與無瀏覽器 HTML 匯出**：
  - **OpenAPI 3.0.3 & PlantUML 語法預檢**：`sa-spec check` 新增檢查 `paths` 路徑前綴、HTTP method `responses` 必填、內部 `$ref` 存在性（`OPENAPI_CONTRACT_INVALID`），以及 `.puml` 空圖與大括號配對檢查（`PLANTUML_SYNTAX_INVALID`）。
  - **跨需求輕量影響矩陣 (`sa-spec impact`)**：自動萃取各需求的 API Endpoints 與 DB Tables、偵測重疊碰撞，並自動注入 `sa-spec instructions analyze`，大幅降低多需求時的 AI Context 成本與漏檢率。
  - **無頭／CI 環境支援**：新增 `sa-spec pdf <target> --html` 輸出獨立 HTML，並在 `sa-spec doctor` 主動回報本機 PDF 瀏覽器與 PlantUML CLI 可用狀態。

### v0.2.9
- **任務雙重檢查規範與 Harness Engineering 硬護欄升級**：
  - **事前說明與雙重檢查清單**：`sa-spec instructions`、`SKILL.md`、`rules review` 與 5 語系 `AGENTS.md` 全面強制「做事前先說明任務＋任務清單（Task Checklist）＋流程檢查清單（Process Checklist）＋業務檢查清單（Business Checklist）」。
  - **跨文件矛盾與 OpenAPI YAML 結構檢查**：`sa-spec check` 新增 UI / 審核狀態（含 5 語系狀態詞）/ API 契約跨文件矛盾偵測，以及 OpenAPI YAML 縮排與必要欄位驗證。
  - **結構化回饋與範圍鎖定**：新增 `sa-spec check --json`（輸出結構化 `rule` 與 `fixHint`）與多 `REQ-*` 範圍鎖定檢查（`--strict` 阻擋跨需求誤改，必要時可用 `--allow-multi-req` 放行）。
  - **Git `pre-commit` Hook 與多項邊界防護**：新增 `sa-spec init --hooks` 與 `sa-spec hooks [install|remove|status]`；強化 PDF 暫存渲染與 `--browser` 驗證、合併衝突自動 `git merge --abort` 復原，以及全專案檔案／目錄型別（`EISDIR`/`ENOTDIR`）與大小寫 `REQ-*` 防撞檢查。

### v0.2.8
- **OpenSpec 風格 CLI 內建規範架構（隱藏工作區 `skills/` 與 `rules/`）**：
  - **乾淨初始化架構**：執行 `sa-spec init`（含 `--full` 向下相容參數）建立的工作區不再產生 `skills/` 與 `rules/` 資料夾，僅保留 `AGENTS.md`、`readme.md` 與 `project/`，保持規格專案整潔並避免規範副本與套件更新脫鉤。
  - **新增動態規範與範本指令**：新增 `sa-spec instructions [init|propose|analyze|commit|pdf] [--with-rules] [--json]`、`sa-spec rules [name|all] [--list] [--json]` 與 `sa-spec templates [name] [--list] [--json]`，即時由全域套件輸出工作區上下文、系統分析技能與補充規則。
  - **舊版工作區升級自動清理**：執行 `sa-spec upgrade`（新增別名 `sa-spec update`）時，會更新 `AGENTS.md`（保留既有 `<claude-mem-context>`）、自動刪除舊版由套件產生的 `skills/` 與 `rules/`（自訂檔案會保留並發出 `WARNING` 提示，亦支援 `--dry-run` 與 `--keep-legacy`），並保護套件原始碼主目錄不被誤刪。

### v0.2.7
- **新增 Markdown 轉 PDF 指令（`spec:pdf` / `spd` / `sa-spec pdf`）與跨平台獨立安裝腳本**：
  - **Markdown 轉 PDF 支援**：新增 AI 指令 `spec:pdf`（簡寫 `spd`）與 CLI 指令 `sa-spec pdf <target> [--split] [--output out.pdf]`（及 `--all`），支援單一 `.md` 轉換、需求目錄整包合併匯出成一份完整規格書 PDF，或加 `--split` 各檔獨立匯出。
  - **跨平台獨立管理腳本**：新增 macOS / Linux（`install.sh`、`update.sh`、`uninstall.sh`）與 Windows（`install.bat`、`update.bat`、`uninstall.bat`）6 個獨立執行腳本，一鍵完成安裝、更新與解除安裝。

### v0.2.6
- **Git Remote 自動推送鐵律（Remote Auto-Push）**：
  - **`scp` 建立分支自動推上遠端**：執行 `spec:propose`（`scp`）或 `sa-spec new --branch` 建立 feature 分支後，自動偵測是否有設定 Git remote；若有則立即將新分支推送至遠端（`git push -u <remote> feat/<name>`）。
  - **`scc` 先推分支再領號與主分支自動推送**：執行 `spec:commit`（`scc`）或 `sa-spec finalize` 時，若有設定 Git remote，會**先將目前分支推送至 remote 並同步遠端狀態**，接著才查詢主分支（`master`/`main`）最新可用序號定號，完成 feature 分支提交與推送；自動合併回主分支後，**自動將主分支推送至 remote**。

### v0.2.5
- **支援前端 UI 線框圖（PlantUML Salt Code-as-Wireframe）**：
  - **純文字代碼化線框圖**：在 `uml/` 目錄新增標準 `uml/wireframe.puml`，使用 PlantUML Salt 語法（`@startsalt ... @endsalt`）以純文字定義頁面排版、輸入欄位、選項與按鈕，可直接在 VS Code 渲染預覽，並可納入 Git 版本追蹤。
  - **AI 開發交接前後閉環**：`srs.md` 與 `handoff.md` 新增「UI / 畫面規格」區塊，前端需求直接引用 `uml/wireframe.puml`，供 OpenSpec / Claude Code 精準產出前端元件；純後端需求則標示「無 UI 介面需求」。
  - **版本升級（`sa-spec upgrade`）既有需求防護**：升級時主動掃描既有需求，若偵測到前端介面描述且缺少 wireframe 則發出補齊提示；已標記無 UI 之純後端需求則略過，不盲目覆蓋既有規格。

### v0.2.4
- **序號重複主動告警與重新定號自癒支援**：
  - **唯一性主動檢驗**：`sa-spec check` 與 `sa-spec reindex` 加入重複序號檢測，遇到衝突時即時發出 WARNING 告警並列出衝突目錄與修復建議。
  - **重新定號（Re-number）自癒**：`sa-spec finalize` 智慧支援既有 `REQ-xxx` 目錄重新定號，自動計算最新序號並批次更新目錄內所有檔案的舊編號，零手動修復負擔。
  - **Quick Start 精簡**：移除頂部容易引起誤解的手動建立分支指令，聚焦 AI 工作流。

### v0.2.3
- **自動領號與合併至主分支（Git-Flow 自動化閉環）**：
  - **自動從主分支取新號**：執行 `spec:commit`（`scc`）或 `sa-spec finalize` 時，自動向主分支（`master`/`main`）查詢最新已使用最大序號並定號（`REQ-xxx`），自動置換內部佔位符 `{{REQ_ID}}`，徹底防止多人協作時在 feature 分支發生的號碼撞車與落後問題。
  - **合併支援**：完成 feature 分支 commit 後，支援自動或手動合併回主分支並重新整理 `project/index.md`。

### v0.2.2
- **npm 首頁與專案文件全多語系化（Multi-Language Documentation on npm）**：
  - 新增 `README.en.md`、`README.zh-CN.md`、`README.ja.md`、`README.ko.md` 與 `README.zh-TW.md`。
  - 在 `package.json` 補充 `repository`、`homepage` 與 `bugs` 欄位。

### v0.2.1
- **5 國語言與國際化支援（i18n）**：支援 `zh-TW`、`en`、`zh-CN`、`ja`、`ko`，初始化鎖定語言，技術專有名詞保留英文原文。

### v0.2.0
- **多人協作 Git-Flow 解決方案（延遲綁定序號與零衝突索引）**：引入 `{{REQ_ID}}` 延遲定號與 `sa-spec reindex`。

### v0.1.3
- **支援指令簡寫別名**：`sci` / `scp` / `sca` / `scc`（以及後續的 `spd`）。

### v0.1.2
- **新增 `sa-spec upgrade` 版本升級指令**：同步 `AGENTS.md`、遷移舊版 `uml.puml` 與 `--dry-run` 預覽。

### v0.1.1
- **PlantUML 檔案架構重構**：由單一 `uml.puml` 改為 `uml/` 目錄化結構並強制單檔單圖原則。
