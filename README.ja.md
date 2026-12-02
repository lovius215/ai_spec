# sa-spec - システム分析 AI ワークスペース

[![npm version](https://img.shields.io/npm/v/@loviusc/sa-spec.svg)](https://www.npmjs.com/package/@loviusc/sa-spec)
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

> **サンプルプロジェクト**：[`examples/basic-login/`](examples/basic-login/) に承認済み要件（`REQ-001-user-login`）・競合ドラフト（`passwordless-login`）・[`CONFLICT-DEMO.md`](examples/basic-login/CONFLICT-DEMO.md) を収録しています（`sa-spec check --strict` / `sa-spec impact --json` をそのまま試せます）。

日常的にターミナルで使うのは **`sa-spec init`** と **`sa-spec upgrade`** の 2 つだけです。それ以外は AI Chat で以下の **6 つの略称**から実行します：

| コマンド | エイリアス | 目的 | 説明 |
|---|---|---|---|
| `spec:init` | `sci` | 初期化 | `AGENTS.md` と CLI 組み込みルール（`sa-spec instructions init`）を読み込み、言語設定を確定します。 |
| `spec:propose` | `scp` | 提案・改訂 | 新規要件の起票または既存 `REQ-xxx` の改訂（ブランチ作成・push・リスク事前チェックを自動実行）。 |
| `spec:analyze` | `sca` | 分析と起草 | `impact` / `riskMap` で競合をチェックし、SRS、UML、OpenAPI、DB スキーマのドラフトを作成します。 |
| `spec:commit` | `scc` | 確認と保存 | 承認済み版を正式採番・保存し、主ブランチへ自動マージ・push・feature ブランチ削除を実行します。 |
| `spec:pdf` | `spd` | PDF 出力 | 指定した `.md` ファイルまたは要件ディレクトリ（`REQ-001` など）を PDF 仕様書として出力します。 |
| `spec:map` | `spm` | 関連・リスク再検証 | 通常は `scp`/`sca`/`scc` で自動実行。チャットで `spm` を呼ぶと 1-hop/2-hop 影響を再検証し修正できます。 |

各要件フォルダーには以下の標準成果物が生成されます：

```text
project/
  REQ-001-login/
    srs.md           # ソフトウェア要件仕様書 (SRS)
    uml/
      sequence.puml  # 独立した PlantUML 図（1ファイル1図の原則）
    openapi.yaml     # OpenAPI 3.0 ドラフト
    db-schema.md     # データベーススキーマ仕様書
    handoff.md       # AI 開発ツール向け引き継ぎ要約 (OpenSpec / Claude Code エントリポイント)
    history.md       # 変更履歴および意思決定ログ
```

---

## 設計思想

```text
sa-spec が仕様と境界を明確にし、AI 開発ツールが正しく実装する。
```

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
| `sa-spec instructions [stage] [--with-rules] [--json]` | 現在のワークスペース状態、言語指示ディレクティブ、各段階の組み込み規範を出力します（`init` / `propose` / `analyze` / `commit` / `pdf` / `map`）。 |
| `sa-spec rules [name\|all] [--list] [--json]` | パッケージに組み込まれた補助ルールの一覧表示または内容参照を行います。 |
| `sa-spec templates [name] [--lang <code>] [--list] [--json]` | プロジェクト言語または `--lang` に合わせてローカライズされたテンプレートを表示します。 |
| `sa-spec pdf <target> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml \| --no-uml-render]` | 指定した `.md` または要件（`REQ-001`）を PDF 出力します（`--html` でブラウザ不要のスタンドアロン HTML 出力も可・デフォルトはローカル `plantuml` のみ）。 |
| `sa-spec impact [--json]` | `project/` をスキャンし、要件間の API / DB 影響マトリクスと重複候補を軽量出力します（`instructions analyze` にも自動統合）。 |
| `sa-spec map [--focus <REQ-001\|table\|api>] [--puml] [--html] [--output <path>] [--json]` | 要件間の**関連・リスクマインドマップ**を生成（1-hop 直接影響・2-hop 連鎖影響範囲・高/中/低リスク評価、PlantUML `@startmindmap` とオフライン対話型 HTML 対応；`new`/`revise`/`instructions analyze` で自動検証）。 |
| `sa-spec reindex` | `project/REQ-*` をスキャンし、SRS のタイトル・概要を抽出して `project/index.md` を再構築します。 |
| `sa-spec check [--strict] [--json] [--allow-multi-req]` | 必須ファイル・番号重複・ドキュメント間整合性・OpenAPI YAML 構造・成果物完全性を検証します（`--json` で機械可読な修正ヒントを出力、`--strict` ではバージョン不一致・旧 `skills/`/`rules/`・複数 `REQ-*` 同時変更も失敗扱い、`--allow-multi-req` で許可）。 |
| `sa-spec hooks [install\|remove\|status] [--force]` | コミット前に `sa-spec check --strict` を自動実行する Git `pre-commit` hook を導入・削除・確認します（既存のカスタム hook は保護）。 |
| `sa-spec status` | 要件とシステム仕様の概要ステータスを表示します。 |
| `sa-spec doctor` | ワークスペースの依存関係と整合性を診断します。 |

</details>

> **CLI の確定的保証 vs. AI ガイドライン**：CLI はファイル構成・番号一意性・索引同期・OpenAPI/YAML/PlantUML 構文検査・ドキュメント間整合性・承認済みプレースホルダー遮断・スコープロックを決定的に検証します。業務上の意味的競合分析（`sa-spec impact` / `riskMap` で事前絞り込み）、二重チェックリスト、および**リスク閾値 Subagent レビュー**（LOW はメイン会話で自審、HIGH または関連要件 3 件以上のみ読み取り専用 Subagent を 1 体派遣）は AI 規範として運用されます。

---

## チーム開発と Git-Flow（遅延採番アーキテクチャ）

複数人での並行開発時に発生する「要件番号の競合」や「Git マージコンフリクト」を防ぐため、**Feature Branch 隔離 + 遅延バインディング（Late-Binding ID）** を採用しています：

```mermaid
flowchart TD
    Init["1. init (sci)<br/>言語ロック + Git 初期化 + hooks 導入"] --> Choice{"新規要件 or 既存要件の改訂?"}

    Choice -- "新規要件 (scp)" --> New["sa-spec new --name &lt;slug&gt; --branch [--no-ui]<br/>feat/&lt;slug&gt; へ切替 &amp; remote へ自動 push<br/>project/&lt;slug&gt;/ ({{REQ_ID}}) を作成<br/>[関連・リスク事前チェック] を自動実行"]
    Choice -- "既存 REQ 改訂 (scp / revise)" --> Revise["sa-spec revise --id REQ-xxx<br/>最新主ブランチから feat/REQ-xxx-&lt;slug&gt; 作成・push<br/>ステータスを 確認待ち へ戻す<br/>[1-hop/2-hop 影響範囲チェック] を自動実行"]

    New --> Analyze
    Revise --> Analyze

    Analyze["2. analyze (sca)<br/>git fetch で主ブランチ同期<br/>impactIndex + riskMap で関連 REQ-* を抽出"] --> Conflict{"競合あり?"}

    Conflict -- "あり" --> Stop["成果物生成を即停止<br/>競合理由 + 最大 3 つの確認質問を提示"]
    Stop -- "ユーザー回答後" --> Analyze

    Conflict -- "なし" --> Draft["承認待ちドラフトを生成<br/>srs / uml/* / openapi / db-schema / handoff / history<br/>+ system-spec 提案 + 二重チェックリスト"]

    Draft --> RiskGate{"リスク閾値レビュー<br/>(sa-spec map 判定)"}
    RiskGate -- "LOW リスク / 独立" --> SelfReview["メイン会話で自己レビュー<br/>(Subagent を使わず Token 節約)"]
    RiskGate -- "HIGH リスク または 関連 ≥ 3" --> SubReview["読み取り専用 Subagent を 1 つ起動<br/>関連 REQ-* とドラフトのみ批判的検証"]

    SelfReview --> Check
    SubReview --> Check

    Check["3. sa-spec check --strict<br/>必須ファイル・1ファイル1図・OpenAPI/YAML<br/>ドキュメント整合性・承認済みの未定遮断を検証<br/>(いつでも spm で影響再点検可)"]

    Check --> Commit["4. commit (scc)<br/>ユーザー承認後に 承認済み へ更新<br/>sa-spec finalize --name &lt;slug|REQ-xxx&gt; 実行"]

    Commit --> Finalize["先に push &amp; remote fetch<br/>新規は最新 REQ-xxx 採番 / 改訂は元の REQ-xxx 維持<br/>index.md &amp; mindmap.puml を更新"]

    Finalize --> Merge{"既定 auto-merge<br/>(または --pr / 主ブランチ保護)"}
    Merge -- "マージ &amp; push 成功" --> Clean["main/master へマージ &amp; push<br/>ローカル・リモート feature ブランチを自動削除"]
    Merge -- "主ブランチ保護 / オフライン / --pr" --> Keep["ローカル主ブランチを安全に復元<br/>PR 用に feature ブランチを保持"]

    Clean --> Next["5. 開発引き継ぎ / 出力<br/>Coding Agent は handoff.md を先に参照<br/>または sa-spec pdf / sa-spec map --html"]
```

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

## ライセンス

MIT © [lovius](https://github.com/lovius215)
