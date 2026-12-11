# 系统总体规范书 (System Spec)

- 规范版本：0.2.16
- 项目名称：会员登录示例系统
- 主要语言：简体中文 (zh-CN)
- 合并策略：auto-merge
- 状态：已审核

## 1. 系统模块总览
- 认证模块（`REQ-001`）：账号密码登录与 JWT 签发。

## 2. 跨模块通用规范
- REST API 路径统一以 `/api/v1/` 开头，错误响应统一使用 `{ "code": string, "message": string }`。
