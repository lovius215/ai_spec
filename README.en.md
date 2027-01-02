# sa-spec - System Analysis AI Workspace

[![npm version](https://img.shields.io/npm/v/@loviusc/sa-spec.svg)](https://www.npmjs.com/package/@loviusc/sa-spec)
[![Companion: @loviusc/sa-qa](https://img.shields.io/npm/v/@loviusc/sa-qa.svg?label=sa-qa)](https://www.npmjs.com/package/@loviusc/sa-qa)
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

> **Example Workspaces**: See [`examples/i18n/en/`](examples/i18n/en/) for a full English requirement workspace passing `sa-spec check --strict`, and [`examples/basic-login/`](examples/basic-login/) (`zh-TW` flagship showcase) for an approved requirement (`REQ-001-user-login`), an overlapping draft (`passwordless-login`), [`CONFLICT-DEMO.md`](examples/basic-login/CONFLICT-DEMO.md), `_deprecated/`, `refs.md`, `master-schema.md`, and `.sa-spec/rules/`. Additional locale examples: [`zh-CN`](examples/i18n/zh-CN/), [`ja`](examples/i18n/ja/), [`ko`](examples/i18n/ko/).

In daily work, humans only need **`sa-spec init`** and **`sa-spec upgrade`** in the terminal; all other operations are triggered via **8 AI Chat shorthands**:

| Command | Alias | Purpose | Description |
|---|---|---|---|
| `spec:init` | `sci` | Initialize | Sets up `AGENTS.md`, loads CLI built-in rules (`sa-spec instructions init`), and prompts for the target language. |
| `spec:propose` | `scp` | Propose / Revise | Creates a new draft branch (`sa-spec new --branch`) or opens a revision branch for an existing `REQ-xxx` (`sa-spec revise --id REQ-xxx`), running risk pre-checks automatically. |
| `spec:analyze` | `sca` | Analyze & Draft | Filters related `REQ-*` via `impact` & `riskMap`, checks conflicts, and drafts SRS, UML, OpenAPI, DB schema, and Handoff. |
| `spec:commit` | `scc` | Commit & Archive | Archives the user-verified version, assigns/preserves `REQ-xxx`, updates indexes, merges into `main`/`master`, and cleans up the feature branch. |
| `spec:deprecate` | `scd` | Deprecate & Backup | Deprecates finalized `REQ-xxx` to `project/_deprecated/` (reserves ID, injects AI code-removal & human-only DB drop/delete instructions into `handoff.md`; unfinalized drafts are deleted directly). |
| `spec:restore` | `scr` | Restore | Restores a deprecated `REQ-xxx` from `project/_deprecated/` back to `project/` (preserves ID, strips deprecation block, resets status to Pending). |
| `spec:pdf` | `spd` | Export PDF | Exports a single `.md` file or an entire requirement folder (`REQ-001`) into a print-ready PDF specification. |
| `spec:map` | `spm` | Risk Map & Fix | Auto-runs during `scp`/`sca`/`scc`; invoke `spm` in chat anytime to re-check 1-hop/2-hop blast radius and fix inconsistencies. |

Each finalized requirement produces a standardized, self-contained directory:

```text
project/
  index.md           # Active requirements index
  refs.md            # Table / API <-> requirement bidirectional reference map (auto-maintained)
  master-schema.md   # As-Is DB schema column snapshot across active requirements
  _deprecated/       # Retired requirements backup (with standalone index.md and dated/reasoned refs.md)
  REQ-001-login/
    srs.md           # Software Requirements Specification
    uml/
      sequence.puml  # Standalone PlantUML diagrams (single-diagram-per-file)
    openapi.yaml     # OpenAPI 3.0 specification draft
    db-schema.md     # Database schema and migration draft
    handoff.md       # AI developer handoff brief (OpenSpec / Claude Code entry point)
    history.md       # Version history and decision audit trail
```

> **Project-Level Custom Rules (Optional)**: Add team-specific naming, security, or audit rules under `.sa-spec/rules/*.md` (or files matching built-in rule names to extend them). `sa-spec rules` and `sa-spec instructions` load them automatically, and `sa-spec upgrade` never removes them.

---

## Design Philosophy

```text
@loviusc/sa-spec (System Analysis & Specs) -> AI Code Implementation (OpenSpec / Claude Code / Codex / Gemini) -> @loviusc/sa-qa (QA Test Design & UAT)
```

`sa-spec` defines what to build and its constraints; AI code tools build it right; and the downstream companion package [`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) turns finalized specs into traceable test cases and acceptance reports.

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
| `sa-spec deprecate --id REQ-001 [--reason "..."] [--superseded-by REQ-002] [--force] [--auto-merge \| --pr \| --no-merge]` | Deprecates and archives a finalized requirement into `project/_deprecated/` (permanently reserving `REQ-001`; unfinished drafts are rejected), injects an AI code removal & migration handoff guide into `handoff.md`, and blocks on 1-hop active dependents unless `--force` is passed. |
| `sa-spec restore --id REQ-001 [--auto-merge \| --pr \| --no-merge]` | Restores a deprecated requirement from `project/_deprecated/` back to `project/` (preserving its ID, stripping the deprecation handoff block, and resetting status to Pending). |
| `sa-spec instructions [stage] [--with-rules] [--json]` | Prints live workspace context, workflow steps, language directive, and built-in `SKILL.md` guidance for a stage (`init`, `propose`, `analyze`, `commit`, `deprecate`, `restore`, `pdf`, `map`). |
| `sa-spec rules [name\|all] [--list] [--json]` | Reads or lists built-in analysis rule documents bundled in the package. |
| `sa-spec templates [name] [--lang <code>] [--list] [--json]` | Reads or lists built-in document and PlantUML templates localized for the workspace language or `--lang`. |
| `sa-spec pdf <target> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml \| --no-uml-render]` | Converts a `.md` file or requirement (`REQ-001`) to PDF (or `--html` for browserless CI output; privacy-safe local `plantuml` by default). |
| `sa-spec impact [--json]` | Scans `project/` to build a lightweight cross-requirement API / DB impact matrix and highlight overlapping endpoints or tables (also embedded in `instructions analyze`). |
| `sa-spec map [--focus <REQ-001\|table\|api>] [--puml] [--html] [--output <path>] [--json]` | Builds a cross-requirement relationship & risk mind map with 1-hop / 2-hop blast radius, explainable risk scoring (`HIGH`/`MEDIUM`/`LOW`), PlantUML `@startmindmap` (`--puml`), and offline interactive SVG HTML (`--html`). Automatically checked on `new`, `revise`, and `instructions analyze`. |
| `sa-spec ui [--port 4310] [--no-open] [--export [dir]] [--online-uml]` | Starts the local **Web Spec Studio** (or launch via root `ui.sh` / `ui.bat` with Node.js 18+ check) to browse multi-workspace SRS, UML, OpenAPI, DB Schema, and Risk Map with `REQ-xxx` / `refs.md` hyperlinks, `master-schema` table quick-jump, and `TOP` button; pass `--export [dir]` to emit a static read-only site for GitHub / GitLab / Bitbucket Pages. |
| `sa-spec pages [--provider github\|gitlab\|bitbucket\|none]` | Inspects or configures **Pages auto-deploy** in `project/system-spec.md` and generates CI workflows when missing; before the first `scc` (`spec:commit`), AI asks once and remembers your choice (or pass `--pages` to `finalize`). |
| `sa-spec reindex` | Scans `project/REQ-*` directories and dynamically rebuilds `project/index.md` sorted by numerical ID with extracted SRS title and summary. |
| `sa-spec check [--strict] [--json] [--allow-multi-req]` | Validates required files, duplicate IDs, cross-file consistency, OpenAPI YAML structure, and deliverable integrity (`--json` emits machine-readable rule codes & fix hints; `--strict` also fails on version mismatch, legacy `skills/`/`rules/`, or unflagged multi-`REQ-*` edits unless `--allow-multi-req` is passed). |
| `sa-spec hooks [install\|remove\|status] [--force]` | Installs, removes, or checks the Git `pre-commit` hook that automatically runs `sa-spec check --strict` before commits (preserving custom hooks unless `--force` is given). |
| `sa-spec status` | Displays overview status of requirements and specs. |
| `sa-spec doctor` | Diagnostic tool to verify workspace integrity. |

</details>

> **CLI Guarantees vs. AI Guidelines**: The CLI deterministically enforces file structure, sequential ID uniqueness, index sync, OpenAPI/YAML/PlantUML syntax pre-checks, cross-file UI/status/API contract consistency, approved-spec placeholder blocking, and multi-REQ scope lock. Semantic requirement conflict analysis (filtering via `sa-spec impact` & `riskMap` first), pre-task/dual checklists, and **risk-gated subagent review** (`LOW`/`MEDIUM`-risk with `< 3` related `REQ-*` self-reviewed in main chat; 1 read-only reviewer subagent dispatched only when `HIGH` risk or `>= 3` related `REQ-*`) are AI workflow guidelines.

---

## Local Web Spec Studio (`sa-spec ui`) & Pages Deployment

Prefer browsing specs visually instead of opening dozens of Markdown and `.puml` files? Launch the built-in local Web UI:

- **Launch**: Run `sa-spec ui` (defaults to `http://127.0.0.1:4310`, supports `--port` / `--no-open`), or run `./ui.sh` (macOS/Linux) / `ui.bat` (Windows) from the repo root (checks Node.js 18+ automatically). `sa-spec init` and `sa-spec upgrade` auto-register your workspace.
- **Navigation & Quick Jump**:
  - Switch between multiple local `sa-spec` workspaces or add one via `+ 加入專案目錄` (native OS folder picker).
  - Click any `REQ-xxx` ID anywhere to jump straight to its **SRS** tab; click links in `refs.md` to open target specs; click any table in `master-schema` to scroll & highlight that table's columns; use the footer/floating `↑ TOP` button on long pages.
  - Browse `SRS`, `UML` (SVG), `OpenAPI`, `DB Schema`, `Handoff`, `History`, and the interactive `Risk Map`, or trigger `Check --strict`, `Reindex`, and `Export PDF` from the top bar.
- **Static Pages Auto-Deploy (GitHub / GitLab / Bitbucket)**:
  - Before your first `scc` (`spec:commit`), AI asks once whether to enable Pages auto-deploy and remembers your choice in `project/system-spec.md`. CI then runs `sa-spec ui --export` on main-branch merges (or run `sa-spec ui --export [dir]` / `sa-spec pages --provider <github|gitlab|bitbucket|none>` manually).

---

## Multi-User Collaboration & Git-Flow

To solve sequential ID collisions and Git merge conflicts in team environments, `sa-spec` introduces **Feature Branch Isolation + Late-Binding ID**:

![sa-spec End-to-End Workflow (English)](https://raw.githubusercontent.com/lovius215/ai_spec/master/docs/workflow.en.svg)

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

## Optional MCP Integration (Jira / Trello / Issues)

`sa-spec` works **100% standalone** with zero external dependencies or configuration. If your team uses **Jira, Trello, Linear, or GitHub Issues** and your AI client has the corresponding **MCP Server** enabled (e.g., official Atlassian Jira / Trello MCP or IDE plugin marketplaces), you can connect them directly in Chat:

* **Propose from Ticket (`scp`)**: Paste an issue key or URL (e.g., `scp PROJ-123` or a Jira/Trello URL). The AI reads the ticket via MCP and records the reference in `srs.md` (supports prefixes like `External Ref`, `External Link`, `Jira`, `Trello`, e.g., `- External Ref: [PROJ-123](https://...)`).
* **Sync on Commit / Deprecate (`scc` / `scd`)**: When archiving or deprecating a requirement with an external reference, the AI can post the `handoff.md` summary, status, or deprecation notice back to the ticket via MCP.
* **Persistent Links in Index**: `sa-spec reindex` and `finalize` automatically preserve the full clickable URL from `srs.md` in `project/index.md` (exempt from the 80-character summary truncation) for long-term traceability:
  ```markdown
  | REQ-001 | OAuth Login | [PROJ-123](https://your-org.atlassian.net/browse/PROJ-123) Third-party login flow | Approved | ... |
  ```

---

## Companion Package: [`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) (QA Test Design & Verification Workbench)

[`@loviusc/sa-qa`](https://www.npmjs.com/package/@loviusc/sa-qa) is a zero-dependency downstream companion CLI to `@loviusc/sa-spec` built for **QA test design and manual acceptance testing after implementation**, completing the end-to-end "Analysis -> Implementation -> Verification" workflow:

- **Upstream / Downstream Relationship**:
  - **Upstream (`@loviusc/sa-spec`)**: Produces conflict-checked, finalized engineering specifications (`project/index.md`, `system-spec.md`, `REQ-*`, `refs.md`, and `_deprecated/`), and hands off implementation constraints via `handoff.md`.
  - **Downstream (`@loviusc/sa-qa`)**: Reads your `sa-spec` workspace directly as the Single Source of Truth and generates test cases traceable back to `REQ-xxx`, keeping test coverage aligned with the latest specs.
- **Core Integration Capabilities**:
  - **5 Test Categories + `REG` Regression**: Generates `UI` / `BIZ` / `FLOW` / `EDGE` / `PERM` test cases from `sa-spec` artifacts and automatically flags `REG` regression tests based on shared API/DB references (backend-only `--no-ui` specs automatically mark `UI` as `N/A`).
  - **Upstream Spec Drift Detection (`sa-qa diff`)**: Compares against `sa-spec` updates and `project/_deprecated/` to detect `STALE` test cases, `UNCOVERED` requirements, and `DEPRECATED` specs.
  - **Separated Test Runs & Multi-Format Export (0-Token)**: Keeps static `qa/test-cases/` separate from execution `qa/test-runs/`, and exports offline interactive HTML boards, CSV (Excel / Jira compatible), A4 PDF acceptance reports, or Markdown checklists.
  - **Consistent 5-Language i18n & Minimalist Workspace**: Supports `en`, `zh-TW`, `zh-CN`, `ja`, and `ko`, with built-in CLI rules/templates and no `skills/` or `rules/` clutter.

```bash
# Install and bind to an existing sa-spec workspace
npm install -g @loviusc/sa-qa
mkdir my-qa && cd my-qa
sa-qa init --spec-dir ../my-spec
```

---

## License

MIT © [lovius](https://github.com/lovius215)
