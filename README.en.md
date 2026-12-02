# sa-spec - System Analysis AI Workspace

[![npm version](https://img.shields.io/npm/v/@loviusc/sa-spec.svg)](https://www.npmjs.com/package/@loviusc/sa-spec)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

> A lightweight, defensive system analysis documentation workspace that turns ideas into verifiable, auditable, and conflict-checked engineering specifications for AI-driven development.

<p align="center">
  <b>🌐 Languages:</b>
  <a href="./README.en.md"><b>English</b></a> |
  <a href="./README.zh-TW.md"><b>繁體中文</b></a> |
  <a href="./README.zh-CN.md"><b>简体中文</b></a> |
  <a href="./README.ja.md"><b>日本語</b></a> |
  <a href="./README.ko.md"><b>한국어</b></a>
</p>

---

## Overview

`sa-spec` is not just a document generator; it is a **pre-development system analysis workspace**.

Before code-generation AI tools (OpenSpec, Claude Code, OpenAI Codex, Gemini CLI, Cursor) start implementation, `sa-spec` clarifies scopes, boundaries, data schemas, API contracts, permission matrices, and acceptance criteria to ensure that subsequent coding proceeds within safe, well-defined boundaries.

> **Example Workspace**: See [`examples/basic-login/`](examples/basic-login/) for a complete approved requirement package (`REQ-001-user-login`) plus an overlapping draft (`passwordless-login`) and [`CONFLICT-DEMO.md`](examples/basic-login/CONFLICT-DEMO.md) demonstrating live `sa-spec impact --json` collision detection.

In daily work, humans only need **`sa-spec init`** and **`sa-spec upgrade`** in the terminal; all other operations are triggered via **6 AI Chat shorthands**:

| Command | Alias | Purpose | Description |
|---|---|---|---|
| `spec:init` | `sci` | Initialize | Sets up `AGENTS.md`, loads CLI built-in rules (`sa-spec instructions init`), and prompts for the target language. |
| `spec:propose` | `scp` | Propose / Revise | Creates a new draft branch (`sa-spec new --branch`) or opens a revision branch for an existing `REQ-xxx` (`sa-spec revise --id REQ-xxx`), running risk pre-checks automatically. |
| `spec:analyze` | `sca` | Analyze & Draft | Filters related `REQ-*` via `impact` & `riskMap`, checks conflicts, and drafts SRS, UML, OpenAPI, DB schema, and Handoff. |
| `spec:commit` | `scc` | Commit & Archive | Archives the user-verified version, assigns/preserves `REQ-xxx`, updates indexes, merges into `main`/`master`, and cleans up the feature branch. |
| `spec:pdf` | `spd` | Export PDF | Exports a single `.md` file or an entire requirement folder (`REQ-001`) into a print-ready PDF specification. |
| `spec:map` | `spm` | Risk Map & Fix | Auto-runs during `scp`/`sca`/`scc`; invoke `spm` in chat anytime to re-check 1-hop/2-hop blast radius and fix inconsistencies. |

Each finalized requirement produces a standardized, self-contained directory:

```text
project/
  REQ-001-login/
    srs.md           # Software Requirements Specification
    uml/
      sequence.puml  # Standalone PlantUML diagrams (single-diagram-per-file)
    openapi.yaml     # OpenAPI 3.0 specification draft
    db-schema.md     # Database schema and migration draft
    handoff.md       # AI developer handoff brief (OpenSpec / Claude Code entry point)
    history.md       # Version history and decision audit trail
```

---

## Design Philosophy

```text
sa-spec defines what to build and its constraints; AI code tools build it right.
```

1. **Defensive Impact Assessment**: `spec:analyze` enforces conflict detection. It explicitly checks whether a new requirement mutates existing roles, permissions, API signatures, or database tables, preventing regressions and security flaws.
2. **Deterministic State Machine**: `propose -> analyze -> commit`. The AI is strictly prohibited from inventing unconfirmed business assumptions or hallucinating table columns. If conflicts are detected, document generation halts until the user clarifies.
3. **AI Developer Handoff (`handoff.md`)**: Acts as a concise, unambiguous constraint summary for development tools like OpenSpec, Claude Code, or Codex, detailing what to implement, what NOT to touch, and exact acceptance criteria.

---

## Installation

### Prerequisites
- Node.js 18 or above
- npm
- Git

### Cross-Platform Standalone Scripts (`.sh` / `.bat`)

```bash
# macOS / Linux
./install.sh          # Install sa-spec
./update.sh           # Update sa-spec to latest version
./uninstall.sh        # Uninstall sa-spec

# Windows (double-click or run via CMD / PowerShell)
install.bat
update.bat
uninstall.bat
```

### Global Installation via npm

```bash
npm install -g @loviusc/sa-spec
```

Verify installation:

```bash
sa-spec help
sa-spec --version
```

---

## CLI Commands (Only `init` & `upgrade` Needed Daily)

In daily workflows, humans only run **`sa-spec init`** and **`sa-spec upgrade`** in the terminal. All other commands below are executed behind the scenes by AI (via `sci`, `scp`, `sca`, `scc`, `spd`, `spm`) or in CI:

| Command | Description |
|---|---|
| `sa-spec init [--full] [--hooks] [--lang <lang>]` | Scaffolds a clean workspace skeleton without exposing `skills/` or `rules/` folders (`--full` kept for compatibility; `--hooks` installs the Git `pre-commit` guardrail). Supports `zh-TW`, `en`, `zh-CN`, `ja`, `ko`. |
| `sa-spec upgrade [--dry-run] [--keep-legacy]` | Upgrades `AGENTS.md`, removes legacy managed `skills/` and `rules/` files (preserving custom files and language), and migrates legacy `uml.puml`. Alias: `sa-spec update`. |

<details>
<summary>Advanced: Internal AI-Driven & CI CLI Commands</summary>

| Command | Description |
|---|---|
| `sa-spec new [--id REQ-001] --name login [--slug login] [--branch] [--no-ui]` | Creates a requirement folder template (pass `--slug <ascii-slug>` for non-ASCII/CJK names; `--no-ui` skips `wireframe.puml`). Omitting `--id` starts a draft in a feature branch (`feat/<slug>`). |
| `sa-spec revise --id REQ-001 [--no-branch]` | Opens a fresh revision branch (`feat/REQ-001-<slug>`) from the current base to modify an already-archived requirement while preserving its `REQ-001` ID and resetting review status to Pending. |
| `sa-spec finalize --name <login\|REQ-001> [--slug login] [--auto-merge \| --pr \| --no-merge] [--keep-branch]` | Assigns the latest sequential ID (or preserves existing `REQ-xxx` on revision), updates `index.md`, merges into `main`/`master`, pushes, and deletes the feature branch by default (automatically falls back to keeping the branch if remote `main`/`master` is protected; pass `--pr` for PR-only mode). |
| `sa-spec instructions [stage] [--with-rules] [--json]` | Prints live workspace context, workflow steps, language directive, and built-in `SKILL.md` guidance for a stage (`init`, `propose`, `analyze`, `commit`, `pdf`, `map`). |
| `sa-spec rules [name\|all] [--list] [--json]` | Reads or lists built-in analysis rule documents bundled in the package. |
| `sa-spec templates [name] [--lang <code>] [--list] [--json]` | Reads or lists built-in document and PlantUML templates localized for the workspace language or `--lang`. |
| `sa-spec pdf <target> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml \| --no-uml-render]` | Converts a `.md` file or requirement (`REQ-001`) to PDF (or `--html` for browserless CI output; privacy-safe local `plantuml` by default). |
| `sa-spec impact [--json]` | Scans `project/` to build a lightweight cross-requirement API / DB impact matrix and highlight overlapping endpoints or tables (also embedded in `instructions analyze`). |
| `sa-spec map [--focus <REQ-001\|table\|api>] [--puml] [--html] [--output <path>] [--json]` | Builds a cross-requirement relationship & risk mind map with 1-hop / 2-hop blast radius, explainable risk scoring (`HIGH`/`MEDIUM`/`LOW`), PlantUML `@startmindmap` (`--puml`), and offline interactive SVG HTML (`--html`). Automatically checked on `new`, `revise`, and `instructions analyze`. |
| `sa-spec reindex` | Scans `project/REQ-*` directories and dynamically rebuilds `project/index.md` sorted by numerical ID with extracted SRS title and summary. |
| `sa-spec check [--strict] [--json] [--allow-multi-req]` | Validates required files, duplicate IDs, cross-file consistency, OpenAPI YAML structure, and deliverable integrity (`--json` emits machine-readable rule codes & fix hints; `--strict` also fails on version mismatch, legacy `skills/`/`rules/`, or unflagged multi-`REQ-*` edits unless `--allow-multi-req` is passed). |
| `sa-spec hooks [install\|remove\|status] [--force]` | Installs, removes, or checks the Git `pre-commit` hook that automatically runs `sa-spec check --strict` before commits (preserving custom hooks unless `--force` is given). |
| `sa-spec status` | Displays overview status of requirements and specs. |
| `sa-spec doctor` | Diagnostic tool to verify workspace integrity. |

</details>

> **CLI Guarantees vs. AI Guidelines**: The CLI deterministically enforces file structure, sequential ID uniqueness, index sync, OpenAPI/YAML/PlantUML syntax pre-checks, cross-file UI/status/API contract consistency, approved-spec placeholder blocking, and multi-REQ scope lock. Semantic requirement conflict analysis (filtering via `sa-spec impact` & `riskMap` first), pre-task/dual checklists, and **risk-gated subagent review** (`LOW`-risk self-reviewed in main chat; 1 read-only reviewer subagent dispatched only when `HIGH` risk or `>= 3` related `REQ-*`) are AI workflow guidelines.

---

## Multi-User Collaboration & Git-Flow

To solve sequential ID collisions and Git merge conflicts in team environments, `sa-spec` introduces **Feature Branch Isolation + Late-Binding ID**:

```mermaid
flowchart TD
    Init["1. init (sci)<br/>Lock language + init Git + install hooks"] --> Choice{"New or Revise Existing?"}

    Choice -- "New (scp)" --> New["sa-spec new --name &lt;slug&gt; --branch [--no-ui]<br/>Switch to feat/&lt;slug&gt; &amp; push to remote<br/>Create project/&lt;slug&gt;/ ({{REQ_ID}})<br/>Auto-run Risk &amp; Impact Pre-Check"]
    Choice -- "Revise REQ (scp / revise)" --> Revise["sa-spec revise --id REQ-xxx<br/>Branch feat/REQ-xxx-&lt;slug&gt; from main &amp; push<br/>Reset status to Pending<br/>Auto-run 1-hop/2-hop Blast Radius Check"]

    New --> Analyze
    Revise --> Analyze

    Analyze["2. analyze (sca)<br/>git fetch main baseline<br/>Filter related REQ-* via impactIndex + riskMap"] --> Conflict{"Conflicts found?"}

    Conflict -- "Yes" --> Stop["Halt drafting immediately<br/>List conflicts + up to 3 clarifying questions"]
    Stop -- "After user answers" --> Analyze

    Conflict -- "No" --> Draft["Draft pending spec package<br/>srs / uml/* / openapi / db-schema / handoff / history<br/>+ system-spec proposals + dual Checklists"]

    Draft --> RiskGate{"Risk-Gated Review<br/>(from sa-spec map)"}
    RiskGate -- "LOW risk / standalone" --> SelfReview["Self-review in main chat<br/>(No subagent, saves tokens)"]
    RiskGate -- "HIGH risk or >= 3 related" --> SubReview["1 Read-Only Reviewer Subagent<br/>Reads only related REQ-* &amp; draft"]

    SelfReview --> Check
    SubReview --> Check

    Check["3. sa-spec check --strict<br/>Verify deliverables, 1-diagram-per-file, OpenAPI/YAML<br/>Cross-file consistency &amp; no TBD when Approved<br/>(Run spm anytime to re-check map)"]

    Check --> Commit["4. commit (scc)<br/>User approves &amp; marks Approved<br/>Run sa-spec finalize --name &lt;slug|REQ-xxx&gt;"]

    Commit --> Finalize["Push branch &amp; fetch remote first<br/>Assign next REQ-xxx (or keep REQ-xxx on revision)<br/>Update index.md &amp; mindmap.puml"]

    Finalize --> Merge{"Default auto-merge<br/>(or --pr / protected main)"}
    Merge -- "Merge &amp; push OK" --> Clean["Merge into main/master &amp; push<br/>Auto-delete local &amp; remote feature branch"]
    Merge -- "Protected main / offline / --pr" --> Keep["Roll back local main safely<br/>Keep feature branch for PR"]

    Clean --> Next["5. Handoff / Export<br/>Coding Agent reads handoff.md first<br/>or run sa-spec pdf / sa-spec map --html"]
```

1. **Draft Phase (No ID Contention)**: Run `sa-spec new --name checkout --branch` or prompt `scp checkout` in AI chat. It creates `feat/checkout` (and automatically pushes it to Git remote if configured) and `project/checkout/` using `{{REQ_ID}}`. Parallel branches never collide. If an idea is abandoned, deleting the branch leaves zero ghost IDs.
2. **Baseline Protection**: `spec:analyze` fetches latest `master` before analyzing to prevent missing newly merged API or table changes.
3. **Late-Binding Finalize, Auto-Merge & Remote Push**: Running `scc` in AI chat (or `sa-spec finalize --name checkout`) first pushes the feature branch to remote (if a remote exists) and syncs remote refs, then inspects master's latest ID, assigns `REQ-xxx`, replaces placeholders, commits, **automatically merges into master** (`git checkout master && git merge feat/checkout`), updates `project/index.md`, and pushes `master` to remote.
4. **Conflict-Free Reindex**: `sa-spec reindex` builds `project/index.md` on the fly from disk.

---

## Internationalization (i18n)

`sa-spec` supports 5 primary languages:

| Code | Language | Text & Style Guideline | Technical Terminology Rule |
|---|---|---|---|
| `en` | **English** | 100% standard technical English | Standard technical English |
| `zh-TW` | **繁體中文** (Default) | Traditional Chinese (Taiwan terminology) | Retain native English terms (`REST API`, `Webhook`, `JWT`) |
| `zh-CN` | **简体中文** | Simplified Chinese (Mainland terminology) | Retain native English terms (`REST API`, `Webhook`, `JWT`) |
| `ja` | **日本語** | Japanese technical prose with Katakana loanwords | Retain native English terms (`REST API`, `Webhook`, `JWT`) |
| `ko` | **한국어** | Korean technical prose with standard honorifics | Retain native English terms (`REST API`, `Webhook`, `JWT`) |

### Core Rules:
1. **Init-Time Language Lock**: Set via `sa-spec init --lang en` or selected interactively upon `spec:init`.
2. **Single-Language Purity**: The entire project must strictly adhere to the declared language.
3. **Technical Terms in Native English**: In non-English modes, standard industry terms (`REST API`, `Webhook`, `JWT`, `OAuth 2.0`, `Payload`, `Idempotency Key`, `Redis`, `UUID`) must remain in native English without awkward literal translations.
4. **Upgrade Protection**: `sa-spec upgrade` automatically detects and respects existing project language without overwriting.

---

## AI Developer Handoff

Once a requirement is finalized via `scc`, pass `handoff.md` to your development agent:

```text
Please read project/REQ-001-login/handoff.md first as the primary implementation entry point.
Refer to srs.md, uml/, openapi.yaml, and db-schema.md in the same directory for detailed contracts.
Do not invent unconfirmed roles, APIs, or database columns.
```

---

## License

MIT © [lovius](https://github.com/lovius215)
