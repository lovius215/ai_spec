# REQ-002 舊版 Cookie Session 登入

- 狀態：已棄用
- 版本：1.1.0
- 外部單號：[AUTH-050](https://your-org.atlassian.net/browse/AUTH-050)

## 摘要
舊版伺服器端 Cookie Session 認證流程；已由 `REQ-001`（JWT 無狀態認證）取代並下線。

## 使用者與角色
- **一般會員**：過去透過表單送出帳密並建立伺服器端 Session Cookie。

## 功能需求
1. 使用者呼叫舊版登入端點後寫入 `legacy_sessions` 資料表並回傳 `Set-Cookie`。
2. 自 `2026-11-20` 起全面改用 `REQ-001` 的 JWT 認證，本端點停止新功能開發並進入下線遷移。

## 驗收條件
- [x] 所有用戶端已遷移至 `POST /api/v1/auth/login`（`REQ-001`）。
- [x] 新版 API 不再簽發 `legacy_sessions` Cookie。
