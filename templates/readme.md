# 系統分析規格專案

本專案使用 `@loviusc/sa-spec` 管理系統分析規格文件，完整分析規範與補充規則由 `sa-spec` CLI 動態提供（專案目錄不額外放置 `skills/` 與 `rules/`）。

- `AGENTS.md`：AI 協作入口與核心紅線規範。
- `project/system-spec.md`：系統總體概覽、鎖定語言與規範版本。
- `project/index.md`：需求總索引（可透過 `sa-spec reindex` 自動重建）。
- `project/refs.md`：Table / API ↔ 需求雙向關聯對照表。
- `project/master-schema.md`：現行系統 DB Schema 欄位快照。
- `project/REQ-xxx-<name>/`：已確認歸檔的需求規格（含 `srs.md`、`uml/`、`openapi.yaml`、`db-schema.md`、`handoff.md`、`history.md`）。

## 常用指令

- `sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`：讀取對應階段流程與完整分析規範
- `sa-spec rules [name|all]`：查詢內建補充規則
- `sa-spec templates [name] [--lang <code>]`：讀取內建規格範本
- `sa-spec ui [--port 4310] [--export [dir]]`：開啟本機 Web 規格工作台或匯出靜態 Pages 網站
- `sa-spec pages [--provider github|gitlab|bitbucket|none]`：設定靜態 Pages 自動部署
- `sa-spec check`：檢查專案結構、規範版本、需求交付物完整性與重複序號
- `sa-spec map [--focus <target>] [--puml] [--html]`：檢視全專案關聯與 1-hop / 2-hop 風險心智圖
- `sa-spec pdf <REQ-001|file.md>`：匯出規格書 PDF

## 下游 QA 測試串接（`@loviusc/sa-qa`）

本專案產出的 `project/` 規格（`index.md`、`system-spec.md`、`REQ-*`、`refs.md`、`_deprecated/`）可直接搭配姊妹套件 [`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) 進行 QA 測試設計、規格異動比對（`sa-qa diff`）與人工驗收報告匯出：

```bash
npm install -g @loviusc/sa-qa
sa-qa init --spec-dir /path/to/this-spec-project
```
