# 關聯對照表（Table / API ↔ 功能）

> 由 `sa-spec` 自動生成與維護（僅含現行需求與草稿；已棄用需求請見 `project/_deprecated/refs.md`）。請勿手動編輯。

## DB Table → 功能關聯

| Table | 關聯需求 | 外鍵參照 (FK) | 共享狀態 |
|---|---|---|---|
| `login_audit_logs` | REQ-001 | - | 獨佔 |
| `users` | REQ-001, passwordless-login (draft) | - | 共用 (2) |

## API Endpoint → 功能關聯

| API Endpoint | 關聯需求 |
|---|---|
| `POST /api/v1/auth/login` | REQ-001, passwordless-login (draft) |

## 功能 (REQ-*) → Table / API 總覽

| 需求編號 | 標題 | 狀態 | 涉及 Tables | 涉及 APIs | 直接關聯 (1-hop) |
|---|---|---|---|---|---|
| passwordless-login | 無密碼登入（衝突示範草稿） | 待確認 | `users` | `POST /api/v1/auth/login` | REQ-001-user-login |
| REQ-001 | 會員帳號密碼登入 | 已審核 | `login_audit_logs`, `users` | `POST /api/v1/auth/login` | passwordless-login |
