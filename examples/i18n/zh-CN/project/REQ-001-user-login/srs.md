# REQ-001 会员账号密码登录

- 状态：已审核
- 版本：1.0.0
- 外部编号：[AUTH-101](https://your-org.atlassian.net/browse/AUTH-101)

## 摘要
支持已注册会员通过 Email 与密码登录系统，验证通过后签发短期 JWT Access Token，并记录登录审计日志。

## 用户与角色
- **普通会员**：可输入 Email 与密码进行登录。
- **未验证／停用账号**：不可登录，须返回明确错误码。

## 功能需求
1. 用户在登录页面输入 `email` 与 `password` 后提交登录请求。
2. 后端按 `email` 查询 `users` 表，校验 bcrypt 密码哈希并确认账号状态为 `active`。
3. 验证成功后写入 `login_audit_logs`（`result = 'SUCCESS'`），签发有效期 15 分钟的 JWT。
4. 验证失败时写入失败审计日志；连续失败 5 次锁定账号 15 分钟。

## 非功能需求
- 密码严禁明文存储或输出至日志。
- 单次登录 REST API P95 响应时间须小于 300ms。

## 验收条件
- [x] 正确账号密码返回 HTTP `200` 与 `accessToken`。
- [x] 错误密码返回 HTTP `401`（`AUTH_INVALID_CREDENTIALS`）。
- [x] 停用账号返回 HTTP `403`（`AUTH_ACCOUNT_DISABLED`）。
- [x] 连续失败 5 次返回 HTTP `429`（`AUTH_RATE_LIMITED`）。
