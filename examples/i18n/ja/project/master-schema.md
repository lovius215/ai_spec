# Master DB Schema（現行テーブルスナップショット）

> `sa-spec` により現行 `REQ-*` 順で自動統合（廃止要件は除外）。手動編集不可。

## 現行テーブル一覧

| Table | カラム数 | 変更履歴 (REQ-*) | 最終更新 |
|---|---|---|---|
| `login_audit_logs` | 4 | REQ-001 | REQ-001 |
| `users` | 5 | REQ-001 | REQ-001 |

## 最新カラム定義 (As-Is Snapshot)

### `login_audit_logs`

- 変更履歴: REQ-001

| カラム名 | 型 | Nullable | 制約 | 説明 | 変更元 |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL` | NO | PK | 監査ログ主キー | REQ-001 |
| `user_id` | `UUID` | YES | FK -> users(id) | 対象会員 | REQ-001 |
| `result` | `VARCHAR(20)` | NO | - | SUCCESS / FAILED | REQ-001 |
| `created_at` | `TIMESTAMPTZ` | NO | DEFAULT NOW() | 作成日時 | REQ-001 |

### `users`

- 変更履歴: REQ-001

| カラム名 | 型 | Nullable | 制約 | 説明 | 変更元 |
|---|---|---|---|---|---|
| `id` | `UUID` | NO | PK | 会員主キー | REQ-001 |
| `email` | `VARCHAR(255)` | NO | UNIQUE | ログイン用 Email | REQ-001 |
| `password_hash` | `VARCHAR(255)` | NO | - | bcrypt ハッシュ | REQ-001 |
| `status` | `VARCHAR(20)` | NO | DEFAULT 'active' | active / disabled / locked | REQ-001 |
| `failed_attempts` | `INTEGER` | NO | DEFAULT 0 | 連続失敗回数 | REQ-001 |
