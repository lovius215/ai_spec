# REQ-001 数据库设计 (DB Schema)

- 状态：已审核

## users
| 字段 | 类型 | Nullable | 约束 | 说明 |
|---|---|---|---|---|
| id | UUID | NO | PK | 会员主键 |
| email | VARCHAR(255) | NO | UNIQUE | 登录 Email |
| password_hash | VARCHAR(255) | NO | - | bcrypt 哈希 |
| status | VARCHAR(20) | NO | DEFAULT 'active' | active / disabled / locked |
| failed_attempts | INTEGER | NO | DEFAULT 0 | 连续失败次数 |

## login_audit_logs
| 字段 | 类型 | Nullable | 约束 | 说明 |
|---|---|---|---|---|
| id | BIGSERIAL | NO | PK | 日志主键 |
| user_id | UUID | YES | FK -> users(id) | 关联会员 |
| result | VARCHAR(20) | NO | - | SUCCESS / FAILED |
| created_at | TIMESTAMPTZ | NO | DEFAULT NOW() | 创建时间 |
