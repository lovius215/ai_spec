# システム分析仕様ワークスペース

本ワークスペースは `@loviusc/sa-spec` で管理されています。詳細な分析手順とルールは `sa-spec` CLI から動的に提供されます（`skills/` や `rules/` は配置されません）。

- `AGENTS.md`: AI エージェント用エントリポイントと必須制約。
- `project/system-spec.md`: システム概要、固定言語、仕様バージョン。
- `project/index.md`: 要件一覧（`sa-spec reindex` で再生成可能）。
- `project/REQ-xxx-<name>/`: 確定済み要件ディレクトリ。

## 主なコマンド

- `sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`: ワークスペース状態と手順を取得
- `sa-spec rules [name|all]`: 組み込みルールを参照
- `sa-spec templates [name] [--lang <code>]`: 組み込みテンプレートを読み込む
- `sa-spec check`: 構成、仕様バージョン、成果物整合性、番号重複を検証
- `sa-spec map [--focus <target>] [--puml] [--html]`: プロジェクト横断の関連・1-hop/2-hop リスクマップを表示
- `sa-spec pdf <REQ-001|file.md>`: 仕様書 PDF を出力
