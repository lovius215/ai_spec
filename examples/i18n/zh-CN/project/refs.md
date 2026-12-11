# 关联对照表（Table / API ↔ 功能）

> 由 `sa-spec` 自动生成与维护（仅含现行需求与草稿；已弃用需求请见 `project/_deprecated/refs.md`）。请勿手动编辑。

## DB Table → 功能关联

| Table | 关联需求 | 外键参照 (FK) | 共享状态 |
|---|---|---|---|
| `login_audit_logs` | REQ-001 | - | 独占 |
| `users` | REQ-001 | - | 独占 |

## API Endpoint → 功能关联

| API Endpoint | 关联需求 |
|---|---|
| `POST /api/v1/auth/login` | REQ-001 |

## 功能 (REQ-*) → Table / API 总览

| 需求编号 | 标题 | 状态 | 涉及 Tables | 涉及 APIs | 直接关联 (1-hop) |
|---|---|---|---|---|---|
| REQ-001 | 会员账号密码登录 | 已审核 | `login_audit_logs`, `users` | `POST /api/v1/auth/login` | - |
