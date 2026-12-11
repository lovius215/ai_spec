# Master DB Schema（现行系统数据表快照）

> 由 `sa-spec` 按 `REQ-*` 编号顺序自动汇总（仅含现行需求与草稿；已弃用需求不纳入）。请勿手动编辑。

## 现行数据表总览

| Table | 字段数 | 演化来源 (REQ-*) | 最后更新 |
|---|---|---|---|
| `login_audit_logs` | 4 | REQ-001 | REQ-001 |
| `users` | 5 | REQ-001 | REQ-001 |

## 各数据表最新字段定义 (As-Is Snapshot)

### `login_audit_logs`

- 演化来源: REQ-001

| 字段 | 类型 | Nullable | 约束 | 说明 | 演化来源 |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL` | NO | PK | 日志主键 | REQ-001 |
| `user_id` | `UUID` | YES | FK -> users(id) | 关联会员 | REQ-001 |
| `result` | `VARCHAR(20)` | NO | - | SUCCESS / FAILED | REQ-001 |
| `created_at` | `TIMESTAMPTZ` | NO | DEFAULT NOW() | 创建时间 | REQ-001 |

### `users`

- 演化来源: REQ-001

| 字段 | 类型 | Nullable | 约束 | 说明 | 演化来源 |
|---|---|---|---|---|---|
| `id` | `UUID` | NO | PK | 会员主键 | REQ-001 |
| `email` | `VARCHAR(255)` | NO | UNIQUE | 登录 Email | REQ-001 |
| `password_hash` | `VARCHAR(255)` | NO | - | bcrypt 哈希 | REQ-001 |
| `status` | `VARCHAR(20)` | NO | DEFAULT 'active' | active / disabled / locked | REQ-001 |
| `failed_attempts` | `INTEGER` | NO | DEFAULT 0 | 连续失败次数 | REQ-001 |
