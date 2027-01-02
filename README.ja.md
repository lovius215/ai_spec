# sa-spec - システム分析 AI ワークスペース

[![npm version](https://img.shields.io/npm/v/@loviusc/sa-spec.svg)](https://www.npmjs.com/package/@loviusc/sa-spec)
[![Companion: @loviusc/sa-qa](https://img.shields.io/npm/v/@loviusc/sa-qa.svg?label=sa-qa)](https://www.npmjs.com/package/@loviusc/sa-qa)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

> 要件やアイデアを、確認可能・監査可能・コンフリクト検出可能なエンジニアリング仕様書へと整理する、AI主導開発向けシステム分析（SA）ドキュメント・ワークスペース。

<p align="center">
  <b>🌐 言語ナビゲーション (Languages):</b>
  <a href="./README.en.md"><b>English</b></a> |
  <a href="./README.zh-TW.md"><b>繁體中文</b></a> |
  <a href="./README.zh-CN.md"><b>简体中文</b></a> |
  <a href="./README.ja.md"><b>日本語</b></a> |
  <a href="./README.ko.md"><b>한국어</b></a>
</p>

---

## 概要

`sa-spec` は単なる AI ドキュメント生成ツールではなく、**AI コーディング前に行う「システム分析（System Analysis）ワークスペース」** です。

OpenSpec、Claude Code、OpenAI Codex、Gemini CLI などの AI 開発ツールがコード実装を始める前に、要件のスコープ、境界線、データモデル、API 規約、権限マトリクス、受入条件を事前に明確化し、安全で堅牢な開発境界を定義します。

> **サンプルプロジェクト**：`sa-spec check --strict` に合格する日本語の完全サンプルは [`examples/i18n/ja/`](examples/i18n/ja/) をご覧ください。また、[`examples/basic-login/`](examples/basic-login/)（`zh-TW` フル機能ショーケース）では承認済み要件（`REQ-001`）・競合ドラフト（`passwordless-login`）・`_deprecated/`・`refs.md`・`master-schema.md`・`.sa-spec/rules/`・[`CONFLICT-DEMO.md`](examples/basic-login/CONFLICT-DEMO.md) を収録しています。他言語サンプル：[`en`](examples/i18n/en/)、[`zh-CN`](examples/i18n/zh-CN/)、[`ko`](examples/i18n/ko/)。

日常的にターミナルで使うのは **`sa-spec init`** と **`sa-spec upgrade`** の 2 つだけです。それ以外は AI Chat で以下の **8 つの略称**から実行します：

| コマンド | エイリアス | 目的 | 説明 |
|---|---|---|---|
| `spec:init` | `sci` | 初期化 | `AGENTS.md` と CLI 組み込みルール（`sa-spec instructions init`）を読み込み、言語設定を確定します。 |
| `spec:propose` | `scp` | 提案・改訂 | 新規要件の起票または既存 `REQ-xxx` の改訂（ブランチ作成・push・リスク事前チェックを自動実行）。 |
| `spec:analyze` | `sca` | 分析と起草 | `impact` / `riskMap` で競合をチェックし、SRS、UML、OpenAPI、DB スキーマのドラフトを作成します。 |
| `spec:commit` | `scc` | 確認と保存 | 承認済み版を正式採番・保存し、主ブランチへ自動マージ・push・feature ブランチ削除を実行します。 |
| `spec:deprecate` | `scd` | 廃止・退避 | 採番済み `REQ-xxx` を `project/_deprecated/` へ退避（番号永久予約、`handoff.md` に AI 削除・人間 DB 介入ガイドを追記；ドラフトは直接削除）。 |
| `spec:restore` | `scr` | 復元・再有効化 | `project/_deprecated/` の要件を `project/` へ復元します（番号維持・承認待ちへ戻し）。 |
| `spec:pdf` | `spd` | PDF 出力 | 指定した `.md` ファイルまたは要件ディレクトリ（`REQ-001` など）を PDF 仕様書として出力します。 |
| `spec:map` | `spm` | 関連・リスク再検証 | 通常は `scp`/`sca`/`scc` で自動実行。チャットで `spm` を呼ぶと 1-hop/2-hop 影響を再検証し修正できます。 |

各要件フォルダーには以下の標準成果物が生成されます：

```text
project/
  index.md            # 現行要件一覧インデックス
  refs.md             # Table / API <-> 機能 双方向関連マップ（自動メンテナンス）
  master-schema.md    # 現行システム DB スキーマ最新カラムスナップショット（As-Is Snapshot）
  _deprecated/        # 廃止要件バックアップ（独立した index.md と日付・理由付き refs.md を含む）
  REQ-001-login/
    srs.md           # ソフトウェア要件仕様書 (SRS)
    uml/
      sequence.puml  # 独立した PlantUML 図（1ファイル1図の原則）
    openapi.yaml     # OpenAPI 3.0 ドラフト
    db-schema.md     # データベーススキーマ仕様書
    handoff.md       # AI 開発ツール向け引き継ぎ要約 (OpenSpec / Claude Code エントリポイント)
    history.md       # 変更履歴および意思決定ログ
```

> **プロジェクト固有ルールの拡張（任意）**：チーム独自の命名規約、セキュリティ基準、エラーコード規約を追加したい場合は、`.sa-spec/rules/*.md` にルールファイル（または組み込みルールと同名の拡張ファイル）を配置してください。`sa-spec rules` と `sa-spec instructions` が自動読み込みし、`sa-spec upgrade` でも削除されません。

---

## 設計思想

```text
@loviusc/sa-spec（システム分析・仕様作成） → AI コーディング実装（OpenSpec / Claude Code / Codex / Gemini） → @loviusc/sa-qa（QA テスト設計・受入検証）
```

`sa-spec` が仕様と境界を明確にし、AI 開発ツールが正しく実装し、最後に下流の姉妹パッケージ [`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) が確定済み仕様に基づいてトレーサブルなテストケースと受入レポートを生成します。

1. **防御的な影響評価**: `spec:analyze` は競合チェックを強制します。新しい要件が既存の権限、API シグネチャ、DB テーブルを意図せず上書き・破壊しないかを厳密に検証します。
2. **決定論的ステートマシン**: `propose -> analyze -> commit` の流れを遵守します。AI が未確認の業務ルールやテーブルカラムを勝手に捏造することを防ぎます。競合が発見された場合は生成を停止し、人間の指示を仰ぎます。
3. **AI 開発引き継ぎサマリー (`handoff.md`)**: 実装すべき内容、触れてはならない境界、API 契約、受入条件を凝縮し、後続の AI 開発ツールに安全なガイドラインを提供します。

---

## インストールと利用準備

### 前提環境
- Node.js 18 以上
- npm
- Git

### クロスプラットフォーム独立スクリプト (`.sh` / `.bat`)

```bash
# macOS / Linux
./install.sh          # インストール
./update.sh           # 最新版へアップデート
./uninstall.sh        # アンインストール

# Windows（ダブルクリック、または CMD / PowerShell で実行）
install.bat
update.bat
uninstall.bat
```

### グローバルインストール

```bash
npm install -g @loviusc/sa-spec
```

インストールの確認：

```bash
sa-spec help
sa-spec --version
```

---

## CLI コマンド（日常は `init` と `upgrade` のみ）

日常的にターミナルで実行するのは **`sa-spec init`** と **`sa-spec upgrade`** の 2 つだけです。下記その他のコマンドは AI Chat（`sci` / `scp` / `sca` / `scc` / `spd` / `spm`）や CI から内部実行されます：

| コマンド | 説明 |
|---|---|
| `sa-spec init [--full] [--hooks] [--lang <lang>]` | `skills/` や `rules/` をプロジェクトに出力せずクリーンな骨格を初期化します（`--full` は互換用・`--hooks` で Git `pre-commit` ガードレールも導入・5 言語対応）。 |
| `sa-spec upgrade [--dry-run] [--keep-legacy]` | `AGENTS.md` を更新し、旧版パッケージ管理下の `skills/`・`rules/` を削除（独自ファイルと言語は保持）し、旧 `uml.puml` を移行します。別名：`sa-spec update`。 |

<details>
<summary>詳細：AI 内部呼び出し・CI 向け CLI コマンド</summary>

| コマンド | 説明 |
|---|---|
| `sa-spec new [--id REQ-001] --name login [--slug login] [--branch] [--no-ui]` | 要件テンプレートを作成します（非 ASCII 名には `--slug <ascii-slug>`、`--no-ui` でバックエンド専用を作成）。`--id` 省略時は `feat/<slug>` ドラフトで開始します。 |
| `sa-spec revise --id REQ-001 [--no-branch]` | 確定済み要件の改訂ブランチ `feat/REQ-001-<slug>` を最新主ブランチから作成（remote へ自動 push、承認状態を保留へ戻し元の `REQ-001` 番号を維持）。 |
| `sa-spec finalize --name <login\|REQ-001> [--slug login] [--auto-merge \| --pr \| --no-merge] [--keep-branch]` | 要件を正式採番（改訂時は元の `REQ-xxx` を維持）し、既定で主ブランチへ自動マージ・push・feature ブランチ削除を実行します（主ブランチ保護時は自動退避してブランチを保持；PR 運用時は `--pr` を指定）。 |
| `sa-spec deprecate --id REQ-001 [--reason "..."] [--superseded-by REQ-002] [--force] [--auto-merge \| --pr \| --no-merge]` | 確定済み要件を `project/_deprecated/` へ非推奨退避します（`REQ-001` 番号は永久予約・未採番ドラフトは拒否）、`handoff.md` に AI コード削除・移行ガイドを自動注入し、1-hop 依存がある場合は `--force` なしではブロックします。 |
| `sa-spec restore --id REQ-001 [--auto-merge \| --pr \| --no-merge]` | `project/_deprecated/` の非推奨要件を `project/` へ復元します（元の ID を維持し、非推奨ガイドを除去して承認状態を保留に戻します）。 |
| `sa-spec instructions [stage] [--with-rules] [--json]` | 現在のワークスペース状態、言語指示ディレクティブ、各段階の組み込み規範を出力します（`init` / `propose` / `analyze` / `commit` / `deprecate` / `restore` / `pdf` / `map`）。 |
| `sa-spec rules [name\|all] [--list] [--json]` | パッケージに組み込まれた補助ルールの一覧表示または内容参照を行います。 |
| `sa-spec templates [name] [--lang <code>] [--list] [--json]` | プロジェクト言語または `--lang` に合わせてローカライズされたテンプレートを表示します。 |
| `sa-spec pdf <target> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml \| --no-uml-render]` | 指定した `.md` または要件（`REQ-001`）を PDF 出力します（`--html` でブラウザ不要のスタンドアロン HTML 出力も可・デフォルトはローカル `plantuml` のみ）。 |
| `sa-spec impact [--json]` | `project/` をスキャンし、要件間の API / DB 影響マトリクスと重複候補を軽量出力します（`instructions analyze` にも自動統合）。 |
| `sa-spec map [--focus <REQ-001\|table\|api>] [--puml] [--html] [--output <path>] [--json]` | 要件間の**関連・リスクマインドマップ**を生成（1-hop 直接影響・2-hop 連鎖影響範囲・高/中/低リスク評価、PlantUML `@startmindmap` とオフライン対話型 HTML 対応；`new`/`revise`/`instructions analyze` で自動検証）。 |
| `sa-spec ui [--port 4310] [--no-open] [--export [dir]] [--online-uml]` | ローカル **Web 仕様スタジオ**を起動します（ルート直下の `ui.sh` / `ui.bat` で Node.js 18+ を自動確認して起動可能）。複数ワークスペース切替、SRS／UML／OpenAPI／DB Schema／Risk Map 閲覧、`REQ-xxx`・`refs.md` リンク、`master-schema` テーブルジャンプ、`TOP` ボタンに対応し、`--export [dir]` で GitHub / GitLab / Bitbucket Pages 向け静的サイトも出力できます。 |
| `sa-spec pages [--provider github\|gitlab\|bitbucket\|none]` | **Pages 自動デプロイ**設定（`project/system-spec.md`）の確認・変更と CI ワークフロー生成を行います。初回 `scc`（`spec:commit`）前に一度だけ確認して記憶し、次回以降は再質問しません（`finalize --pages` でも指定可能）。 |
| `sa-spec reindex` | `project/REQ-*` をスキャンし、SRS のタイトル・概要を抽出して `project/index.md` を再構築します。 |
| `sa-spec check [--strict] [--json] [--allow-multi-req]` | 必須ファイル・番号重複・ドキュメント間整合性・OpenAPI YAML 構造・成果物完全性を検証します（`--json` で機械可読な修正ヒントを出力、`--strict` ではバージョン不一致・旧 `skills/`/`rules/`・複数 `REQ-*` 同時変更も失敗扱い、`--allow-multi-req` で許可）。 |
| `sa-spec hooks [install\|remove\|status] [--force]` | コミット前に `sa-spec check --strict` を自動実行する Git `pre-commit` hook を導入・削除・確認します（既存のカスタム hook は保護）。 |
| `sa-spec status` | 要件とシステム仕様の概要ステータスを表示します。 |
| `sa-spec doctor` | ワークスペースの依存関係と整合性を診断します。 |

</details>

> **CLI の確定的保証 vs. AI ガイドライン**：CLI はファイル構成・番号一意性・索引同期・OpenAPI/YAML/PlantUML 構文検査・ドキュメント間整合性・承認済みプレースホルダー遮断・スコープロックを決定的に検証します。業務上の意味的競合分析（`sa-spec impact` / `riskMap` で事前絞り込み）、二重チェックリスト、および**リスク閾値 Subagent レビュー**（`LOW` / `MEDIUM` かつ関連要件 3 件未満はメイン会話で自審、HIGH または関連要件 3 件以上のみ読み取り専用 Subagent を 1 体派遣）は AI 規範として運用されます。

---

## ローカル Web 仕様スタジオ（`sa-spec ui`）と Pages デプロイ

エディタで複数の Markdown や `.puml` を切り替える代わりに、組み込みのローカル Web UI で仕様全体を閲覧できます：

- **起動方法**：プロジェクト直下で `sa-spec ui`（既定 `http://127.0.0.1:4310`、`--port` / `--no-open` 対応）を実行するか、ルート直下の `./ui.sh`（macOS/Linux）・`ui.bat`（Windows、Node.js 18+ 自動確認）を起動します。`init` / `upgrade` 実行時に自動でワークスペース登録されます。
- **主な機能とクイックジャンプ**：
  - 複数のローカル `sa-spec` プロジェクトの切替や、OS フォルダ選択ダイアログからの追加に対応。
  - 本文中の `REQ-xxx` をクリックすると該当 **SRS** へ直接ジャンプし、`refs.md` のリンクや `master-schema` のテーブル選択による即座のスクロール・ハイライト、ページ下部／右下の `↑ TOP` ボタンを備えています。
  - `SRS`、`UML`（SVG）、`OpenAPI`、`DB Schema`、`Handoff`、`History`、対話型 `Risk Map` の閲覧に加え、上部バーから `Check --strict`、`Reindex`、PDF 出力も実行できます。
- **静的 Pages 自動デプロイ（GitHub / GitLab / Bitbucket）**：
  - 初回 `scc`（`spec:commit`）前に AI が一度だけ Pages 自動デプロイ要否を確認して `project/system-spec.md` に記録し、以降は再質問しません。主ブランチへのマージ時に CI が `sa-spec ui --export` を自動実行します（手動では `sa-spec ui --export [dir]` / `sa-spec pages --provider <...>` も利用可能）。

---

## チーム開発と Git-Flow（遅延採番アーキテクチャ）

複数人での並行開発時に発生する「要件番号の競合」や「Git マージコンフリクト」を防ぐため、**Feature Branch 隔離 + 遅延バインディング（Late-Binding ID）** を採用しています：

![sa-spec エンドツーエンド・ワークフロー（日本語）](https://raw.githubusercontent.com/lovius215/ai_spec/master/docs/workflow.ja.svg)

1. **ドラフト時は番号を奪い合わない**: `scp` または `sa-spec new --branch` でブランチを切り（Git remote が設定されていれば自動的に remote へ push）、`project/cart/` と `{{REQ_ID}}` を使って作業します。途中で要件を破棄する場合も、ブランチを削除するだけで済み、欠番（ゴーストID）を残しません。
2. **基線同期で競合見落としを防止**: `spec:analyze` の実行前に master の最新状態を取得し、他メンバーがマージした最新の API やテーブル変更を反映して競合チェックを行います。
3. **先行 push・自動採番・主ブランチ自動マージ**: `scc` または `sa-spec finalize` を実行すると、remote が存在する場合は**まずブランチを remote に push して同期**した後、**master から次の番号を自動取得して採番・置換・コミット**し、**master ブランチへ自動切り替え＆自動マージ・`project/index.md` 再生成・remote への自動 push** までを一気通貫で行います。
4. **インデックスのコンフリクト解消**: `sa-spec reindex` でディレクトリから常に決定論的に `project/index.md` を再構築します。

---

## 国際化（i18n）対応

`sa-spec` は 5 つの主要言語を正式にサポートしています：

| コード | 言語名 | 文体・表記ガイドライン | 技術用語の取り扱い原則 |
|---|---|---|---|
| `ja` | **日本語** | 日本語技術文体（です/ます、またはである調） | 業界標準の英語用語を維持（`REST API`, `Webhook`, `JWT`） |
| `en` | **English** | 100% 標準的な技術英文 | 原文の標準英語 |
| `zh-TW` | **繁體中文** (既定) | 台湾の標準的な技術用語 | 業界標準の英語用語を維持（`REST API`, `Webhook`, `JWT`） |
| `zh-CN` | **简体中文** | 中国本土の標準的な技術用語 | 業界標準の英語用語を維持（`REST API`, `Webhook`, `JWT`） |
| `ko` | **한국어** | 韓国語の専門技術文体と敬語 | 業界標準の英語用語を維持（`REST API`, `Webhook`, `JWT`） |

### 重要ルール：
1. **初期化時の言語確定**: `sa-spec init --lang ja` または `spec:init` 時に対話形式で言語を決定し、`project/system-spec.md` に記録します。
2. **単一言語の一貫性**: プロジェクト内の全仕様書は選択した言語に統一されます。
3. **技術専門用語の英語表記維持**: 非英語モードであっても、標準的な技術用語（`REST API`、`Webhook`、`JWT`、`OAuth 2.0`、`Payload`、`Idempotency Key`、`Redis` など）は無理な直訳を避け、**原語の英語表記を強制維持**します。
4. **アップグレード時の言語保護**: `sa-spec upgrade` は既存プロジェクトの言語を自動検知し、言語設定を勝手に変更しません。

---

## オプションの MCP 連携（Jira / Trello 等）

`sa-spec` は外部プロジェクト管理ツールへの依存を必須とせず、**設定不要で 100% ローカル動作**します。チームで **Jira、Trello、Linear、GitHub Issues** などを使用し、AI クライアントで対応する **MCP Server**（例：Atlassian 公式 Jira / Trello MCP や各 AI ツールのプラグインマーケット）を有効にしている場合は、チャット上でシームレスに連携できます：

* **起票からの提案（`scp`）**: チケット番号や URL（例：`scp PROJ-123` や Jira / Trello の URL）を貼るだけで、AI が MCP 経由で内容を読み取り起草し、`srs.md` に参照元を記録します（`外部チケット`、`External Ref`、`Jira`、`Trello` 等のプレフィックスに対応。例：`- 外部チケット：[PROJ-123](https://...)`）。
* **確定・非推奨化時の書き戻し（`scc` / `scd`）**: アーカイブや非推奨化の後、`srs.md` に外部チケットが記録されていれば、AI が MCP 経由で `handoff.md` の要約・ステータス・非推奨理由を元チケットへ書き戻せます。
* **インデックスでの完全な URL 保持**: `sa-spec reindex` および `finalize` は `srs.md` から外部チケットの完全な URL を自動抽出し、`project/index.md` の概要欄に（80 文字の切り詰め対象外として）保持するため、後からいつでも直接リンクで追跡できます：
  ```markdown
  | REQ-001 | OAuth ログイン | [PROJ-123](https://your-org.atlassian.net/browse/PROJ-123) サードパーティ認証フロー | 承認済み | ... |
  ```

---

## 下流連携ツール：[`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa)（QA テスト設計・受入ワークベンチ）

[`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) は `@loviusc/sa-spec` のゼロ依存な下流姉妹パッケージであり、**実装完了後の QA テスト設計および手動受入テスト**を担います。`sa-spec` と連携することで「要件分析 → 開発実装 → テスト受入」の完全なサイクルを構築します：

- **上流・下流の関係**：
  - **上流 `@loviusc/sa-spec`**：競合チェックと採番を経て確定した仕様書（`project/index.md`、`system-spec.md`、`REQ-*`、`refs.md`、`_deprecated/`）を生成し、`handoff.md` を通じて AI 開発ツールへ実装を引き継ぎます。
  - **下流 `@loviusc/sa-qa`**：`sa-spec` プロジェクトディレクトリを唯一の信頼できる情報源（Single Source of Truth）として直接読み込み、`REQ-xxx` に紐づくトレーサブルなテストケースを自動生成して仕様とテスト範囲を完全に同期します。
- **主な連携機能**：
  - **5 つのテスト分類 + `REG` 回帰テスト**：`sa-spec` の仕様から `UI` / `BIZ` / `FLOW` / `EDGE` / `PERM` テストケースを生成し、`sa-spec` の共有 API / DB 関連マップに基づき `REG` 回帰テストを自動付与します（バックエンド専用 `--no-ui` 要件では `UI` を自動的に `N/A` として扱います）。
  - **上流仕様の変更・廃止検知 (`sa-qa diff`)**：`sa-spec` の仕様変更および `project/_deprecated/` と照合し、陳腐化したテスト（`STALE`）、未網羅要件（`UNCOVERED`）、廃止済み要件（`DEPRECATED`）を自動検知します。
  - **ケース管理とテスト実行回の分離・多形式出力**：静的なテストケース（`qa/test-cases/`）と SIT / UAT の各テスト実行回（`qa/test-runs/`）を分離管理し、オフライン対話型 HTML テストボード、CSV（Excel / Jira 互換）、A4 PDF 受入レポート、Markdown 出力に対応します。
  - **統一された 5 言語対応とミニマル構成**：`sa-spec` と同様に `ja`、`en`、`zh-TW`、`zh-CN`、`ko` に対応し、ワークスペース内に `skills/` や `rules/` を複製しない軽量構成を採用しています。

```bash
# インストールして既存の sa-spec ワークスペースと連携
npm install -g @loviusc/sa-qa
mkdir my-qa && cd my-qa
sa-qa init --spec-dir ../my-spec
```

---

## ライセンス

MIT © [lovius](https://github.com/lovius215)
