# 公司資安與開發補充規範（專案客製規則範例）

> 本檔案位於 `.sa-spec/rules/`，會由 `sa-spec instructions` 與 `sa-spec rules` 自動載入，且執行 `sa-spec upgrade` 時不會被覆蓋。

## 1. 認證與憑證安全
- 密碼雜湊必須使用 `bcrypt`（cost >= 10）或 `Argon2id`，禁止使用 MD5 / SHA-1 / 明文儲存。
- Access Token 有效期限不得超過 15 分鐘；Refresh Token 必須可撤銷並記錄稽核日誌。

## 2. PII 與稽核規範
- `email`、`phone` 等個人資料不得輸出至純文字錯誤日誌（Log）。
- 所有認證端點必須定義明確的 Rate Limit 與統一錯誤格式 `{ "code": string, "message": string }`。
