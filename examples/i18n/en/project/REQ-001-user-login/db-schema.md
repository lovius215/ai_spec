# REQ-001 Database Design (DB Schema)

- Status: Approved

## users
| Column | Type | Nullable | Constraints | Description |
|---|---|---|---|---|
| id | UUID | NO | PK | Member primary key |
| email | VARCHAR(255) | NO | UNIQUE | Login Email |
| password_hash | VARCHAR(255) | NO | - | bcrypt password hash |
| status | VARCHAR(20) | NO | DEFAULT 'active' | active / disabled / locked |
| failed_attempts | INTEGER | NO | DEFAULT 0 | Consecutive failure count |

## login_audit_logs
| Column | Type | Nullable | Constraints | Description |
|---|---|---|---|---|
| id | BIGSERIAL | NO | PK | Audit log primary key |
| user_id | UUID | YES | FK -> users(id) | Related member |
| result | VARCHAR(20) | NO | - | SUCCESS / FAILED |
| created_at | TIMESTAMPTZ | NO | DEFAULT NOW() | Creation timestamp |
