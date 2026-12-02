# sa-spec - 个人系统分析 AI 工作台

[![npm version](https://img.shields.io/npm/v/@loviusc/sa-spec.svg)](https://www.npmjs.com/package/@loviusc/sa-spec)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

> 轻量级、防御性的系统分析文档工作台。通过固定流程把业务想法整理为可确认、可归档、可检查的技术规格文档，为 AI 辅助开发提供明确边界。

<p align="center">
  <b>🌐 语言导航 (Languages):</b>
  <a href="./README.en.md"><b>English</b></a> |
  <a href="./README.zh-TW.md"><b>繁體中文</b></a> |
  <a href="./README.zh-CN.md"><b>简体中文</b></a> |
  <a href="./README.ja.md"><b>日本語</b></a> |
  <a href="./README.ko.md"><b>한국어</b></a>
</p>

---

## 核心概述

`sa-spec` 的定位不是单纯的 AI 文档生成器，而是 **AI 开发前的系统分析工作台**。

在 OpenSpec、Claude Code、OpenAI Codex、Gemini CLI 等代码生成工具介入之前，`sa-spec` 先行厘清需求边界、业务规则、数据模型、API 契约、权限矩阵与验收条件，避免 AI 编码时随心所欲破坏系统架构。

> **完整示例项目**：参考 [`examples/basic-login/`](examples/basic-login/)（包含已审核需求 `REQ-001-user-login`、冲突草稿 `passwordless-login` 与 [`CONFLICT-DEMO.md`](examples/basic-login/CONFLICT-DEMO.md)，可直接运行 `sa-spec check --strict` 与 `sa-spec impact --json` 实测）。

日常在终端机只需要 **`sa-spec init`** 与 **`sa-spec upgrade`**，其余操作全部在 AI Chat 中使用以下 **6 个简写**触发：

| 标准指令 | 简写 | 阶段 | 说明 |
|---|---|---|---|
| `spec:init` | `sci` | 初始化 | 加载 `AGENTS.md` 与 CLI 内置规范（`sa-spec instructions init`），并锁定项目主要语言。 |
| `spec:propose` | `scp` | 提出／修订需求 | 提出新需求或修订既有 `REQ-xxx`（自动开分支、推 remote 并运行风险预检）。 |
| `spec:analyze` | `sca` | 分析与起草 | 通过 `impact` / `riskMap` 过滤冲突，无冲突后产出 SRS、UML、OpenAPI 与 DB Schema 草案。 |
| `spec:commit` | `scc` | 确认归档 | 正式定号归档，更新索引、自动合并回主分支并清理 feature 分支。 |
| `spec:pdf` | `spd` | 导出 PDF | 将指定的 `.md` 文件或需求目录（如 `REQ-001`）一键导出为 PDF 规格说明书。 |
| `spec:map` | `spm` | 关联风险检查与修正 | 平时于 `scp`/`sca`/`scc` 自动执行；也可在对话中随时 `spm` 重检 1-hop/2-hop 风险并修正。 |

每个归档的需求固定包含一个独立完整的文件夹：

```text
project/
  REQ-001-login/
    srs.md           # 软件需求规格说明书 (SRS)
    uml/
      sequence.puml  # 独立 PlantUML 图（单文件单图原则）
    openapi.yaml     # OpenAPI 3.0 接口草案
    db-schema.md     # 数据库表结构与变更说明
    handoff.md       # AI 开发者交接摘要 (面向 OpenSpec / Claude Code)
    history.md       # 版本历程与设计决策审计记录
```

---

## 设计理念

```text
sa-spec 先把需求说清楚、定好边界；AI 代码工具再把需求实现出来。
```

1. **防御性影响评估**：`spec:analyze` 强制执行冲突检查。特别关注新需求是否会无意间篡改既有角色、权限、API 签名或数据表字段，规避线上安全隐患与逻辑破坏。
2. **确定性状态机**：遵循 `propose -> analyze -> commit` 状态流转。严禁 AI 凭空臆造未确认的业务规则。发现冲突必须立即暂停，交由人工厘清。
3. **AI 开发交接摘要 (`handoff.md`)**：提炼已确认的规则、禁止触碰的边界、API 规范与验收标准，作为后续 AI 编码工具的统一入口。

---

## 安装与快速上手

### 环境准备
- Node.js 18 或以上
- npm
- Git

### 跨平台独立脚本 (`.sh` / `.bat`)

```bash
# macOS / Linux
./install.sh          # 安装 sa-spec
./update.sh           # 更新 sa-spec 至最新版本
./uninstall.sh        # 卸载 sa-spec

# Windows（直接双击或在 CMD / PowerShell 执行）
install.bat
update.bat
uninstall.bat
```

### 全局安装

```bash
npm install -g @loviusc/sa-spec
```

验证安装：

```bash
sa-spec help
sa-spec --version
```

---

## CLI 指令（日常只需 `init` 与 `upgrade`）

用户在终端机**只需运行这 2 个指令**，其余草稿、修订、定号、风险脑图与校验指令均由 AI Chat 在后台自动调用：

| 指令 | 说明 |
|---|---|
| `sa-spec init [--full] [--hooks] [--lang <lang>]` | 初始化干净的工作区骨架，不在项目目录暴露 `skills/` 与 `rules/`（`--full` 仅作兼容保留；`--hooks` 可一并安装 Git `pre-commit` 护栏；支持 5 种语言）。 |
| `sa-spec upgrade [--dry-run] [--keep-legacy]` | 更新 `AGENTS.md`，自动移除旧版套件托管的 `skills/` 与 `rules/`（保留自定义文件与原语言），并迁移旧版 `uml.puml`。别名：`sa-spec update`。 |

<details>
<summary>进阶：AI 后台调用与 CI 用 CLI 指令（日常免手打）</summary>

| 指令 | 说明 |
|---|---|
| `sa-spec new [--id REQ-001] --name login [--slug login] [--branch] [--no-ui]` | 创建需求模板文件夹（中文/日文/韩文请搭配 `--slug <ascii-slug>`；`--no-ui` 创建纯后端无 UI 规格）。省略 `--id` 时启用多人草稿分支（`feat/<slug>`）。 |
| `sa-spec revise --id REQ-001 [--no-branch]` | 针对已归档需求从最新主分支新开修订分支 `feat/REQ-001-<slug>`（自动推上 remote、将状态重置为 `待确认` 并保留原 `REQ-001` 编号不跳号）。 |
| `sa-spec finalize --name <login\|REQ-001> [--slug login] [--auto-merge \| --pr \| --no-merge] [--keep-branch]` | 将草稿定号归档（或保留既有 `REQ-xxx` 修订编号），默认自动合并回主分支、推送并删除已合并 feature 分支（若远端主分支受保护推送失败则自动退回保留分支；走 PR 请加 `--pr` 或设 `合并策略：pr`）。 |
| `sa-spec instructions [stage] [--with-rules] [--json]` | 输出当前工作区上下文、语言强制规范、阶段步骤与内置完整分析规范（`init` / `propose` / `analyze` / `commit` / `pdf` / `map`）。 |
| `sa-spec rules [name\|all] [--list] [--json]` | 读取或列出套件内置补充规则文档。 |
| `sa-spec templates [name] [--lang <code>] [--list] [--json]` | 读取或列出按项目语言或 `--lang` 本地化的文档与 PlantUML 模板。 |
| `sa-spec pdf <target> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml \| --no-uml-render]` | 将指定 `.md` 或需求（`REQ-001`）合并或拆分导出为 PDF（或 `--html` 导出不依赖浏览器的独立 HTML；默认仅使用本机 `plantuml`）。 |
| `sa-spec impact [--json]` | 扫描 `project/` 生成跨需求 API / DB 轻量影响矩阵并提示潜在重叠冲突（同步注入 `sa-spec instructions analyze`）。 |
| `sa-spec map [--focus <REQ-001\|table\|api>] [--puml] [--html] [--output <path>] [--json]` | 生成全项目**关联与风险脑图**（含 1-hop 直接影响、2-hop 连锁爆炸半径、红/黄/绿可解释风险评级，支持 PlantUML `@startmindmap` 与离线交互式 HTML 图谱；`new`、`revise`、`instructions analyze` 自动触发检查）。 |
| `sa-spec reindex` | 扫描 `project/REQ-*` 目录，按数字序号重新生成 `project/index.md` 并提取 SRS 标题与摘要。 |
| `sa-spec check [--strict] [--json] [--allow-multi-req]` | 校验项目必要文件、编号唯一性、跨文件契约一致性、OpenAPI YAML 结构与交付物完整度（`--json` 输出结构化规则码与修复建议；`--strict` 同时严查规范版本、旧版 `skills/`/`rules/` 与未授权多 `REQ-*` 目录修改，可用 `--allow-multi-req` 放行）。 |
| `sa-spec hooks [install\|remove\|status] [--force]` | 安装、移除或查看 Git `pre-commit` hook（提交前自动运行 `sa-spec check --strict`，并保护现有自定义 hook）。 |
| `sa-spec status` | 查看系统规格与需求总览状态。 |
| `sa-spec doctor` | 诊断工作区环境与必要文件依赖。 |

</details>

> **CLI 确定性保证 vs. AI 规范约束**：CLI 确定性负责文件结构、编号唯一性、索引同步、OpenAPI/YAML/PlantUML 语法预检、跨文件契约比对、已审核占位内容拦截与多需求范围锁定；业务语义冲突判断（优先用 `sa-spec impact` 与 `riskMap` 过滤相关需求）、双重检查清单，以及**风险门槛 Subagent 审查**（LOW 风险主对话自审；仅在 HIGH 风险或关联需求 ≥ 3 个时派 1 个只读 Subagent 针对相关 `REQ-*` 挑错）由 AI 规范指引执行。

---

## 多人协作与 Git-Flow（延迟绑定序号）

为解决团队多人并行开发时“序号争抢”与“Git 合并冲突”的痛点，`sa-spec` 采用 **Feature Branch 隔离 + 延迟定号机制（Late-Binding ID）**：

```mermaid
flowchart TD
    Init["1. init (sci)<br/>锁定语言 + 初始化 Git + 安装 hooks"] --> Choice{"新需求 or 修改旧需求?"}

    Choice -- "新需求 (scp)" --> New["sa-spec new --name &lt;slug&gt; --branch [--no-ui]<br/>切到 feat/&lt;slug&gt;、自动推 remote<br/>创建 project/&lt;slug&gt;/ ({{REQ_ID}})<br/>自动运行 [关联与风险预检]"]
    Choice -- "修改既有 REQ (scp / revise)" --> Revise["sa-spec revise --id REQ-xxx<br/>从最新主分支切 feat/REQ-xxx-&lt;slug&gt;、推 remote<br/>状态重置为 待确认<br/>自动运行 [修订关联与风险检查 (1-hop/2-hop)]"]

    New --> Analyze
    Revise --> Analyze

    Analyze["2. analyze (sca)<br/>git fetch 同步主分支<br/>运行 impactIndex + riskMap 过滤相关 REQ-*"] --> Conflict{"发现冲突?"}

    Conflict -- "有冲突" --> Stop["停止产出设计文档<br/>列冲突原因 + 最多 3 个待澄清问题"]
    Stop -- "用户回答后" --> Analyze

    Conflict -- "无冲突" --> Draft["产出待确认规格草稿<br/>srs / uml/* / openapi / db-schema / handoff / history<br/>+ system-spec 更新建议 + 双重 Checklists"]

    Draft --> RiskGate{"风险门槛审查<br/>(按 sa-spec map 判定)"}
    RiskGate -- "LOW 风险 / 独立需求" --> SelfReview["主对话直接自审<br/>(不派 Subagent 节省 Token)"]
    RiskGate -- "HIGH 风险 或 关联 ≥ 3" --> SubReview["派 1 只读审查 Subagent<br/>仅读相关 REQ-* 与草稿做反方挑错"]

    SelfReview --> Check
    SubReview --> Check

    Check["3. sa-spec check --strict<br/>校验文件齐全、单文件单图、OpenAPI/YAML<br/>跨文件契约一致、已审核无待补充<br/>(可随时调用 spm 重检风险)"]

    Check --> Commit["4. commit (scc)<br/>用户确认并改状态为 已审核<br/>执行 sa-spec finalize --name &lt;slug|REQ-xxx&gt;"]

    Commit --> Finalize["先推分支 &amp; fetch 远端<br/>新需求领最新 REQ-xxx / 旧需求保留原 REQ-xxx<br/>更新 index.md &amp; mindmap.puml"]

    Finalize --> Merge{"默认 auto-merge<br/>(或 --pr / 主分支受保护)"}
    Merge -- "正常合并推送成功" --> Clean["切回 main/master 合并 &amp; push<br/>自动删除本地与远端 feature 分支"]
    Merge -- "远端主分支受保护 / 离线 / --pr" --> Keep["自动退回主分支状态<br/>保留 feature 分支改走 PR"]

    Clean --> Next["5. 交付开发 / 导出<br/>给 Coding Agent 读 handoff.md<br/>或 sa-spec pdf / sa-spec map --html"]
```

1. **草稿不抢号（自动推分支）**：在分支开发时使用 `scp` 或 `sa-spec new --branch`，建立 `feat/cart`（若配置了 Git remote 则自动推送分支至远端）以及 `project/cart/` 与 `{{REQ_ID}}` 占位符。多人同时提出需求互不冲突。如果需求放弃，直接删除分支，**绝不遗留幽灵跳号**。
2. **基线同步防漏检**：执行 `spec:analyze` 前先确认同步远端 master 规格，确保以全系统最新状态进行冲突检查。
3. **先推分支、自动拿新号与自动合并推送**：执行 `scc`（或 `sa-spec finalize --name cart`）时，若有 remote 会**先将当前分支推送至 remote 并同步远端**，再**自动向 master 申请下一个新号定号**、批量替换占位符、完成提交，并**自动切换回 master 合并该 feature 分支、重建 `project/index.md` 后推送至 remote**。
4. **动态重建索引**：`sa-spec reindex` 随时可由目录动态排序生成总表，消除 `index.md` 的 merge conflict。

---

## 国际化多语言支持（i18n）

`sa-spec` 完整支持 5 种主要语言：

| 语系代码 | 语言名称 | 文本风格规范 | 专有名词处理惯例 |
|---|---|---|---|
| `zh-CN` | **简体中文** | 中国大陆技术用语（如：项目、服务器、支持、默认） | 强制保留原生英文（如 `REST API`, `Webhook`, `JWT`） |
| `en` | **English** | 100% 标准技术英文，无中/日/韩字符 | 原生标准英文 |
| `zh-TW` | **繁體中文** (默认) | 台湾地区技术常用语（如：專案、伺服器、支援） | 强制保留原生英文（如 `REST API`, `Webhook`, `JWT`） |
| `ja` | **日本語** | 日语标准技术文体与 Katakana 外来词 | 强制保留原生英文（如 `REST API`, `Webhook`, `JWT`） |
| `ko` | **한국어** | 韩语专业技术文体与标准敬语 | 强制保留原生英文（如 `REST API`, `Webhook`, `JWT`） |

### 核心规范：
1. **初始化锁死**：通过 `sa-spec init --lang zh-CN` 或在 `spec:init` 交互式提示中选定，写入 `project/system-spec.md`。
2. **全项目语言纯粹**：同一项目内所有需求规格必须 100% 使用该语言，不得杂糅。
3. **技术专有名词保留原生英文**：非英语系模式下，业界公认的成熟技术术语（如 `REST API`, `Webhook`, `JWT`, `OAuth 2.0`, `Payload`, `Idempotency Key`, `Redis` 等）**强制保持原生英文，禁止生硬直译**。
4. **升级保护**：执行 `sa-spec upgrade` 时自动继承既有项目语言，不打扰用户。

---

## 开源协议

MIT © [lovius](https://github.com/lovius215)
