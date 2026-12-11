# REQ-001 开发交接摘要 (Handoff)

- 状态：已审核

## 1. 开发目标
实现会员 Email + 密码登录流程与 JWT Access Token 签发。

## 2. 要开发什么
- `POST /api/v1/auth/login` REST API 接口与参数校验。
- `users` 密码哈希验证、失败锁定计数与 `login_audit_logs` 审计写入。
- 按 `uml/wireframe.puml` 实现登录表单与错误提示。

## 3. 不要开发什么
- 本需求不包含注册、忘记密码重置与第三方 OAuth 登录。

## 4. 来源文档索引
- `srs.md`
- `uml/sequence.puml`
- `uml/wireframe.puml`
- `openapi.yaml`
- `db-schema.md`

## 5. 角色与权限
- 仅 `status = 'active'` 的会员可成功获取 JWT；`disabled` 返回 HTTP `403`。

## 6. API 契约
- `POST /api/v1/auth/login`：详见 `openapi.yaml`，成功返回 `200`（`accessToken`、`expiresIn`），失败返回 `401` / `403` / `429`。

## 7. DB 变更
- 新增或确认 `users` 与 `login_audit_logs` 表结构（详见 `db-schema.md`）。

## 8. UI / 界面规范
- 请参照 `uml/wireframe.puml` 实现登录界面与表单校验提示。

## 9. 验收条件
- 正常账号密码登录返回 `200`、错误密码返回 `401`、停用返回 `403`、连续 5 次失败返回 `429`。

## 10. 开发限制
- 密码与 JWT Secret 不得硬编码于代码中或输出至日志。

## 11. 建议实现范围
- 优先完成后端 `AuthService` 与单元测试，再联调前端登录表单。
