# REQ-002 開發交接摘要 (Handoff)

- 狀態：已棄用

<!-- sa-spec:deprecation-handoff:start -->
## 棄用與程式碼移除交接指引
- **棄用日期**：2026-11-20
- **棄用原因**：改用 JWT 無狀態認證（REQ-001）
- **替代需求**：`REQ-001`
- **程式碼下線範圍**：移除 `POST /api/v1/auth/legacy-cookie` 路由與 `legacy_sessions` 讀寫邏輯；無 UI 介面需求。
- **資料庫安全鐵律**：嚴禁 AI 自主執行 `DROP TABLE`、`DROP COLUMN`、`TRUNCATE` 或 `DELETE`；`legacy_sessions` 之資料表歸檔與刪除須由人工審核介入執行。
<!-- sa-spec:deprecation-handoff:end -->

## API 契約
- `POST /api/v1/auth/legacy-cookie`（已棄用，遷移至 `REQ-001` `POST /api/v1/auth/login`）。

## DB 變更
- 停止寫入 `legacy_sessions`；保留歷史結構待人工審核下線。

## UI / 畫面規格
- 無 UI 介面需求。

## 驗收條件
- 確認舊版 Cookie 路由已自應用程式移除，且未執行任何自動化破壞性 SQL。
