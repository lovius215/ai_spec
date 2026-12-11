# Master DB Schema (As-Is System Snapshot)

> Auto-merged chronologically by `sa-spec` across active `REQ-*` and drafts (excludes `_deprecated`). Do not edit manually.

## Active Tables Summary

| Table | Columns | Sources (REQ-*) | Last Updated By |
|---|---|---|---|
| `login_audit_logs` | 4 | REQ-001 | REQ-001 |
| `users` | 5 | REQ-001 | REQ-001 |

## Latest Column Definitions (As-Is Snapshot)

### `login_audit_logs`

- Sources: REQ-001

| Column | Type | Nullable | Constraints | Description | Source |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL` | NO | PK | Audit log primary key | REQ-001 |
| `user_id` | `UUID` | YES | FK -> users(id) | Related member | REQ-001 |
| `result` | `VARCHAR(20)` | NO | - | SUCCESS / FAILED | REQ-001 |
| `created_at` | `TIMESTAMPTZ` | NO | DEFAULT NOW() | Creation timestamp | REQ-001 |

### `users`

- Sources: REQ-001

| Column | Type | Nullable | Constraints | Description | Source |
|---|---|---|---|---|---|
| `id` | `UUID` | NO | PK | Member primary key | REQ-001 |
| `email` | `VARCHAR(255)` | NO | UNIQUE | Login Email | REQ-001 |
| `password_hash` | `VARCHAR(255)` | NO | - | bcrypt password hash | REQ-001 |
| `status` | `VARCHAR(20)` | NO | DEFAULT 'active' | active / disabled / locked | REQ-001 |
| `failed_attempts` | `INTEGER` | NO | DEFAULT 0 | Consecutive failure count | REQ-001 |
