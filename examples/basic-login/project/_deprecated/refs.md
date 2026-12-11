# 已棄用需求關聯與原因對照表

> 由 `sa-spec` 自動生成與維護，記錄已棄用需求的 Table / API 關聯、棄用日期與原因。請勿手動編輯。

## 已棄用需求總覽（含日期與原因）

| 需求編號 | 標題 | 棄用日期 | 棄用原因 | 替代需求 | 涉及 Tables | 涉及 APIs |
|---|---|---|---|---|---|---|
| REQ-002 | 舊版 Cookie Session 登入 | 2026-11-20 | 改用 JWT 無狀態認證（REQ-001） | REQ-001 | `legacy_sessions` | `POST /api/v1/auth/legacy-cookie` |

## DB Table → 已棄用歷史需求

| Table | 已棄用需求（日期 / 原因） |
|---|---|
| `legacy_sessions` | REQ-002 (2026-11-20: 改用 JWT 無狀態認證（REQ-001）) |
