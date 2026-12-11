# 参照マップ（Table / API ↔ 要件）

> `sa-spec` により自動生成されます（現行要件・ドラフトのみ；廃止要件は `project/_deprecated/refs.md` を参照）。手動編集不可。

## DB Table → 要件マッピング

| Table | 関連要件 | 外部キー (FK) | 共有状態 |
|---|---|---|---|
| `login_audit_logs` | REQ-001 | - | 単独 |
| `users` | REQ-001 | - | 単独 |

## API Endpoint → 要件マッピング

| API Endpoint | 関連要件 |
|---|---|
| `POST /api/v1/auth/login` | REQ-001 |

## 要件 (REQ-*) → Table / API 一覧

| ID | タイトル | ステータス | Tables | APIs | 直接関連 (1-hop) |
|---|---|---|---|---|---|
| REQ-001 | 会員メール・パスワードログイン | 承認済み | `login_audit_logs`, `users` | `POST /api/v1/auth/login` | - |
