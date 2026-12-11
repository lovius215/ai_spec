# REQ-001 データベース設計 (DB Schema)

- ステータス：承認済み

## users
| カラム | 型 | Nullable | 制約 | 説明 |
|---|---|---|---|---|
| id | UUID | NO | PK | 会員主キー |
| email | VARCHAR(255) | NO | UNIQUE | ログイン用 Email |
| password_hash | VARCHAR(255) | NO | - | bcrypt ハッシュ |
| status | VARCHAR(20) | NO | DEFAULT 'active' | active / disabled / locked |
| failed_attempts | INTEGER | NO | DEFAULT 0 | 連続失敗回数 |

## login_audit_logs
| カラム | 型 | Nullable | 制約 | 説明 |
|---|---|---|---|---|
| id | BIGSERIAL | NO | PK | 監査ログ主キー |
| user_id | UUID | YES | FK -> users(id) | 対象会員 |
| result | VARCHAR(20) | NO | - | SUCCESS / FAILED |
| created_at | TIMESTAMPTZ | NO | DEFAULT NOW() | 作成日時 |
