# REQ-001 開発引き継ぎサマリー (Handoff)

- ステータス：承認済み

## 1. 開発目標
会員の Email + パスワード認証フローおよび JWT Access Token 発行機能を実装する。

## 2. 実装対象
- `POST /api/v1/auth/login` REST API エンドポイントおよび入力バリデーション。
- `users` の bcrypt 照合、失敗ロック制御、および `login_audit_logs` への監査ログ記録。
- `uml/wireframe.puml` に準拠したログイン画面とエラー表示。

## 3. 対象外
- 新規会員登録、パスワードリセット、およびサードパーティ OAuth ログインは対象外。

## 4. 参照仕様書
- `srs.md`
- `uml/sequence.puml`
- `uml/wireframe.puml`
- `openapi.yaml`
- `db-schema.md`

## 5. ロールと権限
- `status = 'active'` の会員のみ JWT を取得可能。`disabled` は HTTP `403` を返却。

## 6. API 契約
- `POST /api/v1/auth/login`: `openapi.yaml` 参照。成功時は `200`（`accessToken`、`expiresIn`）、失敗時は `401` / `403` / `429` を返却。

## 7. DB 変更
- `users` および `login_audit_logs` テーブルの新規作成または確認（`db-schema.md` 参照）。

## 8. UI / 画面仕様
- `uml/wireframe.puml` に従いログインフォームとバリデーション表示を実装する。

## 9. 受入条件
- 正常認証で `200`、パスワード誤りで `401`、無効アカウントで `403`、5 回連続失敗で `429` を返却すること。

## 10. 開発制約
- パスワードおよび JWT Secret をソースコードに直書きしたりログ出力したりしてはならない。

## 11. 推奨実装範囲
- バックエンドの `AuthService` と単体テストを先行実装し、その後フロントエンド画面と結合する。
