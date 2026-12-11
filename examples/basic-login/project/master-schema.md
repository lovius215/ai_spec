# Master DB Schema（現行系統資料表快照）

> 由 `sa-spec` 依 `REQ-*` 編號順序自動彙整（僅含現行需求與草稿；已棄用需求不納入）。請勿手動編輯。

## 現行資料表總覽

| Table | 欄位數 | 演化來源 (REQ-*) | 最後更新 |
|---|---|---|---|
| `login_audit_logs` | 4 | REQ-001 | REQ-001 |
| `users` | 5 | REQ-001 → draft:passwordless-login | draft:passwordless-login |

## 各資料表最新欄位定義 (As-Is Snapshot)

### `login_audit_logs`

- 演化來源: REQ-001

| 欄位 | 型別 | Nullable | 約束 | 說明 | 演化來源 |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL` | NO | PK | 紀錄主鍵 | REQ-001 |
| `user_id` | `UUID` | YES | FK -> users(id) | 關聯會員 | REQ-001 |
| `result` | `VARCHAR(20)` | NO | - | SUCCESS / FAILED | REQ-001 |
| `created_at` | `TIMESTAMPTZ` | NO | DEFAULT NOW() | 建立時間 | REQ-001 |

### `users`

- 演化來源: REQ-001 → draft:passwordless-login

| 欄位 | 型別 | Nullable | 約束 | 說明 | 演化來源 |
|---|---|---|---|---|---|
| `id` | `UUID` | NO | PK | 會員主鍵 | REQ-001 |
| `email` | `VARCHAR(255)` | NO | UNIQUE | 登入 Email | REQ-001 |
| `password_hash` | `VARCHAR(255)` | YES | - | 擬放寬為可空（與 REQ-001 衝突，待確認） | REQ-001 → draft:passwordless-login |
| `status` | `VARCHAR(20)` | NO | DEFAULT 'active' | active / disabled / locked | REQ-001 |
| `failed_attempts` | `INTEGER` | NO | DEFAULT 0 | 連續失敗次數 | REQ-001 |
