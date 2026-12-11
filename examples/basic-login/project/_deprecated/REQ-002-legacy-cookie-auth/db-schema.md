# REQ-002 資料庫設計 (DB Schema)

- 狀態：已棄用

## legacy_sessions
| 欄位 | 型別 | Nullable | 約束 | 說明 |
|---|---|---|---|---|
| id | UUID | NO | PK | Session 主鍵 |
| user_id | UUID | NO | FK -> users(id) | 關聯會員 |
| token | VARCHAR(128) | NO | UNIQUE | 舊版 Session Token |
| expires_at | TIMESTAMPTZ | NO | - | 到期時間 |
