const fs = require("fs");
const path = require("path");

const SUPPORTED_LANGS = {
  "zh-tw": { code: "zh-TW", name: "繁體中文", label: "繁體中文 (zh-TW)" },
  en: { code: "en", name: "English", label: "English (en)" },
  "zh-cn": { code: "zh-CN", name: "简体中文", label: "简体中文 (zh-CN)" },
  ja: { code: "ja", name: "日本語", label: "日本語 (ja)" },
  ko: { code: "ko", name: "한국어", label: "한국어 (ko)" }
};

const LANG_COPY = {
  "zh-tw": {
    indexTitle: "需求索引",
    indexHeaders: ["編號", "標題", "敘述", "狀態", "建立時間", "更新時間"],
    tbd: "待補充",
    pending: "待確認",
    draft: "草稿",
    deprecated: "已棄用",
    deprecateChangeType: "棄用下線",
    restoreChangeType: "恢復啟用",
    deprecatedIndexTitle: "已棄用需求備份索引",
    systemOverviewTitle: "系統概覽",
    statusLabel: "狀態",
    langLabel: "主要語言",
    specVersionLabel: "規範版本",
    mergeStrategyLabel: "合併策略",
    pagesDeployLabel: "Pages 自動部署",
    systemSections: ["這個系統要解決什麼", "使用者", "主要需求", "待確認"],
    srsTitlePrefix: "SRS",
    srsLabels: {
      latestVersion: "最新版本",
      summary: "摘要",
      usersGoals: "使用者與目標",
      users: "使用者/角色",
      goals: "目標",
      preconditions: "前置條件",
      userStoryLine: "User Story（選填）：作為【角色】，我想要【動作】，以便【價值】",
      flows: "流程",
      mainFlow: "主要流程",
      exceptionFlow: "例外流程",
      functionalReqs: "功能需求",
      nonFunctionalReqs: "非功能需求與業務規則",
      uiSpec: "UI / 畫面規格",
      uiRef: "若有前端介面需求，請參考 `uml/wireframe.puml`；純後端需求請填寫「無 UI 介面需求」。",
      acceptance: "驗收條件",
      openQuestions: "待確認",
      relatedDocs: "相關文件"
    },
    dbTitle: "DB Schema",
    dbSections: [
      "設計目的與適用範圍",
      "資料表清單",
      "欄位與型別定義",
      "主鍵、外鍵與唯一性約束",
      "索引設計",
      "Migration 與資料保留規則",
      "待確認"
    ],
    handoffTitle: "開發交接摘要",
    handoffSections: [
      "來源文件",
      "要開發什麼",
      "不要開發什麼",
      "已確認規則",
      "狀態與流程",
      "API 契約",
      "DB 變更",
      "UI / 畫面規格",
      "驗收條件",
      "開發限制",
      "建議實作範圍"
    ],
    handoffUiNote: "若有前端操作介面，實作時請參照 `uml/wireframe.puml`；若為純後端需求，請保留「無 UI 介面需求」。",
    noUiText: "無 UI 介面需求（純後端需求）。",
    historyTitle: "版本歷程",
    historyHeader: "| 版本 | 日期 | 異動類型 | 異動摘要 | 影響範圍 | 狀態 |",
    readmeTitle: "系統分析規格專案",
    readmeIntro: "本專案使用 `@loviusc/sa-spec` 管理系統分析規格文件，完整分析規範與補充規則由 `sa-spec` CLI 動態提供（專案目錄不額外放置 `skills/` 與 `rules/`）。",
    readmeDirs: [
      "`AGENTS.md`：AI 協作入口與核心紅線規範。",
      "`project/system-spec.md`：系統總體概覽、鎖定語言與規範版本。",
      "`project/index.md`：需求總索引（可透過 `sa-spec reindex` 自動重建）。",
      "`project/refs.md`：Table / API ↔ 需求雙向關聯對照表。",
      "`project/master-schema.md`：現行系統 DB Schema 欄位快照。",
      "`project/REQ-xxx-<name>/`：已確認歸檔的需求規格（含 `srs.md`、`uml/`、`openapi.yaml`、`db-schema.md`、`handoff.md`、`history.md`）。"
    ],
    readmeCmdsTitle: "常用指令",
    readmeCmds: [
      "`sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`：讀取對應階段流程與完整分析規範",
      "`sa-spec rules [name|all]`：查詢內建補充規則",
      "`sa-spec templates [name] [--lang <code>]`：讀取內建規格範本",
      "`sa-spec ui [--port 4310] [--export [dir]]`：開啟本機 Web 規格工作台或匯出靜態 Pages 網站",
      "`sa-spec pages [--provider github|gitlab|bitbucket|none]`：設定靜態 Pages 自動部署",
      "`sa-spec check`：檢查專案結構、規範版本、需求交付物完整性與重複序號",
      "`sa-spec map [--focus <target>] [--puml] [--html]`：檢視全專案關聯與 1-hop / 2-hop 風險心智圖",
      "`sa-spec pdf <REQ-001|file.md>`：匯出規格書 PDF"
    ]
  },
  en: {
    indexTitle: "Requirement Index",
    indexHeaders: ["ID", "Title", "Description", "Status", "Created At", "Updated At"],
    tbd: "TBD",
    pending: "Pending",
    draft: "Draft",
    deprecated: "Deprecated",
    deprecateChangeType: "Deprecate",
    restoreChangeType: "Restore",
    deprecatedIndexTitle: "Deprecated Requirements Index",
    systemOverviewTitle: "System Overview",
    statusLabel: "Status",
    langLabel: "Language",
    specVersionLabel: "Spec Version",
    mergeStrategyLabel: "Merge Strategy",
    pagesDeployLabel: "Pages Auto-Deploy",
    systemSections: ["Problem Statement", "Users & Roles", "Core Capabilities", "Open Questions"],
    srsTitlePrefix: "SRS",
    srsLabels: {
      latestVersion: "Version",
      summary: "Summary",
      usersGoals: "Users & Goals",
      users: "Users / Roles",
      goals: "Goals",
      preconditions: "Preconditions",
      userStoryLine: "User Story (Optional): As a <role>, I want <action>, so that <value>",
      flows: "Workflows",
      mainFlow: "Main Flow",
      exceptionFlow: "Exception Flow",
      functionalReqs: "Functional Requirements",
      nonFunctionalReqs: "Non-Functional Requirements & Business Rules",
      uiSpec: "UI / Screen Specification",
      uiRef: "If this requirement includes frontend UI, refer to `uml/wireframe.puml`; for backend-only work, state \"No UI required\".",
      acceptance: "Acceptance Criteria",
      openQuestions: "Open Questions",
      relatedDocs: "Related Documents"
    },
    dbTitle: "DB Schema",
    dbSections: [
      "Purpose & Scope",
      "Tables",
      "Columns & Types",
      "Keys & Constraints",
      "Indexes",
      "Migration & Retention Rules",
      "Open Questions"
    ],
    handoffTitle: "Developer Handoff Summary",
    handoffSections: [
      "Source Documents",
      "What to Build",
      "Out of Scope (Do Not Build)",
      "Confirmed Business Rules",
      "States & Flows",
      "API Contracts",
      "DB Changes",
      "UI / Screen Specification",
      "Acceptance Criteria",
      "Engineering Constraints",
      "Suggested Implementation Scope"
    ],
    handoffUiNote: "If frontend UI is required, follow `uml/wireframe.puml`; for backend-only requirements, explicitly keep \"No UI required\".",
    noUiText: "No UI required (backend-only requirement).",
    historyTitle: "Version History",
    historyHeader: "| Version | Date | Change Type | Summary | Impact Scope | Status |",
    readmeTitle: "System Analysis Specification Workspace",
    readmeIntro: "This workspace is managed with `@loviusc/sa-spec`. Full workflow instructions and rule sets are served dynamically via the `sa-spec` CLI (no `skills/` or `rules/` folders are stored in this repository).",
    readmeDirs: [
      "`AGENTS.md`: AI assistant entrypoint and non-negotiable engineering guardrails.",
      "`project/system-spec.md`: System overview, locked language, and spec version.",
      "`project/index.md`: Requirement index (rebuilt deterministically with `sa-spec reindex`).",
      "`project/REQ-xxx-<name>/`: Confirmed requirement packages (`srs.md`, `uml/`, `openapi.yaml`, `db-schema.md`, `handoff.md`, `history.md`)."
    ],
    readmeCmdsTitle: "Common Commands",
    readmeCmds: [
      "`sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`: Load live workspace context and stage instructions",
      "`sa-spec rules [name|all]`: Read built-in analysis rule documents",
      "`sa-spec templates [name] [--lang <code>]`: Read built-in specification and UML templates",
      "`sa-spec check`: Validate workspace structure, spec version, requirement completeness, and duplicate IDs",
      "`sa-spec map [--focus <target>] [--puml] [--html]`: Inspect cross-requirement dependency & 1-hop/2-hop risk map",
      "`sa-spec pdf <REQ-001|file.md>`: Export specification PDF"
    ]
  },
  "zh-cn": {
    indexTitle: "需求索引",
    indexHeaders: ["编号", "标题", "描述", "状态", "创建时间", "更新时间"],
    tbd: "待补充",
    pending: "待确认",
    draft: "草稿",
    deprecated: "已弃用",
    deprecateChangeType: "弃用下线",
    restoreChangeType: "恢复启用",
    deprecatedIndexTitle: "已弃用需求备份索引",
    systemOverviewTitle: "系统概览",
    statusLabel: "状态",
    langLabel: "主要语言",
    specVersionLabel: "规范版本",
    mergeStrategyLabel: "合并策略",
    pagesDeployLabel: "Pages 自动部署",
    systemSections: ["系统要解决的问题", "用户角色", "核心需求", "待确认事项"],
    srsTitlePrefix: "SRS",
    srsLabels: {
      latestVersion: "最新版本",
      summary: "摘要",
      usersGoals: "用户与目标",
      users: "用户/角色",
      goals: "目标",
      preconditions: "前置条件",
      userStoryLine: "User Story（选填）：作为【角色】，我想要【动作】，以便【价值】",
      flows: "流程",
      mainFlow: "主要流程",
      exceptionFlow: "异常流程",
      functionalReqs: "功能需求",
      nonFunctionalReqs: "非功能需求与业务规则",
      uiSpec: "UI / 界面规格",
      uiRef: "若涉及前端界面，请参考 `uml/wireframe.puml`；纯后端需求请注明「无 UI 界面需求」。",
      acceptance: "验收条件",
      openQuestions: "待确认",
      relatedDocs: "相关文档"
    },
    dbTitle: "DB Schema",
    dbSections: [
      "设计目的与适用范围",
      "数据表清单",
      "字段与类型定义",
      "主键、外键与唯一性约束",
      "索引设计",
      "Migration 与数据保留规则",
      "待确认"
    ],
    handoffTitle: "开发交接摘要",
    handoffSections: [
      "来源文档",
      "要开发什么",
      "不要开发什么",
      "已确认规则",
      "状态与流程",
      "API 契约",
      "DB 变更",
      "UI / 界面规格",
      "验收条件",
      "开发限制",
      "建议实现范围"
    ],
    handoffUiNote: "若涉及前端界面请参照 `uml/wireframe.puml`；纯后端需求请保留「无 UI 界面需求」。",
    noUiText: "无 UI 界面需求（纯后端需求）。",
    historyTitle: "版本历程",
    historyHeader: "| 版本 | 日期 | 异动类型 | 异动摘要 | 影响范围 | 状态 |",
    readmeTitle: "系统分析规格项目",
    readmeIntro: "本项目使用 `@loviusc/sa-spec` 管理需求规格文档，完整规范与补充规则通过 `sa-spec` CLI 动态提供（项目目录中不保留 `skills/` 与 `rules/`）。",
    readmeDirs: [
      "`AGENTS.md`：AI 协作入口与核心规范。",
      "`project/system-spec.md`：系统概览、锁定语言与规范版本。",
      "`project/index.md`：需求总索引（可通过 `sa-spec reindex` 重建）。",
      "`project/REQ-xxx-<name>/`：已归档需求规格目录。"
    ],
    readmeCmdsTitle: "常用指令",
    readmeCmds: [
      "`sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`：获取当前工作区上下文与阶段规范",
      "`sa-spec rules [name|all]`：查询内置补充规则",
      "`sa-spec templates [name] [--lang <code>]`：读取内置规格模板",
      "`sa-spec check`：校验项目结构、规范版本、交付物完整性与编号唯一性",
      "`sa-spec map [--focus <target>] [--puml] [--html]`：查看跨需求关联与 1-hop/2-hop 风险图谱",
      "`sa-spec pdf <REQ-001|file.md>`：导出规格书 PDF"
    ]
  },
  ja: {
    indexTitle: "要件インデックス",
    indexHeaders: ["番号", "タイトル", "概要", "ステータス", "作成日時", "更新日時"],
    tbd: "未定",
    pending: "確認待ち",
    draft: "ドラフト",
    deprecated: "廃止",
    deprecateChangeType: "廃止",
    restoreChangeType: "復元",
    deprecatedIndexTitle: "廃止済み要件バックアップ索引",
    systemOverviewTitle: "システム概要",
    statusLabel: "ステータス",
    langLabel: "主要言語",
    specVersionLabel: "仕様バージョン",
    mergeStrategyLabel: "マージ戦略",
    pagesDeployLabel: "Pages 自動デプロイ",
    systemSections: ["解決する課題", "利用者・ロール", "主要機能", "未確認事項"],
    srsTitlePrefix: "SRS",
    srsLabels: {
      latestVersion: "最新バージョン",
      summary: "概要",
      usersGoals: "利用者と目的",
      users: "利用者/ロール",
      goals: "目的",
      preconditions: "前提条件",
      userStoryLine: "User Story（任意）：【ロール】として、【価値】のために【操作】したい",
      flows: "業務フロー",
      mainFlow: "基本フロー",
      exceptionFlow: "例外フロー",
      functionalReqs: "機能要件",
      nonFunctionalReqs: "非機能要件・業務ルール",
      uiSpec: "UI / 画面仕様",
      uiRef: "フロントエンド UI がある場合は `uml/wireframe.puml` を参照してください。バックエンド専用の場合は「UI 要件なし」と記載してください。",
      acceptance: "受入条件",
      openQuestions: "未確認事項",
      relatedDocs: "関連ドキュメント"
    },
    dbTitle: "DB Schema",
    dbSections: [
      "設計目的と適用範囲",
      "テーブル一覧",
      "カラム・型定義",
      "主キー・外部キー・制約",
      "インデックス設計",
      "Migration・データ保持ルール",
      "未確認事項"
    ],
    handoffTitle: "開発引き継ぎ要約",
    handoffSections: [
      "参照ドキュメント",
      "実装対象",
      "実装対象外",
      "確定済みルール",
      "状態とフロー",
      "API 契約",
      "DB 変更",
      "UI / 画面仕様",
      "受入条件",
      "開発制約",
      "推奨実装範囲"
    ],
    handoffUiNote: "UI がある場合は `uml/wireframe.puml` を参照してください。バックエンド専用の場合は「UI 要件なし」と明記してください。",
    noUiText: "UI 要件なし（バックエンド専用）。",
    historyTitle: "変更履歴",
    historyHeader: "| バージョン | 日付 | 変更種別 | 変更概要 | 影響範囲 | ステータス |",
    readmeTitle: "システム分析仕様ワークスペース",
    readmeIntro: "本ワークスペースは `@loviusc/sa-spec` で管理されています。詳細な分析手順とルールは `sa-spec` CLI から動的に提供されます（`skills/` や `rules/` は配置されません）。",
    readmeDirs: [
      "`AGENTS.md`: AI エージェント用エントリポイントと必須制約。",
      "`project/system-spec.md`: システム概要、固定言語、仕様バージョン。",
      "`project/index.md`: 要件一覧（`sa-spec reindex` で再生成可能）。",
      "`project/REQ-xxx-<name>/`: 確定済み要件ディレクトリ。"
    ],
    readmeCmdsTitle: "主なコマンド",
    readmeCmds: [
      "`sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`: ワークスペース状態と手順を取得",
      "`sa-spec rules [name|all]`: 組み込みルールを参照",
      "`sa-spec templates [name] [--lang <code>]`: 組み込みテンプレートを読み込む",
      "`sa-spec check`: 構成、仕様バージョン、成果物整合性、番号重複を検証",
      "`sa-spec map [--focus <target>] [--puml] [--html]`: プロジェクト横断の関連・1-hop/2-hop リスクマップを表示",
      "`sa-spec pdf <REQ-001|file.md>`: 仕様書 PDF を出力"
    ]
  },
  ko: {
    indexTitle: "요구사항 인덱스",
    indexHeaders: ["번호", "제목", "설명", "상태", "생성일시", "수정일시"],
    tbd: "미정",
    pending: "확인 대기",
    draft: "초안",
    deprecated: "폐기됨",
    deprecateChangeType: "폐기",
    restoreChangeType: "복구",
    deprecatedIndexTitle: "폐기된 요구사항 백업 인덱스",
    systemOverviewTitle: "시스템 개요",
    statusLabel: "상태",
    langLabel: "주요 언어",
    specVersionLabel: "사양 버전",
    mergeStrategyLabel: "병합 전략",
    pagesDeployLabel: "Pages 자동 배포",
    systemSections: ["해결하려는 문제", "사용자 및 역할", "핵심 요구사항", "미확인 사항"],
    srsTitlePrefix: "SRS",
    srsLabels: {
      latestVersion: "최신 버전",
      summary: "요약",
      usersGoals: "사용자 및 목표",
      users: "사용자/역할",
      goals: "목표",
      preconditions: "전제 조건",
      userStoryLine: "User Story(선택): <역할>로서 <가치>를 위해 <기능>을 원한다",
      flows: "프로세스",
      mainFlow: "주요 흐름",
      exceptionFlow: "예외 흐름",
      functionalReqs: "기능 요구사항",
      nonFunctionalReqs: "비기능 요구사항 및 비즈니스 규칙",
      uiSpec: "UI / 화면 사양",
      uiRef: "프론트엔드 UI가 포함된 경우 `uml/wireframe.puml`을 참조하고, 백엔드 전용인 경우 \"UI 요구사항 없음\"으로 표기하세요.",
      acceptance: "인수 조건",
      openQuestions: "미확인 사항",
      relatedDocs: "관련 문서"
    },
    dbTitle: "DB Schema",
    dbSections: [
      "설계 목적 및 적용 범위",
      "테이블 목록",
      "컬럼 및 타입 정의",
      "기본키·외래키 및 제약조건",
      "인덱스 설계",
      "Migration 및 데이터 보존 규칙",
      "미확인 사항"
    ],
    handoffTitle: "개발 인수인계 요약",
    handoffSections: [
      "참조 문서",
      "구현 대상",
      "제외 범위",
      "확정된 규칙",
      "상태 및 흐름",
      "API 계약",
      "DB 변경사항",
      "UI / 화면 사양",
      "인수 조건",
      "개발 제약사항",
      "권장 구현 범위"
    ],
    handoffUiNote: "UI 구현이 필요한 경우 `uml/wireframe.puml`을 참조하세요. 백엔드 전용 요구사항은 \"UI 요구사항 없음\"을 유지하세요.",
    noUiText: "UI 요구사항 없음 (백엔드 전용).",
    historyTitle: "변경 이력",
    historyHeader: "| 버전 | 날짜 | 변경 유형 | 변경 요약 | 영향 범위 | 상태 |",
    readmeTitle: "시스템 분석 사양 워크스페이스",
    readmeIntro: "이 프로젝트는 `@loviusc/sa-spec`으로 관리됩니다. 전체 분석 규칙과 절차는 `sa-spec` CLI에서 동적으로 제공됩니다(`skills/`, `rules/` 폴더 미생성).",
    readmeDirs: [
      "`AGENTS.md`: AI 협업 진입점 및 핵심 제약 규칙.",
      "`project/system-spec.md`: 시스템 개요, 고정 언어 및 사양 버전.",
      "`project/index.md`: 요구사항 목록(`sa-spec reindex`로 재구축 가능).",
      "`project/REQ-xxx-<name>/`: 확정된 요구사항 패키지."
    ],
    readmeCmdsTitle: "주요 명령어",
    readmeCmds: [
      "`sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`: 현재 워크스페이스 컨텍스트와 단계별 지침 조회",
      "`sa-spec rules [name|all]`: 내장 규칙 조회",
      "`sa-spec templates [name] [--lang <code>]`: 내장 문서 템플릿 조회",
      "`sa-spec check`: 필수 구조, 사양 버전, 산출물 무결성 및 중복 번호 검증",
      "`sa-spec map [--focus <target>] [--puml] [--html]`: 프로젝트 전체 연관 및 1-hop/2-hop 리스크 맵 조회",
      "`sa-spec pdf <REQ-001|file.md>`: 사양서 PDF 내보내기"
    ]
  }
};

function formatLocalDate(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function normalizeLangKey(langCode) {
  if (!langCode) return "zh-tw";
  const key = String(langCode).toLowerCase().trim().replace(/_/g, "-");
  return SUPPORTED_LANGS[key] ? key : "zh-tw";
}

function getLangStrings(langCode) {
  return LANG_COPY[normalizeLangKey(langCode)] || LANG_COPY["zh-tw"];
}

function detectProjectLanguage(cwd) {
  const systemSpecPath = path.join(cwd, "project", "system-spec.md");
  if (fs.existsSync(systemSpecPath) && fs.statSync(systemSpecPath).isFile()) {
    const content = fs.readFileSync(systemSpecPath, "utf8");
    const match = content.match(
      /^[-*]\s*\*{0,2}(?:主要語言|主要语言|主要言語|주요 언어|語言|語言設定|Language)\*{0,2}[：:]\*{0,2}\s*(.+)$/im
    );
    if (match) {
      const val = match[1].trim().replace(/^[`*]+|[`*]+$/g, "").trim();
      const valNormalized = val.toLowerCase().replace(/_/g, "-");
      const langs = Object.entries(SUPPORTED_LANGS);
      const langsOrdered = [
        ...langs.filter(([key]) => key !== "en"),
        ...langs.filter(([key]) => key === "en"),
      ];
      for (const [key, cfg] of langsOrdered) {
        const leadingCode = new RegExp(`^${key}(?=$|[^a-z0-9-])`, "i");
        if (valNormalized === key || val.includes(cfg.label) || leadingCode.test(valNormalized)) {
          return cfg;
        }
      }
      for (const [, cfg] of langsOrdered) {
        if (val.includes(cfg.name)) {
          return cfg;
        }
      }
      for (const [key, cfg] of langsOrdered) {
        const keyBoundary = new RegExp(`(?:^|[^a-z0-9-])${key}(?:$|[^a-z0-9-])`, "i");
        if (keyBoundary.test(valNormalized)) {
          return cfg;
        }
      }
      return { code: "custom", label: val, name: val };
    }
  }
  return SUPPORTED_LANGS["zh-tw"];
}

function extractStatusFromContent(content) {
  if (!content) return null;
  const match = content.match(/^[-*]\s*\*{0,2}(?:狀態|状态|ステータス|상태|Status)\*{0,2}[：:]\*{0,2}\s*(.+)$/im);
  return match ? match[1].trim().replace(/^[`*]+|[`*]+$/g, "").trim() : null;
}

function extractSpecVersion(content) {
  if (!content) return null;
  const match = content.match(
    /^[-*]\s*\*{0,2}(?:規範版本|规范版本|仕様バージョン|사양 버전|Spec Version)\*{0,2}[：:]\*{0,2}\s*`?([0-9]+\.[0-9]+\.[0-9]+[^\s*`]*)[`*]{0,2}\s*$/im
  );
  return match ? match[1].trim() : null;
}

function extractMergeStrategy(content) {
  if (!content) return "auto-merge";
  const match = content.match(
    /^[-*]\s*\*{0,2}(?:合併策略|合并策略|マージ戦略|병합 전략|Merge Strategy)\*{0,2}[：:]\*{0,2}\s*(.+)$/im
  );
  if (!match) return "auto-merge";
  const val = match[1].trim().replace(/^[`*]+|[`*]+$/g, "").trim().toLowerCase();
  if (/\b(?:pr|pull[- ]?request|no[-_ ]?merge|manual)\b/i.test(val)) {
    return "pr";
  }
  if (/\bauto[-_ ]?merge\b/i.test(val)) {
    return "auto-merge";
  }
  return "auto-merge";
}

const PENDING_STATUS_RE = /^(?:待確認|草稿|Pending|Draft|待确认|未確認|確認待ち|ドラフト|확인 대기|초안)/i;
const APPROVED_STATUS_RE = /^(?:已審核|已核准|已確認|Approved|Confirmed|已审核|已确认|承認済み|승인됨)/i;
const DEPRECATED_STATUS_RE = /^(?:已棄用|Deprecated|已弃用|廃止|폐기됨)/i;

function getLangColon(langCode) {
  const k = normalizeLangKey(langCode);
  return k === "en" || k === "ko" ? ": " : "：";
}

function extractPagesDeploy(content) {
  if (!content) return "unset";
  const match = content.match(
    /^[-*]\s*\*{0,2}(?:Pages\s*自動部署|Pages\s*自动部署|Pages\s*自動デプロイ|Pages\s*자동\s*배포|Pages\s*Auto-Deploy)\*{0,2}[：:]\*{0,2}\s*(.+)$/im
  );
  if (!match) return "unset";
  const val = match[1].trim().replace(/^[`*]+|[`*]+$/g, "").trim().toLowerCase();
  if (/\bgithub\b/i.test(val)) return "github";
  if (/\bgitlab\b/i.test(val)) return "gitlab";
  if (/\bbitbucket\b/i.test(val)) return "bitbucket";
  if (/\b(?:none|false|off|no|disabled)\b|不啟用|不启用|停用|無効|なし|無|无|否|없음|사용\s*안\s*함/i.test(val)) return "none";
  return "unset";
}

function stampPagesDeployInContent(content, provider, langCode = "zh-TW") {
  const t = getLangStrings(langCode);
  const sep = getLangColon(langCode);
  const line = `- ${t.pagesDeployLabel}${sep}${provider}`;
  const lineRegex =
    /^([-*]\s*\*{0,2}(?:Pages\s*自動部署|Pages\s*自动部署|Pages\s*自動デプロイ|Pages\s*자동\s*배포|Pages\s*Auto-Deploy)\*{0,2}[：:]\*{0,2}\s*).*$/im;
  if (lineRegex.test(content)) {
    return content.replace(lineRegex, (_, prefix) => `${prefix}${provider}`);
  }
  const mergeLineRegex =
    /^[-*]\s*\*{0,2}(?:合併策略|合并策略|マージ戦略|병합 전략|Merge Strategy)\*{0,2}[：:].*$/im;
  if (mergeLineRegex.test(content)) {
    return content.replace(mergeLineRegex, (m) => `${m}\n${line}`);
  }
  const versionLineRegex =
    /^[-*]\s*\*{0,2}(?:規範版本|规范版本|仕様バージョン|사양 버전|Spec Version)\*{0,2}[：:].*$/im;
  if (versionLineRegex.test(content)) {
    return content.replace(versionLineRegex, (m) => `${m}\n${line}`);
  }
  const headingRegex = /^#\s+.+$/m;
  if (headingRegex.test(content)) {
    return content.replace(headingRegex, (m) => `${m}\n\n${line}`);
  }
  return `${line}\n${content}`;
}

function stampSpecVersionInContent(content, version, langCode = "zh-TW") {
  const t = getLangStrings(langCode);
  const sep = getLangColon(langCode);
  const versionLine = `- ${t.specVersionLabel}${sep}${version}`;
  const versionLineRegex =
    /^([-*]\s*\*{0,2}(?:規範版本|规范版本|仕様バージョン|사양 버전|Spec Version)\*{0,2}[：:]\*{0,2}\s*).*$/im;
  if (versionLineRegex.test(content)) {
    return content.replace(versionLineRegex, (_, prefix) => `${prefix}${version}`);
  }
  const langLineRegex =
    /^[-*]\s*\*{0,2}(?:主要語言|主要语言|主要言語|주요 언어|語言|語言設定|Language)\*{0,2}[：:].*$/im;
  if (langLineRegex.test(content)) {
    return content.replace(langLineRegex, (line) => `${line}\n${versionLine}`);
  }
  const statusLineRegex = /^[-*]\s*\*{0,2}(?:狀態|状态|ステータス|상태|Status)\*{0,2}[：:].*$/im;
  if (statusLineRegex.test(content)) {
    return content.replace(statusLineRegex, (line) => `${line}\n${versionLine}`);
  }
  const headingRegex = /^#\s+.+$/m;
  if (headingRegex.test(content)) {
    return content.replace(headingRegex, (line) => `${line}\n\n${versionLine}`);
  }
  return `${versionLine}\n${content}`;
}

const INDEX_HEADER_KEYWORDS = ["編號", "编号", "番号", "번호", "id"];

function escapeIndexCell(value) {
  return String(value ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|");
}

function splitIndexCells(line) {
  const placeholder = "\x00PIPE\x00";
  const protectedLine = String(line)
    .trim()
    .replace(/\\\|/g, placeholder)
    .replace(/^\|/, "")
    .replace(/\|$/, "");
  return protectedLine.split("|").map((part) => part.replace(/\x00PIPE\x00/g, "|").trim());
}

function parseIndexRows(content) {
  return String(content || "")
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("|")) return false;
      if (/^\|(?:\s*:?-{1,}:?\s*\|)+\s*$/.test(trimmed)) return false;
      const cols = splitIndexCells(trimmed)
        .map((c) => c.replace(/^[*_`]+|[*_`]+$/g, "").trim().toLowerCase())
        .filter(Boolean);
      if (cols.length > 0 && INDEX_HEADER_KEYWORDS.some((kw) => cols[0] === kw.toLowerCase())) {
        return false;
      }
      return true;
    })
    .map((line) => splitIndexCells(line))
    .filter((parts) => parts.length >= 5 && parts[0])
    .map((parts) => {
      if (parts.length === 5) {
        return {
          id: parts[0],
          title: parts[1],
          description: "",
          status: parts[2],
          createdAt: parts[3],
          updatedAt: parts[4]
        };
      }
      return {
        id: parts[0],
        title: parts[1],
        description: parts[2],
        status: parts[3],
        createdAt: parts[4],
        updatedAt: parts[5]
      };
    });
}

function buildIndexMarkdown(langCode, rows = [], customTitle = null) {
  const t = getLangStrings(langCode);
  const title = customTitle || t.indexTitle;
  const header = `# ${title}\n\n| ${t.indexHeaders.join(" | ")} |\n|---|---|---|---|---|---|\n`;
  if (rows.length === 0) {
    return `${header}\n`;
  }
  const body = rows
    .map(
      (r) =>
        `| ${[r.id, r.title, r.description, r.status, r.createdAt, r.updatedAt].map(escapeIndexCell).join(" | ")} |`
    )
    .join("\n");
  return `${header}${body}\n`;
}

const DEPRECATION_HANDOFF_START = "<!-- sa-spec:deprecation-handoff:start -->";
const DEPRECATION_HANDOFF_END = "<!-- sa-spec:deprecation-handoff:end -->";

function buildDeprecatedHandoffSection(langCode, info = {}) {
  const key = normalizeLangKey(langCode);
  const {
    reqId = "",
    reqDirName = "",
    reason = "",
    supersededBy = "",
    apis = [],
    tables = [],
    hasUi = false,
    date = formatLocalDate()
  } = info;
  const apiText = apis.length > 0 ? apis.join(", ") : "-";
  const tableText = tables.length > 0 ? tables.join(", ") : "-";

  const templates = {
    "zh-tw": [
      `## 棄用與程式碼移除交接說明`,
      `- 棄用日期：${date}`,
      `- 棄用原因：${reason || "需求下線／功能移除"}`,
      ...(supersededBy ? [`- 替代需求：\`${supersededBy}\`（請優先閱讀替代需求的 \`handoff.md\` 再執行切換或移除）`] : []),
      `- 原始規格備份位置：\`project/_deprecated/${reqDirName}/\``,
      "",
      "### AI 修改／移除程式碼指引",
      `1. **API 清理範圍**：盤點並移除或停用本需求定義的端點（\`${apiText}\`），同步清理對應 Route、Controller、DTO 與測試。`,
      `2. **DB 變更與資料保護（人工介入強制門檻）**：本需求涉及資料表（\`${tableText}\`）。AI 僅可移除應用程式碼層的存取與查詢，並透過 \`sa-spec map\` 盤點共用與 FK 關聯；**嚴禁 AI 自主執行 \`DROP TABLE\`、\`DROP COLUMN\`、\`TRUNCATE\` 或 \`DELETE\` 等破壞性操作**——所有資料表／欄位移除與資料刪除均必須停止並交由**人工（DBA／負責人）**審核、備份後親自介入執行。`,
      `3. **UI 與前端清理**：${hasUi ? "本需求含前端畫面（見 `uml/wireframe.puml`），請移除對應頁面路由、選單入口、前端元件與 API 呼叫。" : "本需求為無 UI 純後端規格，無需異動前端畫面元件。"}`,
      `4. **相依性與驗收檢查**：搜尋專案內殘留的 \`${reqId}\` 相關引用、排程、Webhook 或權限設定並清理，執行現有測試確保未破壞其他現行功能。`
    ],
    en: [
      `## Deprecation & Code Removal Handoff`,
      `- Deprecated Date: ${date}`,
      `- Reason: ${reason || "Feature retired / removed"}`,
      ...(supersededBy ? [`- Superseded By: \`${supersededBy}\` (read the replacement requirement's \`handoff.md\` before migrating or removing code)`] : []),
      `- Archived Spec Location: \`project/_deprecated/${reqDirName}/\``,
      "",
      "### AI Code Removal & Migration Instructions",
      `1. **API Cleanup**: Locate and remove or disable the endpoints defined by this requirement (\`${apiText}\`), including routes, handlers, DTOs, and endpoint tests.`,
      `2. **DB & Data Safety (Human-in-the-Loop Required)**: Tables referenced here (\`${tableText}\`). AI may only remove application-layer queries/models and check shared/FK references via \`sa-spec map\`; **AI MUST NOT execute \`DROP TABLE\`, \`DROP COLUMN\`, \`TRUNCATE\`, or \`DELETE\`** — any schema drop or data deletion requires explicit **human review, backup, and manual execution**.`,
      `3. **UI Cleanup**: ${hasUi ? "This requirement included frontend UI (see `uml/wireframe.puml`); remove its routes, navigation links, UI components, and client API calls." : "Backend-only requirement (no frontend UI components to remove)."}`,
      `4. **Dependency & Regression Check**: Search the codebase for leftover references to \`${reqId}\`, background jobs, webhooks, or permissions, clean them up, and run the test suite to verify active features remain intact.`
    ],
    "zh-cn": [
      `## 弃用与代码移除交接说明`,
      `- 弃用日期：${date}`,
      `- 弃用原因：${reason || "需求下线／功能移除"}`,
      ...(supersededBy ? [`- 替代需求：\`${supersededBy}\`（请优先阅读替代需求的 \`handoff.md\` 再执行切换或移除）`] : []),
      `- 原始规格备份位置：\`project/_deprecated/${reqDirName}/\``,
      "",
      "### AI 修改／移除代码指引",
      `1. **API 清理范围**：盘点并移除或停用本需求定义的端点（\`${apiText}\`），同步清理对应 Route、Controller、DTO 与测试。`,
      `2. **DB 变更与数据保护（人工介入强制门槛）**：本需求涉及数据表（\`${tableText}\`）。AI 仅可移除应用代码层的访问与查询，并通过 \`sa-spec map\` 盘点共用与 FK 关联；**严禁 AI 自主执行 \`DROP TABLE\`、\`DROP COLUMN\`、\`TRUNCATE\` 或 \`DELETE\` 等破坏性操作**——所有数据表／字段移除与数据删除均必须停止并交由**人工（DBA／负责人）**审核、备份后亲自介入执行。`,
      `3. **UI 与前端清理**：${hasUi ? "本需求包含前端界面（见 `uml/wireframe.puml`），请移除对应页面路由、菜单入口、前端组件与 API 调用。" : "本需求为无 UI 纯后端规格，无需改动前端界面组件。"}`,
      `4. **依赖与验收检查**：搜索项目内残留的 \`${reqId}\` 相关引用、定时任务、Webhook 或权限配置并清理，运行现有测试确保未破坏其他现行功能。`
    ],
    ja: [
      `## 廃止・コード削除ハンドオフ指針`,
      `- 廃止日: ${date}`,
      `- 廃止理由: ${reason || "機能廃止／削除"}`,
      ...(supersededBy ? [`- 代替要件: \`${supersededBy}\`（移行・削除前に代替要件の \`handoff.md\` を先に確認してください）`] : []),
      `- バックアップ仕様パス: \`project/_deprecated/${reqDirName}/\``,
      "",
      "### AI コード修正・削除ガイド",
      `1. **API 削除範囲**: 本要件で定義されたエンドポイント（\`${apiText}\`）のルート・ハンドラ・DTO・テストを削除または無効化してください。`,
      `2. **DB 変更とデータ保護（人間の介入必須）**: 対象テーブル（\`${tableText}\`）。AI はアプリ層の参照・クエリ削除および \`sa-spec map\` での共有・FK 確認のみ実施し、**\`DROP TABLE\`・\`DROP COLUMN\`・\`TRUNCATE\`・\`DELETE\` 等の破壊的操作を AI が自律実行することは厳禁**とします。スキーマ削除やデータ削除は必ず停止し、**人間（DBA・責任者）の承認・バックアップ・手動介入**で実施してください。`,
      `3. **UI 削除**: ${hasUi ? "フロントエンド UI を含む要件です（`uml/wireframe.puml` 参照）。対応する画面ルート・メニュー・コンポーネント・API 呼び出しを削除してください。" : "バックエンド専用要件のため、UI コンポーネントの削除は不要です。"}`,
      `4. **依存関係と回帰テスト**: コードベース内の \`${reqId}\` 関連参照・バッチ・Webhook・権限定義を整理し、既存テストを実行して他機能への影響がないことを確認してください。`
    ],
    ko: [
      `## 폐기 및 코드 제거 인수인계 지침`,
      `- 폐기일: ${date}`,
      `- 폐기 사유: ${reason || "기능 종료 / 제거"}`,
      ...(supersededBy ? [`- 대체 요구사항: \`${supersededBy}\` (전환 또는 제거 전 대체 요구사항의 \`handoff.md\`를 먼저 확인하세요)`] : []),
      `- 원본 사양 백업 위치: \`project/_deprecated/${reqDirName}/\``,
      "",
      "### AI 코드 수정 및 제거 가이드",
      `1. **API 정리 범위**: 본 요구사항에서 정의한 엔드포인트(\`${apiText}\`)의 라우트, 핸들러, DTO 및 테스트를 제거하거나 비활성화하세요.`,
      `2. **DB 변경 및 데이터 보호 (사람 개입 필수)**: 관련 테이블(\`${tableText}\`). AI는 애플리케이션 계층의 조회·모델 코드 제거 및 \`sa-spec map\`을 통한 공유·FK 확인만 수행해야 하며, **AI가 \`DROP TABLE\`, \`DROP COLUMN\`, \`TRUNCATE\`, \`DELETE\` 등 파괴적 작업을 자율 실행하는 것은 엄격히 금지**됩니다. 테이블·컬럼 삭제 및 데이터 삭제는 반드시 중단하고 **담당자(DBA/리드)의 검토·백업 및 직접 개입**으로 처리해야 합니다.`,
      `3. **UI 정리**: ${hasUi ? "프론트엔드 UI가 포함된 요구사항입니다(`uml/wireframe.puml` 참조). 해당 라우트, 메뉴, 컴포넌트 및 API 호출을 제거하세요." : "백엔드 전용 요구사항이므로 제거할 UI 컴포넌트가 없습니다."}`,
      `4. **의존성 및 회귀 검증**: 코드베이스 내 잔여 \`${reqId}\` 참조, 배치 작업, Webhook 또는 권한 설정을 정리하고 테스트를 실행해 활성 기능에 영향이 없는지 검증하세요.`
    ]
  };

  const body = (templates[key] || templates["zh-tw"]).join("\n");
  return `${DEPRECATION_HANDOFF_START}\n${body}\n${DEPRECATION_HANDOFF_END}`;
}

function stripDeprecatedHandoffSection(content) {
  const escapedStart = DEPRECATION_HANDOFF_START.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedEnd = DEPRECATION_HANDOFF_END.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return String(content || "").replace(
    new RegExp(`(?:\\r?\\n)*${escapedStart}[\\s\\S]*?${escapedEnd}(?:\\r?\\n)*`, "g"),
    "\n"
  );
}

function buildSystemSpecMarkdown(langConfig, version) {
  const t = getLangStrings(langConfig.code);
  const sep = getLangColon(langConfig.code);
  const sections = t.systemSections.map((h) => `## ${h}\n${t.tbd}.`).join("\n\n");
  return [
    `# ${t.systemOverviewTitle}`,
    "",
    `- ${t.statusLabel}${sep}${t.draft}`,
    `- ${t.langLabel}${sep}${langConfig.label}`,
    `- ${t.specVersionLabel}${sep}${version}`,
    `- ${t.mergeStrategyLabel}${sep}auto-merge`,
    "",
    sections,
    ""
  ].join("\n");
}

function buildWorkspaceReadmeMarkdown(langCode) {
  const t = getLangStrings(langCode);
  return [
    `# ${t.readmeTitle}`,
    "",
    t.readmeIntro,
    "",
    ...t.readmeDirs.map((d) => `- ${d}`),
    "",
    `## ${t.readmeCmdsTitle}`,
    "",
    ...t.readmeCmds.map((c) => `- ${c}`),
    ""
  ].join("\n");
}

function buildLocalizedReqFileContent(langCode, relType, replacements = {}, options = {}) {
  const t = getLangStrings(langCode);
  const safeReplacements = replacements || {};
  const noUi = Boolean(options && options.noUi);
  const reqId = safeReplacements.REQ_ID || safeReplacements["{{REQ_ID}}"] || "{{REQ_ID}}";
  const reqName = safeReplacements.REQ_NAME || safeReplacements["{{REQ_NAME}}"] || "";

  switch (relType) {
    case "srs.md": {
      const s = t.srsLabels;
      const sep = getLangColon(langCode);
      const heading = reqName ? `# ${reqId} ${reqName} ${t.srsTitlePrefix}` : `# ${reqId} ${t.srsTitlePrefix}`;
      return [
        heading,
        "",
        `- ${t.statusLabel}${sep}${t.pending}`,
        `- ${s.latestVersion}${sep}v0.1`,
        "",
        `## ${s.summary}`,
        `${t.tbd}.`,
        "",
        `## ${s.usersGoals}`,
        `- ${s.users}${sep}${t.tbd}`,
        `- ${s.goals}${sep}${t.tbd}`,
        `- ${s.preconditions}${sep}${t.tbd}`,
        `- ${s.userStoryLine}`,
        "",
        `## ${s.flows}`,
        `- ${s.mainFlow}${sep}${t.tbd}`,
        `- ${s.exceptionFlow}${sep}${t.tbd}`,
        "",
        `## ${s.functionalReqs}`,
        `- ${t.tbd}`,
        "",
        `## ${s.nonFunctionalReqs}`,
        `- ${t.tbd}`,
        "",
        `## ${s.uiSpec}`,
        noUi ? t.noUiText : s.uiRef,
        "",
        `## ${s.acceptance}`,
        `- ${t.tbd}`,
        "",
        `## ${s.openQuestions}`,
        `- ${t.tbd}`,
        "",
        `## ${s.relatedDocs}`,
        "- `uml/sequence.puml`",
        "- `openapi.yaml`",
        "- `db-schema.md`",
        "- `handoff.md`",
        "- `history.md`",
        ""
      ].join("\n");
    }
    case "openapi.yaml": {
      const apiTitle = JSON.stringify(`${reqId}${reqName ? ` ${reqName}` : ""} API`);
      return [
        "openapi: 3.0.3",
        "info:",
        `  title: ${apiTitle}`,
        "  version: 0.1.0",
        "paths: {}",
        ""
      ].join("\n");
    }
    case "db-schema.md": {
      const sep = getLangColon(langCode);
      return [
        `# ${reqId}${reqName ? ` ${reqName}` : ""} ${t.dbTitle}`,
        "",
        `- ${t.statusLabel}${sep}${t.pending}`,
        "",
        ...t.dbSections.flatMap((h) => [`## ${h}`, `${t.tbd}.`, ""]),
        ""
      ]
        .join("\n")
        .trimEnd() + "\n";
    }
    case "handoff.md": {
      const sep = getLangColon(langCode);
      return [
        `# ${reqId}${reqName ? ` ${reqName}` : ""} ${t.handoffTitle}`,
        "",
        `- ${t.statusLabel}${sep}${t.pending}`,
        "",
        ...t.handoffSections.flatMap((h, idx) => {
          if (idx === 0) {
            return [
              `## ${h}`,
              "- `srs.md`",
              "- `uml/sequence.puml`",
              "- `openapi.yaml`",
              "- `db-schema.md`",
              ""
            ];
          }
          if (idx === 7) {
            return [`## ${h}`, noUi ? t.noUiText : t.handoffUiNote, ""];
          }
          return [`## ${h}`, `${t.tbd}.`, ""];
        })
      ]
        .join("\n")
        .trimEnd() + "\n";
    }
    case "history.md":
      return [
        `# ${reqId}${reqName ? ` ${reqName}` : ""} ${t.historyTitle}`,
        "",
        t.historyHeader,
        "|---|---|---|---|---|---|",
        `| v0.1 | ${formatLocalDate()} | ${t.draft} | ${t.tbd} | SRS, UML, OpenAPI, DB | ${t.pending} |`,
        ""
      ].join("\n");
    case "uml/sequence.puml":
    case "uml/main.puml": {
      const umlCopy = getUmlCopy(langCode);
      const displayName = reqName ? ` ${reqName}` : "";
      return [
        "@startuml",
        `title ${reqId}${displayName} - ${umlCopy.mainTitle}`,
        "",
        `actor "${umlCopy.userActor}" as User`,
        `participant "${umlCopy.client}" as Client`,
        `participant "${umlCopy.api}" as API`,
        `database "${umlCopy.db}" as DB`,
        "",
        `User -> Client : ${umlCopy.stepInput}`,
        `Client -> API : ${umlCopy.stepRequest}`,
        `API -> DB : ${umlCopy.stepQuery}`,
        `DB --> API : ${umlCopy.stepDbResult}`,
        `API --> Client : ${umlCopy.stepResponse}`,
        `Client --> User : ${umlCopy.stepRender}`,
        "@enduml",
        ""
      ].join("\n");
    }
    case "uml/wireframe.puml": {
      const umlCopy = getUmlCopy(langCode);
      const displayName = reqName ? ` ${reqName}` : "";
      return [
        "@startsalt",
        "{",
        `  {+ ${reqId}${displayName} - ${umlCopy.wireframeTitle} }`,
        "  ---",
        `  { ${umlCopy.searchLabel} | "                    " | [${umlCopy.searchBtn}] | [${umlCopy.createBtn}] }`,
        "  ---",
        "  {#",
        `    ${umlCopy.colId} | ${umlCopy.colName} | ${umlCopy.colStatus} | ${umlCopy.colAction}`,
        `    001 | ${umlCopy.sampleItem} | ${umlCopy.sampleActive} | [${umlCopy.editBtn}]`,
        "  }",
        "  ---",
        `  { [${umlCopy.cancelBtn}] | [${umlCopy.saveBtn}] }`,
        "}",
        "@endsalt",
        ""
      ].join("\n");
    }
    default:
      return null;
  }
}

const UML_COPY = {
  "zh-tw": {
    mainTitle: "主要互動循序圖",
    userActor: "使用者",
    client: "前端介面",
    api: "後端 API 服務",
    db: "資料庫",
    stepInput: "操作與送出請求",
    stepRequest: "POST /api/v1/resource",
    stepQuery: "寫入 / 查詢資料",
    stepDbResult: "回傳結果",
    stepResponse: "200 OK (JSON Payload)",
    stepRender: "顯示操作結果",
    wireframeTitle: "畫面線框圖",
    searchLabel: "關鍵字",
    searchBtn: "查詢",
    createBtn: "+ 新增",
    colId: "編號",
    colName: "名稱",
    colStatus: "狀態",
    colAction: "操作",
    sampleItem: "範例項目",
    sampleActive: "啟用",
    editBtn: "編輯",
    cancelBtn: "取消",
    saveBtn: "儲存"
  },
  en: {
    mainTitle: "Main Sequence Diagram",
    userActor: "User",
    client: "Frontend UI",
    api: "Backend API Service",
    db: "Database",
    stepInput: "Trigger action and submit",
    stepRequest: "POST /api/v1/resource",
    stepQuery: "Read / write record",
    stepDbResult: "Query result",
    stepResponse: "200 OK (JSON Payload)",
    stepRender: "Render updated state",
    wireframeTitle: "UI Wireframe",
    searchLabel: "Search",
    searchBtn: "Search",
    createBtn: "+ Create",
    colId: "ID",
    colName: "Name",
    colStatus: "Status",
    colAction: "Action",
    sampleItem: "Sample Item",
    sampleActive: "Active",
    editBtn: "Edit",
    cancelBtn: "Cancel",
    saveBtn: "Save"
  },
  "zh-cn": {
    mainTitle: "主要交互时序图",
    userActor: "用户",
    client: "前端界面",
    api: "后端 API 服务",
    db: "数据库",
    stepInput: "操作并提交请求",
    stepRequest: "POST /api/v1/resource",
    stepQuery: "写入 / 查询数据",
    stepDbResult: "返回结果",
    stepResponse: "200 OK (JSON Payload)",
    stepRender: "显示操作结果",
    wireframeTitle: "界面线框图",
    searchLabel: "关键字",
    searchBtn: "查询",
    createBtn: "+ 新增",
    colId: "编号",
    colName: "名称",
    colStatus: "状态",
    colAction: "操作",
    sampleItem: "示例项目",
    sampleActive: "启用",
    editBtn: "编辑",
    cancelBtn: "取消",
    saveBtn: "保存"
  },
  ja: {
    mainTitle: "主要シーケンス図",
    userActor: "ユーザー",
    client: "フロントエンド UI",
    api: "バックエンド API サービス",
    db: "データベース",
    stepInput: "操作・リクエスト送信",
    stepRequest: "POST /api/v1/resource",
    stepQuery: "データの読み書き",
    stepDbResult: "処理結果",
    stepResponse: "200 OK (JSON Payload)",
    stepRender: "画面に結果を表示",
    wireframeTitle: "画面ワイヤーフレーム",
    searchLabel: "検索",
    searchBtn: "検索",
    createBtn: "+ 新規作成",
    colId: "ID",
    colName: "名称",
    colStatus: "ステータス",
    colAction: "操作",
    sampleItem: "サンプル項目",
    sampleActive: "有効",
    editBtn: "編集",
    cancelBtn: "キャンセル",
    saveBtn: "保存"
  },
  ko: {
    mainTitle: "주요 시퀀스 다이어그램",
    userActor: "사용자",
    client: "프론트엔드 UI",
    api: "백엔드 API 서비스",
    db: "데이터베이스",
    stepInput: "작업 수행 및 요청 전송",
    stepRequest: "POST /api/v1/resource",
    stepQuery: "데이터 조회 / 저장",
    stepDbResult: "처리 결과",
    stepResponse: "200 OK (JSON Payload)",
    stepRender: "화면 결과 표시",
    wireframeTitle: "화면 와이어프레임",
    searchLabel: "검색어",
    searchBtn: "조회",
    createBtn: "+ 추가",
    colId: "번호",
    colName: "이름",
    colStatus: "상태",
    colAction: "작업",
    sampleItem: "예시 항목",
    sampleActive: "활성",
    editBtn: "수정",
    cancelBtn: "취소",
    saveBtn: "저장"
  }
};

function getUmlCopy(langCode) {
  return UML_COPY[normalizeLangKey(langCode)] || UML_COPY["zh-tw"];
}

const AGENTS_LOCALIZED = {
  "zh-cn": `# 项目角色

你是一位资深系统分析协作者，负责把需求想法整理成可确认、可归档、可检查的系统分析文档。

# 规范加载方式（OpenSpec CLI 模式）

本项目采用 \`@loviusc/sa-spec\` CLI 内置规范架构，**项目目录内不保留 \`skills/\` 与 \`rules/\` 文件夹**，完整规则与模板均由全局 \`sa-spec\` CLI 动态提供。执行任务前请先运行以下命令：

- \`sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map> [--with-rules] [--json]\`：获取当前工作区上下文与完整分析规范。
- \`sa-spec rules [name|all] [--list] [--json]\`：读取内置补充规则。
- \`sa-spec templates [name] [--lang <code>] [--list] [--json]\`：读取内置规格模板。

# 核心交付物

每个需求归档时固定包含：
- \`srs.md\`：需求规格说明书
- \`uml/\`：UML 图目录（按视角拆分为独立 \`.puml\` 文件，禁止单文件混放多图；涉及 UI 时需产出 \`uml/wireframe.puml\` 的 \`@startsalt\` 线框图）
- \`openapi.yaml\`：OpenAPI 3.0.3 草案
- \`db-schema.md\`：DB Schema 草案
- \`handoff.md\`：开发交接摘要
- \`history.md\`：版本历程

# 指令流程

| 指令 | 简写 | 用途 | 核心规则 |
|---|---|---|---|
| \`spec:init\` | \`sci\` | 初始化 | 运行 \`sa-spec instructions init\` 与 \`sa-spec init --lang zh-CN\`。 |
| \`spec:propose\` | \`scp\` | 提出／修订需求 | 新需求建立并切换 \`feat/<slug>\`（支持 \`--slug <ascii-slug>\`）并在 \`project/<slug>/\` 建立 \`{{REQ_ID}}\` 草案；修改已归档需求（如 \`scp REQ-001 ...\`）时自动运行 \`sa-spec revise --id REQ-xxx\` 建立 \`feat/REQ-xxx-<slug>\` 修订分支（存在 remote 时自动推送并执行风险预检）。 |
| \`spec:analyze\` | \`sca\` | 分析与起草 | 先通过 \`sa-spec impact\` 与 \`riskMap\` 过滤相关需求并检查冲突；有冲突则只列冲突并最多提 3 个待澄清问题；无冲突才产出整套草稿。 |
| \`spec:commit\` | \`scc\` | 确认归档 | 先运行 \`sa-spec instructions commit\` 检查 \`pagesDeploy\`（若为 \`unset\` 则首次询问是否启用 Pages 自动部署并记住选择，已设定者不再重复询问）；运行 \`sa-spec finalize --name <slug> [--pages github\\|gitlab\\|bitbucket\\|none] [--auto-merge \\| --pr \\| --no-merge] [--keep-branch]\`：仅归档已确认版本（修订既有需求保留原 \`REQ-xxx\` 编号），默认自动合并回主分支、推送并删除已合并 feature 分支（若远端主分支受保护推送失败则自动退回保留分支；需走 PR 请加 \`--pr\` 或设 \`合并策略：pr\`）。 |
| \`spec:deprecate\` | \`scd\` | 弃用与备份 | 仅限已定号需求（\`REQ-xxx\`；未定号草稿直接删除不进入备份）。检查 1-hop 依赖并获用户同意后运行 \`sa-spec deprecate --id REQ-xxx [--reason "..."] [--superseded-by REQ-yyy] [--force]\`，移至 \`project/_deprecated/\`（永久保留编号）并在 \`handoff.md\` 注入 AI 移除指引（严禁 AI 自主执行 \`DROP TABLE\` / \`DROP COLUMN\` / \`TRUNCATE\` / \`DELETE\`）。 |
| \`spec:restore\` | \`scr\` | 恢复启用 | 运行 \`sa-spec restore --id REQ-xxx\` 将 \`project/_deprecated/\` 中的需求移回 \`project/\`（保留原编号、清除弃用区块并重置状态为待确认），恢复后建议运行 \`sca\` 检查兼容性。 |
| \`spec:pdf\` | \`spd\` | 导出 PDF | 运行 \`sa-spec pdf <target> [--split] [--online-uml \\| --no-uml-render] [--output <path>]\`。 |
| \`spec:map\` | \`spm\` | 关联风险检查与修正 | 平时在 \`scp\`/\`sca\`/\`scc\` 自动执行；在 AI Chat 输入 \`spm\` 可随时重新检查 \`sa-spec map\`（1-hop/2-hop 影响与风险）并修正不一致，最后运行 \`sa-spec check --strict\` 验证。 |

# 重要限制

- **任务说明与双重检查原则**：AI 做事前必须先向用户说明本次任务目标与范围，列出具体「任务清单（Task Checklist）」并按清单顺序逐项执行；任务完成前必须准备并逐项核对「流程检查清单（Process Checklist）」与「业务检查清单（Business Checklist）」。
- **全项目语言单一纯粹**：所有需求文档（\`srs.md\`、\`uml/\`、\`openapi.yaml\`、\`db-schema.md\`、\`handoff.md\`、\`history.md\`）必须 **100% 使用简体中文**，业界公认英文技术术语（REST API、Webhook、JWT、OAuth 2.0、Payload、Idempotency、Redis 等）保留英文原文。
- 未经用户确认，不得将文档标记为「已审核」或擅自虚构未确认的业务规则。
- **风险门槛 Subagent 审查**：\`sca\`/\`spm\` 时，LOW 或 MEDIUM 风险且关联需求 < 3 个由主对话直接自审（省 Token）；仅当 \`sa-spec map\` 判定 **HIGH 风险**或**关联需求 ≥ 3 个**且环境支持 Subagent 时，派 1 个只读 Subagent 仅针对相关 \`REQ-*\` 与当前草稿做反方挑错。
- **需求弃用与下线备份规范**：未完成定号的草稿（\`project/<slug>/\`）不得移入 \`project/_deprecated/\`（直接删除草稿与分支即可）；仅已定号需求（\`REQ-xxx\`）经 1-hop 依赖检查与用户确认后，可通过 \`sa-spec deprecate --id REQ-xxx [--reason "..."] [--superseded-by REQ-yyy]\` 备份至 \`project/_deprecated/\`（**永久保留 \`REQ-xxx\` 编号不重用**），并在 \`handoff.md\` 写入代码移除／下线交接指引；**严禁 AI 自主执行 \`DROP TABLE\`、\`DROP COLUMN\`、\`TRUNCATE\` 或 \`DELETE\`，涉及表／字段移除与数据删除须交由人工介入执行**（恢复启用使用 \`sa-spec restore --id REQ-xxx\`）。
- Git 提交信息格式：\`docs(REQ-001): 需求名称 - 简短需求说明\`。
`,
  ja: `# プロジェクトでの役割

あなたはシニアシステムアナリスト（System Analysis Collaborator）として、要望やアイデアを確認・アーカイブ・検証可能なシステム分析ドキュメントへ整理する役割を担います。

# 規範の読み込み方法（OpenSpec CLI モード）

本プロジェクトは \`@loviusc/sa-spec\` CLI の組み込み規範アーキテクチャを採用しており、**プロジェクト配下に \`skills/\` や \`rules/\` フォルダは保持しません**。実行前に必ず以下のコマンドで最新コンテキストと規範を取得してください：

- \`sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map> [--with-rules] [--json]\`: 現在のワークスペース状態・ステップ・分析規範を取得します。
- \`sa-spec rules [name|all] [--list] [--json]\`: 組み込み補足ルールを読み込みます。
- \`sa-spec templates [name] [--lang <code>] [--list] [--json]\`: 組み込みテンプレートを読み込みます。

# 必須成果物

各要件のアーカイブには以下を必ず含めます：
- \`srs.md\`: 要件定義書（SRS）
- \`uml/\`: UML 図ディレクトリ（1 ファイル 1 図を厳守し、\`sequence.puml\` 等へ分割。UI がある場合は \`uml/wireframe.puml\` に \`@startsalt\` ワイヤーフレームを作成）
- \`openapi.yaml\`: OpenAPI 3.0.3 ドラフト
- \`db-schema.md\`: DB Schema ドラフト
- \`handoff.md\`: 開発ハンドオフサマリー
- \`history.md\`: 変更履歴

# コマンドフロー

| コマンド | 略称 | 用途 | ルール |
|---|---|---|---|
| \`spec:init\` | \`sci\` | 初期化 | \`sa-spec instructions init\` および \`sa-spec init --lang ja\` を実行。 |
| \`spec:propose\` | \`scp\` | 要件提案／改訂 | 新規要件は \`feat/<slug>\` ブランチを作成・切替（日本語名の場合は \`--slug <ascii-slug>\` 必須）し \`project/<slug>/\` に \`{{REQ_ID}}\` ドラフトを作成。既存要件の修正（例: \`scp REQ-001 ...\`）時は \`sa-spec revise --id REQ-xxx\` で \`feat/REQ-xxx-<slug>\` を作成（remote があれば自動 push ＆リスク事前チェック）。 |
| \`spec:analyze\` | \`sca\` | 分析・起草 | \`sa-spec impact\` と \`riskMap\` で関連要件を絞り込んだ上で競合チェックを実施。競合がある場合は成果物を生成せず最大 3 つの確認質問のみ提示。競合なしの場合のみドラフトを生成。 |
| \`spec:commit\` | \`scc\` | 確定アーカイブ | 先に \`sa-spec instructions commit\` で \`pagesDeploy\` を確認（\`unset\` の場合のみ初回に Pages 自動デプロイ要否を確認して記録、設定済みなら再質問しない）。ユーザー承認済みの版のみ \`sa-spec finalize --name <slug> [--pages github\\|gitlab\\|bitbucket\\|none] [--auto-merge \\| --pr \\| --no-merge] [--keep-branch]\` でアーカイブ（既存要件の改訂は元の \`REQ-xxx\` を維持）。既定で主ブランチへ自動マージ・push し feature ブランチを削除します（主ブランチ保護等で push 失敗時はブランチを保持して退避；PR 運用時は \`--pr\` を指定）。 |
| \`spec:deprecate\` | \`scd\` | 廃止・退避 | 採番済み \`REQ-xxx\` のみ対象（未採番ドラフトは直接削除）。1-hop 依存確認とユーザー承認後に \`sa-spec deprecate --id REQ-xxx [--reason "..."] [--superseded-by REQ-yyy] [--force]\` で \`project/_deprecated/\` へ退避（番号は永久予約、\`handoff.md\` に移行手順を追記、破壊的 DB 操作は人間介入必須）。 |
| \`spec:restore\` | \`scr\` | 復元・再有効化 | \`sa-spec restore --id REQ-xxx\` で \`project/_deprecated/\` から \`project/\` へ復元（番号維持・廃止ブロック除去・承認待ちへ戻し）、復元後は \`sca\` で互換性確認を推奨。 |
| \`spec:pdf\` | \`spd\` | PDF 出力 | \`sa-spec pdf <target> [--split] [--online-uml \\| --no-uml-render] [--output <path>]\` を実行。 |
| \`spec:map\` | \`spm\` | 関連リスク再検証と修正 | 通常は \`scp\`/\`sca\`/\`scc\` で自動実行。AI Chat で \`spm\` を呼ぶと \`sa-spec map\` で 1-hop/2-hop 影響とリスクを再確認・修正し、\`sa-spec check --strict\` で検証します。 |

# 重要な制約

- **タスク説明と二重チェック原則**：AI は作業開始前に必ず今回のタスク目的と範囲を説明し、具体的なタスクチェックリスト（Task Checklist）を提示して順に実行します。完了前には「プロセスチェックリスト（Process Checklist）」と「業務チェックリスト（Business Checklist）」の双方を用意し確認してください。
- **単一言語の徹底**：すべての要件ドキュメント（\`srs.md\`、\`uml/\`、\`openapi.yaml\`、\`db-schema.md\`、\`handoff.md\`、\`history.md\`）は **100% 日本語** で統一し、REST API、Webhook、JWT、OAuth 2.0、Payload、Idempotency、Redis 等の標準技術用語のみ英語表記を維持してください。
- ユーザー確認前に「承認済み（已審核 / Approved）」とマークしたり、未確認の業務ルールを推測で補完したりすることは禁止です。
- **リスク閾値 Subagent レビュー**：\`sca\`/\`spm\` 時、LOW または MEDIUM リスクかつ関連要件 3 件未満はメイン会話で直接レビューし（Token 節約）、\`sa-spec map\` が **HIGH リスク**または**関連要件 3 件以上**と判定した場合のみ（環境対応時）、読み取り専用 Subagent を 1 体だけ関連 \`REQ-*\` とドラフトに絞って派遣してください。
- **要件廃止とバックアップ規範**：未採番ドラフト（\`project/<slug>/\`）は \`project/_deprecated/\` へ移動してはなりません（ブランチごと削除）。採番済み \`REQ-xxx\` のみ 1-hop 依存確認とユーザー承認後に \`sa-spec deprecate --id REQ-xxx [--reason "..."] [--superseded-by REQ-yyy]\` で \`project/_deprecated/\` へ退避し（**番号は永久予約**）、\`handoff.md\` にコード削除・移行手順を追記します。**\`DROP TABLE\`・\`DROP COLUMN\`・\`TRUNCATE\`・\`DELETE\` 等の破壊的 DB 操作は AI の自律実行を厳禁とし、必ず人間の介入で実施してください**（復元は \`sa-spec restore --id REQ-xxx\`）。
- Git コミットメッセージ形式：\`docs(REQ-001): 要件名 - 簡潔な説明\`。
`,
  ko: `# 프로젝트 역할

당신은 시니어 시스템 분석 협업자(System Analysis Collaborator)로서, 요구사항 아이디어를 검토·아카이빙·검증 가능한 시스템 분석 문서로 정리합니다.

# 규범 로드 방식 (OpenSpec CLI 모드)

본 프로젝트는 \`@loviusc/sa-spec\` CLI 내장 규범 아키텍처를 사용하며, **프로젝트 디렉터리에 \`skills/\` 및 \`rules/\` 폴더를 두지 않습니다**. 작업 전 반드시 아래 명령으로 최신 컨텍스트와 규범을 조회하세요:

- \`sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map> [--with-rules] [--json]\`: 현재 워크스페이스 상태, 단계별 절차, 전체 분석 규범을 가져옵니다.
- \`sa-spec rules [name|all] [--list] [--json]\`: 내장 세부 규칙을 조회합니다.
- \`sa-spec templates [name] [--lang <code>] [--list] [--json]\`: 내장 문서 템플릿을 조회합니다.

# 핵심 산출물

각 요구사항 아카이브에는 다음 파일이 포함됩니다:
- \`srs.md\`: 요구사항 명세서 (SRS)
- \`uml/\`: UML 다이어그램 디렉터리 (단일 파일 단일 다이어그램 원칙 엄수, UI 화면이 있을 경우 \`uml/wireframe.puml\`에 \`@startsalt\` 와이어프레임 필수 작성)
- \`openapi.yaml\`: OpenAPI 3.0.3 초안
- \`db-schema.md\`: DB Schema 초안
- \`handoff.md\`: 개발 핸드오프 요약서
- \`history.md\`: 버전 이력

# 명령 워크플로우

| 명령 | 단축어 | 용도 | 규칙 |
|---|---|---|---|
| \`spec:init\` | \`sci\` | 초기화 | \`sa-spec instructions init\` 및 \`sa-spec init --lang ko\` 실행. |
| \`spec:propose\` | \`scp\` | 요구사항 제안／수정 | 신규 요구사항은 \`feat/<slug>\` 브랜치 생성 및 전환(비영문 이름은 \`--slug <ascii-slug>\` 필수) 후 \`project/<slug>/\`에 \`{{REQ_ID}}\` 초안 생성. 기존 요구사항 수정(예: \`scp REQ-001 ...\`) 시 \`sa-spec revise --id REQ-xxx\`로 \`feat/REQ-xxx-<slug>\` 생성(remote 자동 push 및 리스크 사전 점검). |
| \`spec:analyze\` | \`sca\` | 분석 및 초안 작성 | \`sa-spec impact\`와 \`riskMap\`으로 관련 요구사항을 먼저 선별해 충돌 여부를 검사. 충돌 시 초안 생성 없이 최대 3개의 확인 질문만 제시. 충돌이 없을 때만 전체 초안 작성. |
| \`spec:commit\` | \`scc\` | 확정 아카이브 | 먼저 \`sa-spec instructions commit\`으로 \`pagesDeploy\`를 확인(\`unset\`일 때만 최초 1회 Pages 자동 배포 여부를 묻고 기록, 설정 완료 시 재질문 금지). 사용자 승인 버전에 한해 \`sa-spec finalize --name <slug> [--pages github\\|gitlab\\|bitbucket\\|none] [--auto-merge \\| --pr \\| --no-merge] [--keep-branch]\`로 아카이브(기존 요구사항 수정은 기존 \`REQ-xxx\` 유지). 기본값으로 메인 브랜치에 자동 병합·push 후 feature 브랜치를 삭제하며, 메인 브랜치 보호로 push 실패 시 브랜치를 유지합니다(PR 모드는 \`--pr\` 지정). |
| \`spec:deprecate\` | \`scd\` | 폐기·백업 | 확정된 \`REQ-xxx\` 전용(미확정 초안은 직접 삭제). 1-hop 의존성 확인 및 사용자 승인 후 \`sa-spec deprecate --id REQ-xxx [--reason "..."] [--superseded-by REQ-yyy] [--force]\`로 \`project/_deprecated/\`에 백업(번호 영구 보존, \`handoff.md\`에 제거 가이드 기록, 파괴적 DB 작업은 사람 개입 필수). |
| \`spec:restore\` | \`scr\` | 복구·재활성화 | \`sa-spec restore --id REQ-xxx\`로 \`project/_deprecated/\`의 요구사항을 \`project/\`로 복구(기존 ID 유지·폐기 블록 제거·확인 대기로 재설정)하며, 복구 후 \`sca\`로 호환성 점검을 권장합니다. |
| \`spec:pdf\` | \`spd\` | PDF 내보내기 | \`sa-spec pdf <target> [--split] [--online-uml \\| --no-uml-render] [--output <path>]\` 실행. |
| \`spec:map\` | \`spm\` | 연관·리스크 재점검 및 수정 | 평소 \`scp\`/\`sca\`/\`scc\`에서 자동 실행되며, AI Chat에서 \`spm\` 호출 시 \`sa-spec map\`으로 1-hop/2-hop 영향과 리스크를 재점검·수정한 뒤 \`sa-spec check --strict\`로 검증합니다. |

# 주요 제한 사항

- **작업 설명 및 이중 체크리스트 원칙**: AI는 작업 시작 전에 반드시 이번 작업의 목표와 범위를 설명하고, 구체적인 작업 체크리스트(Task Checklist)를 제시한 뒤 순서대로 수행해야 합니다. 완료 전에는 **프로세스 체크리스트(Process Checklist)**와 **비즈니스 체크리스트(Business Checklist)**를 각각 준비해 검증해야 합니다.
- **단일 언어 일관성**: 모든 요구사항 문서(\`srs.md\`, \`uml/\`, \`openapi.yaml\`, \`db-schema.md\`, \`handoff.md\`, \`history.md\`)는 **100% 한국어**로 작성하며, REST API, Webhook, JWT, OAuth 2.0, Payload, Idempotency, Redis 등 표준 기술 용어만 영문 원어를 유지합니다.
- 사용자 승인 없이 문서를 승인됨 상태로 표시하거나 미확인 비즈니스 규칙을 임의로 가정하지 마세요.
- **리스크 임계값 Subagent 리뷰**: \`sca\`/\`spm\` 시 LOW 또는 MEDIUM 리스크이며 연관 요구사항이 3개 미만인 경우 메인 대화에서 직접 점검하고(토큰 절약), \`sa-spec map\`이 **HIGH 리스크** 또는 **연관 요구사항 3개 이상**으로 판정한 경우에만(환경 지원 시) 읽기 전용 Subagent 1개를 관련 \`REQ-*\`와 초안으로 범위를 제한해 투입하세요.
- **요구사항 폐기 및 백업 규범**: 미확정 초안(\`project/<slug>/\`)은 \`project/_deprecated/\`로 이동할 수 없으며(브랜치/초안 직접 삭제), 확정된 \`REQ-xxx\`만 1-hop 의존성 확인 및 사용자 승인 후 \`sa-spec deprecate --id REQ-xxx [--reason "..."] [--superseded-by REQ-yyy]\`로 \`project/_deprecated/\`에 백업합니다(**번호 영구 보존**). 이때 \`handoff.md\`에 코드 제거·전환 가이드를 자동 기록하며, **\`DROP TABLE\`, \`DROP COLUMN\`, \`TRUNCATE\`, \`DELETE\` 등 파괴적 DB 작업은 AI 자율 실행을 금지하고 반드시 사람 개입으로 처리**합니다(복구는 \`sa-spec restore --id REQ-xxx\`).
- Git 커밋 메시지 형식: \`docs(REQ-001): 요구사항 이름 - 간략한 설명\`.
`
};

function buildLocalizedAgentsMarkdown(langCode, templatesDir) {
  const key = normalizeLangKey(langCode);
  const resolvedTemplatesDir = templatesDir || path.join(__dirname, "..", "templates");
  if (key === "en") {
    const enPath = path.join(resolvedTemplatesDir, "AGENTS.en.md");
    if (fs.existsSync(enPath)) {
      return fs.readFileSync(enPath, "utf8");
    }
    return [
      "# Role",
      "",
      "You are a senior system analysis collaborator responsible for turning requirement ideas into verifiable, archivable, and auditable engineering specifications.",
      "",
      "## Specification Loading",
      "- `sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map> [--with-rules] [--json]`",
      "- `sa-spec rules [name|all] [--list] [--json]`",
      "- `sa-spec templates [name] [--lang <code>] [--list] [--json]`",
      ""
    ].join("\n");
  }
  if (AGENTS_LOCALIZED[key]) {
    return AGENTS_LOCALIZED[key];
  }
  const twPath = path.join(resolvedTemplatesDir, "AGENTS.md");
  if (fs.existsSync(twPath)) {
    return fs.readFileSync(twPath, "utf8");
  }
  return AGENTS_LOCALIZED["zh-cn"];
}

function extractSrsMetadata(srsContent) {
  const content = String(srsContent || "");
  const status = extractStatusFromContent(content);
  let title = "";

  const headingMatch = content.match(/^#\s+(.+)$/m);
  if (headingMatch) {
    let rawHeading = headingMatch[1].trim();
    rawHeading = rawHeading
      .replace(
        /^(?:需求規格|需求规格|要件定義書?|要件仕様書?|요구사항\s*명세서?|Software Requirements Specification(?:\s*\(SRS\))?|SRS)\s*[：:]\s*/i,
        ""
      )
      .replace(/^\[?\s*(?:REQ-\d+|\{\{REQ_ID\}\})\s*\]?\s*(?:[：:\-–—]\s*)?/i, "")
      .replace(/(?:^|\s+)(?:SRS|需求規格|需求规格|要件定義書?|요구사항\s*명세서?)$/i, "")
      .trim();
    if (rawHeading && !/^\{\{.+\}\}$/.test(rawHeading)) {
      title = rawHeading;
    }
  }

  let description = "";
  const summaryMatch = content.match(
    /^##\s+(?:[\d.]+\s+)?(?:摘要|Summary|概要|요약)(?=$|[\s：:（(])[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/im
  );
  if (summaryMatch) {
    const lines = summaryMatch[1].split(/\r?\n/);
    for (const rawLine of lines) {
      let line = rawLine.trim();
      if (!line || line.startsWith("<!--") || line.startsWith("---")) continue;
      line = line.replace(/^[-*>]\s+/, "").replace(/^\|+\s*/, "").replace(/\s*\|+$/, "").trim();
      if (!line || /^[\s|:\-]+$/.test(line)) continue;
      if (
        /^(?:\{\{.+\}\}|[(（<\[]?(?:TBD|TODO|尚未填寫|待補充|待补充|未記入|未定|미정|작성 전|請填寫|请填写)[)）>\]]?)[.。]?$/i.test(
          line
        )
      ) {
        continue;
      }
      description = line.replace(/\s+/g, " ");
      if (description.length > 80) {
        description = `${description.slice(0, 77)}...`;
      }
      break;
    }
  }

  let externalRef = "";
  const firstSectionIdx = content.search(/^##\s+/m);
  const headerSlice = (firstSectionIdx >= 0 ? content.slice(0, firstSectionIdx) : content).replace(
    /^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1\s*$/gm,
    ""
  );
  const refMatch = headerSlice.match(
    /^(?:[-*>]\s*)?(?:\*\*)?(?:(外部單號|外部連結|外部编号|外部链接|外部チケット|외부\s*티켓|External\s*(?:Ref|Link|Ticket|Issue)|Tracking\s*(?:URL|Link|ID))|(Jira|Trello|Linear|GitHub(?:\s*Issue)?))(?:\*\*)?\s*[：:]\*{0,2}\s*(.+)$/im
  );
  if (refMatch) {
    const rawRef = refMatch[3].replace(/\s*\|+\s*$/, "").replace(/^[`*]+|[`*]+$/g, "").trim();
    if (
      rawRef &&
      !/^(?:\{\{.+\}\}|-|無|无|なし|없음|none|n\/a|tbd|todo|尚未填寫|待補充|待补充|未記入|未定|미정|請填寫|请填写)[。.]?$/i.test(
        rawRef
      )
    ) {
      const mdLinks = rawRef.match(/\[[^\]]+\]\(https?:\/\/(?:[^()\s]|\([^()\s]*\))+\)/gi);
      if (mdLinks && mdLinks.length > 0) {
        externalRef = mdLinks.join(", ");
      } else {
        const bareUrls = rawRef.match(/https?:\/\/(?:[^()\s>]|(?:\([^()\s>]*\)))+/gi);
        if (bareUrls && bareUrls.length > 0) {
          externalRef = bareUrls.map((u) => u.replace(/[,.。;]+$/, "")).join(", ");
        } else if (refMatch[1]) {
          externalRef = rawRef;
        } else if (/^(?:`?[A-Z][A-Z0-9_]*-\d+`?|`?#\d+`?)(?:\s*,\s*(?:`?[A-Z][A-Z0-9_]*-\d+`?|`?#\d+`?))*$/.test(rawRef)) {
          externalRef = rawRef.replace(/`/g, "");
        }
      }
    }
  }

  return { title, description, status, externalRef };
}

const REFS_COPY = {
  "zh-tw": {
    title: "關聯對照表（Table / API ↔ 功能）",
    subtitle: "> 由 `sa-spec` 自動生成與維護（僅含現行需求與草稿；已棄用需求請見 `project/_deprecated/refs.md`）。請勿手動編輯。",
    tableSection: "DB Table → 功能關聯",
    tableHeaders: ["Table", "關聯需求", "外鍵參照 (FK)", "共享狀態"],
    apiSection: "API Endpoint → 功能關聯",
    apiHeaders: ["API Endpoint", "關聯需求"],
    reqSection: "功能 (REQ-*) → Table / API 總覽",
    reqHeaders: ["需求編號", "標題", "狀態", "涉及 Tables", "涉及 APIs", "直接關聯 (1-hop)"],
    sharedBadge: "共用",
    singleBadge: "獨佔",
    none: "（無資料）",
    depTitle: "已棄用需求關聯與原因對照表",
    depSubtitle: "> 由 `sa-spec` 自動生成與維護，記錄已棄用需求的 Table / API 關聯、棄用日期與原因。請勿手動編輯。",
    depReqSection: "已棄用需求總覽（含日期與原因）",
    depReqHeaders: ["需求編號", "標題", "棄用日期", "棄用原因", "替代需求", "涉及 Tables", "涉及 APIs"],
    depTableSection: "DB Table → 已棄用歷史需求",
    depTableHeaders: ["Table", "已棄用需求（日期 / 原因）"]
  },
  en: {
    title: "Reference Map (Table / API ↔ Requirements)",
    subtitle: "> Auto-generated and maintained by `sa-spec` (active requirements & drafts only; see `project/_deprecated/refs.md` for retired specs). Do not edit manually.",
    tableSection: "DB Table → Requirements",
    tableHeaders: ["Table", "Requirements", "Foreign Keys (FK)", "Sharing"],
    apiSection: "API Endpoint → Requirements",
    apiHeaders: ["API Endpoint", "Requirements"],
    reqSection: "Requirement (REQ-*) → Table / API Overview",
    reqHeaders: ["ID", "Title", "Status", "Tables", "APIs", "Direct Neighbors (1-hop)"],
    sharedBadge: "Shared",
    singleBadge: "Dedicated",
    none: "(none)",
    depTitle: "Deprecated Requirements Reference & Audit Log",
    depSubtitle: "> Auto-generated by `sa-spec`, tracking Tables, APIs, retirement dates, and reasons for deprecated requirements. Do not edit manually.",
    depReqSection: "Deprecated Requirements (Date & Reason)",
    depReqHeaders: ["ID", "Title", "Deprecated Date", "Reason", "Superseded By", "Tables", "APIs"],
    depTableSection: "DB Table → Deprecated Requirements",
    depTableHeaders: ["Table", "Deprecated Requirements (Date / Reason)"]
  },
  "zh-cn": {
    title: "关联对照表（Table / API ↔ 功能）",
    subtitle: "> 由 `sa-spec` 自动生成与维护（仅含现行需求与草稿；已弃用需求请见 `project/_deprecated/refs.md`）。请勿手动编辑。",
    tableSection: "DB Table → 功能关联",
    tableHeaders: ["Table", "关联需求", "外键参照 (FK)", "共享状态"],
    apiSection: "API Endpoint → 功能关联",
    apiHeaders: ["API Endpoint", "关联需求"],
    reqSection: "功能 (REQ-*) → Table / API 总览",
    reqHeaders: ["需求编号", "标题", "状态", "涉及 Tables", "涉及 APIs", "直接关联 (1-hop)"],
    sharedBadge: "共用",
    singleBadge: "独占",
    none: "（无数据）",
    depTitle: "已弃用需求关联与原因对照表",
    depSubtitle: "> 由 `sa-spec` 自动生成与维护，记录已弃用需求的 Table / API 关联、弃用日期与原因。请勿手动编辑。",
    depReqSection: "已弃用需求总览（含日期与原因）",
    depReqHeaders: ["需求编号", "标题", "弃用日期", "弃用原因", "替代需求", "涉及 Tables", "涉及 APIs"],
    depTableSection: "DB Table → 已弃用历史需求",
    depTableHeaders: ["Table", "已弃用需求（日期 / 原因）"]
  },
  ja: {
    title: "参照マップ（Table / API ↔ 要件）",
    subtitle: "> `sa-spec` により自動生成されます（現行要件・ドラフトのみ；廃止要件は `project/_deprecated/refs.md` を参照）。手動編集不可。",
    tableSection: "DB Table → 要件マッピング",
    tableHeaders: ["Table", "関連要件", "外部キー (FK)", "共有状態"],
    apiSection: "API Endpoint → 要件マッピング",
    apiHeaders: ["API Endpoint", "関連要件"],
    reqSection: "要件 (REQ-*) → Table / API 一覧",
    reqHeaders: ["ID", "タイトル", "ステータス", "Tables", "APIs", "直接関連 (1-hop)"],
    sharedBadge: "共有",
    singleBadge: "単独",
    none: "（なし）",
    depTitle: "廃止要件参照・理由一覧",
    depSubtitle: "> `sa-spec` により自動生成され、廃止要件の Table / API 関連・廃止日・理由を記録します。手動編集不可。",
    depReqSection: "廃止要件一覧（廃止日・理由）",
    depReqHeaders: ["ID", "タイトル", "廃止日", "廃止理由", "代替要件", "Tables", "APIs"],
    depTableSection: "DB Table → 廃止要件履歴",
    depTableHeaders: ["Table", "廃止要件（廃止日 / 理由）"]
  },
  ko: {
    title: "참조 매핑표 (Table / API ↔ 요구사항)",
    subtitle: "> `sa-spec`에 의해 자동 생성·유지됩니다(활성 요구사항 및 초안만 포함; 폐기된 요구사항은 `project/_deprecated/refs.md` 참조). 수동 편집 금지.",
    tableSection: "DB Table → 요구사항 매핑",
    tableHeaders: ["Table", "연관 요구사항", "외래 키 (FK)", "공유 상태"],
    apiSection: "API Endpoint → 요구사항 매핑",
    apiHeaders: ["API Endpoint", "연관 요구사항"],
    reqSection: "요구사항 (REQ-*) → Table / API 개요",
    reqHeaders: ["번호", "제목", "상태", "Tables", "APIs", "직접 연관 (1-hop)"],
    sharedBadge: "공유",
    singleBadge: "단독",
    none: "(없음)",
    depTitle: "폐기 요구사항 참조 및 사유 매핑표",
    depSubtitle: "> `sa-spec`에 의해 자동 생성되며 폐기된 요구사항의 Table / API 연관, 폐기일 및 사유를 기록합니다. 수동 편집 금지.",
    depReqSection: "폐기 요구사항 개요 (폐기일 및 사유)",
    depReqHeaders: ["번호", "제목", "폐기일", "폐기 사유", "대체 요구사항", "Tables", "APIs"],
    depTableSection: "DB Table → 폐기 요구사항 이력",
    depTableHeaders: ["Table", "폐기 요구사항 (폐기일 / 사유)"]
  }
};

function renderMarkdownTable(headers, rows, emptyText) {
  const headerLine = `| ${headers.join(" | ")} |\n|${headers.map(() => "---").join("|")}|`;
  if (!rows || rows.length === 0) {
    return `${headerLine}\n| ${[emptyText, ...headers.slice(1).map(() => "-")].map(escapeIndexCell).join(" | ")} |\n`;
  }
  const body = rows.map((cols) => `| ${cols.map(escapeIndexCell).join(" | ")} |`).join("\n");
  return `${headerLine}\n${body}\n`;
}

function buildRefsMarkdown(langCode, riskMap = { requirements: [] }) {
  const key = normalizeLangKey(langCode);
  const c = REFS_COPY[key] || REFS_COPY["zh-tw"];
  const reqs = Array.isArray(riskMap.requirements) ? riskMap.requirements : [];

  // 1. Table -> Requirements + FKs referencing this table
  const reqLink = (r, targetFile = "srs.md") => {
    const label = r.isDraft ? `${r.dir} (draft)` : r.id;
    return `[${escapeIndexCell(label)}](./${encodeURI(r.dir)}/${targetFile})`;
  };
  const reqByKey = new Map();
  for (const r of reqs) {
    if (r.id) reqByKey.set(r.id.toUpperCase(), r);
    if (r.dir) reqByKey.set(r.dir.toUpperCase(), r);
  }
  const tableCanonical = new Map();
  const tableToReqs = new Map();
  const tableToFkFrom = new Map();
  for (const r of reqs) {
    for (const tbl of r.tables || []) {
      const k = tbl.toLowerCase();
      if (!tableCanonical.has(k)) tableCanonical.set(k, tbl);
      if (!tableToReqs.has(k)) tableToReqs.set(k, new Set());
      tableToReqs.get(k).add(reqLink(r, "db-schema.md"));
    }
    for (const fk of r.foreignKeys || []) {
      const k = fk.toLowerCase();
      if (!tableCanonical.has(k)) tableCanonical.set(k, fk);
      if (!tableToFkFrom.has(k)) tableToFkFrom.set(k, new Set());
      tableToFkFrom.get(k).add(reqLink(r, "db-schema.md"));
    }
  }
  const tableRows = Array.from(tableCanonical.keys())
    .sort()
    .map((k) => {
      const tblName = tableCanonical.get(k);
      const owners = Array.from(tableToReqs.get(k) || []).sort();
      const fkFrom = Array.from(tableToFkFrom.get(k) || []).sort();
      const sharedLabel = owners.length > 1 ? `${c.sharedBadge} (${owners.length})` : owners.length === 1 ? c.singleBadge : "-";
      return [
        `\`${tblName}\``,
        owners.join(", ") || "-",
        fkFrom.length > 0 ? `← ${fkFrom.join(", ")}` : "-",
        sharedLabel
      ];
    });

  // 2. API -> Requirements
  const normalizeRefApiEndpoint = (raw) => {
    const s = String(raw || "").trim().replace(/\s+/g, " ");
    if (!s) return "";
    const parts = s.split(" ");
    const hasMethod = parts.length >= 2 && /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE)$/i.test(parts[0]);
    const method = hasMethod ? parts[0].toUpperCase() : "";
    const rawPath = hasMethod ? parts.slice(1).join(" ") : s;
    const segments = rawPath.replace(/\/+/g, "/").replace(/\/+$/, "").split("/");
    const normPath =
      segments
        .map((seg) => (/^\{[^}]+\}$/.test(seg) || /^:[A-Za-z_][A-Za-z0-9_]*$/.test(seg) ? "{*}" : seg))
        .join("/") || "/";
    return method ? `${method} ${normPath}` : normPath;
  };
  const apiToReqs = new Map();
  for (const r of reqs) {
    for (const api of r.apis || []) {
      const canonicalApi = normalizeRefApiEndpoint(api);
      if (!canonicalApi) continue;
      if (!apiToReqs.has(canonicalApi)) apiToReqs.set(canonicalApi, new Set());
      apiToReqs.get(canonicalApi).add(reqLink(r, "openapi.yaml"));
    }
  }
  const apiRows = Array.from(apiToReqs.keys())
    .sort()
    .map((api) => [`\`${api}\``, Array.from(apiToReqs.get(api)).sort().join(", ")]);

  // 3. Requirement -> Tables / APIs / 1-hop
  const formatNeighborLink = (rawNeighbor) => {
    const key = String(rawNeighbor || "").trim().toUpperCase();
    const matched = reqByKey.get(key);
    return matched ? `[${escapeIndexCell(rawNeighbor)}](./${encodeURI(matched.dir)}/srs.md)` : rawNeighbor;
  };
  const reqRows = [...reqs]
    .sort((a, b) => a.dir.localeCompare(b.dir))
    .map((r) => [
      r.isDraft ? r.dir : r.id,
      `[${escapeIndexCell(r.title || r.dir)}](./${encodeURI(r.dir)}/srs.md)`,
      r.status || "-",
      (r.tables || []).map((t) => `\`${t}\``).join(", ") || "-",
      (r.apis || []).map((a) => `\`${a}\``).join(", ") || "-",
      (r.directNeighbors || []).map(formatNeighborLink).join(", ") || "-"
    ]);

  return [
    `# ${c.title}`,
    "",
    c.subtitle,
    "",
    `## ${c.tableSection}`,
    "",
    renderMarkdownTable(c.tableHeaders, tableRows, c.none).trimEnd(),
    "",
    `## ${c.apiSection}`,
    "",
    renderMarkdownTable(c.apiHeaders, apiRows, c.none).trimEnd(),
    "",
    `## ${c.reqSection}`,
    "",
    renderMarkdownTable(c.reqHeaders, reqRows, c.none).trimEnd(),
    ""
  ].join("\n");
}

function extractDeprecationMeta(handoffText = "", historyText = "") {
  let date = "";
  let reason = "";
  let supersededBy = "";

  const hText = String(handoffText || "");
  const startIdx = hText.indexOf(DEPRECATION_HANDOFF_START);
  const endIdx = startIdx >= 0 ? hText.indexOf(DEPRECATION_HANDOFF_END, startIdx) : -1;
  const targetHText =
    startIdx >= 0 && endIdx > startIdx
      ? hText.slice(startIdx + DEPRECATION_HANDOFF_START.length, endIdx)
      : hText;

  const dateMatch = targetHText.match(
    /^[-*]\s*(?:\*\*)?(?:棄用日期|Deprecated Date|弃用日期|廃止日|폐기일)(?:\*\*)?\s*[：:]\s*(?:\*\*)?\s*(.+)$/im
  );
  if (dateMatch) date = dateMatch[1].trim();

  const reasonMatch = targetHText.match(
    /^[-*]\s*(?:\*\*)?(?:棄用原因|Reason|弃用原因|廃止理由|폐기 사유)(?:\*\*)?\s*[：:]\s*(?:\*\*)?\s*(.+)$/im
  );
  if (reasonMatch) reason = reasonMatch[1].trim();

  const supMatch = targetHText.match(
    /^[-*]\s*(?:\*\*)?(?:替代需求|Superseded By|替代需求|代替要件|대체 요구사항)(?:\*\*)?\s*[：:]\s*(?:\*\*)?\s*`?(REQ-\d+)`?/im
  );
  if (supMatch) supersededBy = supMatch[1].toUpperCase();

  // Fallback to history.md deprecation row if handoff block was absent
  if (!date || !reason) {
    const histLines = String(historyText || "").split(/\r?\n/);
    for (let i = histLines.length - 1; i >= 0; i--) {
      const line = histLines[i].trim();
      if (!line.startsWith("|")) continue;
      if (/(?:棄用下線|Deprecated|弃用下线|廃止|폐기됨)/i.test(line)) {
        const cols = splitIndexCells(line);
        if (!date && cols[1]) date = cols[1];
        if (!reason && cols[3]) reason = cols[3];
        if (!supersededBy) {
          const m = line.match(/Superseded by\s+(REQ-\d+)/i);
          if (m) supersededBy = m[1].toUpperCase();
        }
        break;
      }
    }
  }

  return { date: date || "-", reason: reason || "-", supersededBy: supersededBy || "-" };
}

function buildDeprecatedRefsMarkdown(langCode, deprecatedItems = []) {
  const key = normalizeLangKey(langCode);
  const c = REFS_COPY[key] || REFS_COPY["zh-tw"];

  const sorted = [...deprecatedItems].sort((a, b) => (a.num || 0) - (b.num || 0));
  const reqRows = sorted.map((it) => [
    it.id,
    `[${escapeIndexCell(it.title || it.dir)}](./${encodeURI(it.dir)}/srs.md)`,
    it.date || "-",
    it.reason || "-",
    it.supersededBy || "-",
    (it.tables || []).map((t) => `\`${t}\``).join(", ") || "-",
    (it.apis || []).map((a) => `\`${a}\``).join(", ") || "-"
  ]);

  const tableCanonical = new Map();
  const tableToDeps = new Map();
  for (const it of sorted) {
    for (const tbl of it.tables || []) {
      const k = tbl.toLowerCase();
      if (!tableCanonical.has(k)) tableCanonical.set(k, tbl);
      if (!tableToDeps.has(k)) tableToDeps.set(k, []);
      tableToDeps.get(k).push(`${it.id} (${it.date || "-"}: ${it.reason || "-"})`);
    }
  }
  const tableRows = Array.from(tableCanonical.keys())
    .sort()
    .map((k) => [`\`${tableCanonical.get(k)}\``, tableToDeps.get(k).join("；")]);

  return [
    `# ${c.depTitle}`,
    "",
    c.depSubtitle,
    "",
    `## ${c.depReqSection}`,
    "",
    renderMarkdownTable(c.depReqHeaders, reqRows, c.none).trimEnd(),
    "",
    `## ${c.depTableSection}`,
    "",
    renderMarkdownTable(c.depTableHeaders, tableRows, c.none).trimEnd(),
    ""
  ].join("\n");
}

const MASTER_SCHEMA_COPY = {
  "zh-tw": {
    title: "Master DB Schema（現行系統資料表快照）",
    subtitle: "> 由 `sa-spec` 依 `REQ-*` 編號順序自動彙整（僅含現行需求與草稿；已棄用需求不納入）。請勿手動編輯。",
    summarySection: "現行資料表總覽",
    summaryHeaders: ["Table", "欄位數", "演化來源 (REQ-*)", "最後更新"],
    detailSection: "各資料表最新欄位定義 (As-Is Snapshot)",
    colHeaders: ["欄位", "型別", "Nullable", "約束", "說明", "演化來源"],
    sourceLabel: "演化來源",
    noColumns: "（此表尚未定義具體欄位明細表，僅見於標題／CREATE 宣告）",
    none: "（尚無現行資料表定義）"
  },
  en: {
    title: "Master DB Schema (As-Is System Snapshot)",
    subtitle: "> Auto-merged chronologically by `sa-spec` across active `REQ-*` and drafts (excludes `_deprecated`). Do not edit manually.",
    summarySection: "Active Tables Summary",
    summaryHeaders: ["Table", "Columns", "Sources (REQ-*)", "Last Updated By"],
    detailSection: "Latest Column Definitions (As-Is Snapshot)",
    colHeaders: ["Column", "Type", "Nullable", "Constraints", "Description", "Source"],
    sourceLabel: "Sources",
    noColumns: "(No column table parsed yet; table declared via heading only)",
    none: "(No active tables defined yet)"
  },
  "zh-cn": {
    title: "Master DB Schema（现行系统数据表快照）",
    subtitle: "> 由 `sa-spec` 按 `REQ-*` 编号顺序自动汇总（仅含现行需求与草稿；已弃用需求不纳入）。请勿手动编辑。",
    summarySection: "现行数据表总览",
    summaryHeaders: ["Table", "字段数", "演化来源 (REQ-*)", "最后更新"],
    detailSection: "各数据表最新字段定义 (As-Is Snapshot)",
    colHeaders: ["字段", "类型", "Nullable", "约束", "说明", "演化来源"],
    sourceLabel: "演化来源",
    noColumns: "（此表尚未定义具体字段明细表，仅见于标题／CREATE 声明）",
    none: "（尚无现行数据表定义）"
  },
  ja: {
    title: "Master DB Schema（現行テーブルスナップショット）",
    subtitle: "> `sa-spec` により現行 `REQ-*` 順で自動統合（廃止要件は除外）。手動編集不可。",
    summarySection: "現行テーブル一覧",
    summaryHeaders: ["Table", "カラム数", "変更履歴 (REQ-*)", "最終更新"],
    detailSection: "最新カラム定義 (As-Is Snapshot)",
    colHeaders: ["カラム名", "型", "Nullable", "制約", "説明", "変更元"],
    sourceLabel: "変更履歴",
    noColumns: "（カラム定義表は未記載、テーブル見出しのみ）",
    none: "（現行テーブル定義なし）"
  },
  ko: {
    title: "Master DB Schema (현행 테이블 스냅샷)",
    subtitle: "> `sa-spec`가 활성 `REQ-*` 순서로 자동 통합한 스냅샷입니다(폐기 요구사항 제외). 수동 편집 금지.",
    summarySection: "현행 테이블 요약",
    summaryHeaders: ["Table", "컬럼 수", "변경 출처 (REQ-*)", "최종 수정"],
    detailSection: "최신 컬럼 정의 (As-Is Snapshot)",
    colHeaders: ["컬럼", "타입", "Nullable", "제약", "설명", "출처"],
    sourceLabel: "변경 출처",
    noColumns: "(컬럼 상세 표 미작성, 테이블 선언만 존재)",
    none: "(정의된 활성 테이블 없음)"
  }
};

function buildMasterSchemaMarkdown(langCode, masterTables = []) {
  const key = normalizeLangKey(langCode);
  const c = MASTER_SCHEMA_COPY[key] || MASTER_SCHEMA_COPY["zh-tw"];
  const tables = Array.isArray(masterTables) ? masterTables : [];

  const summaryRows = tables.map((t) => [
    `\`${t.table}\``,
    String(t.columns.length),
    t.sources.join(" → ") || "-",
    t.lastUpdatedBy || "-"
  ]);

  const sections = [
    `# ${c.title}`,
    "",
    c.subtitle,
    "",
    `## ${c.summarySection}`,
    "",
    renderMarkdownTable(c.summaryHeaders, summaryRows, c.none).trimEnd(),
    "",
    `## ${c.detailSection}`,
    ""
  ];

  if (tables.length === 0) {
    sections.push(c.none, "");
  } else {
    for (const t of tables) {
      sections.push(`### \`${t.table}\``, "");
      sections.push(`- ${c.sourceLabel}: ${t.sources.join(" → ") || "-"}`, "");
      if (t.columns.length === 0) {
        sections.push(c.noColumns, "");
      } else {
        const colRows = t.columns.map((col) => {
          const origin =
            col.updatedBy && col.updatedBy !== col.createdBy
              ? `${col.createdBy} → ${col.updatedBy}`
              : col.createdBy || "-";
          return [
            `\`${col.name}\``,
            `\`${col.type || "-"}\``,
            col.nullable || "-",
            col.constraints || "-",
            col.description || "-",
            origin
          ];
        });
        sections.push(renderMarkdownTable(c.colHeaders, colRows, c.noColumns).trimEnd(), "");
      }
    }
  }

  return `${sections.join("\n").trimEnd()}\n`;
}

module.exports = {
  SUPPORTED_LANGS,
  PENDING_STATUS_RE,
  APPROVED_STATUS_RE,
  DEPRECATED_STATUS_RE,
  formatLocalDate,
  normalizeLangKey,
  getLangStrings,
  detectProjectLanguage,
  extractStatusFromContent,
  extractSpecVersion,
  extractMergeStrategy,
  extractPagesDeploy,
  stampSpecVersionInContent,
  stampPagesDeployInContent,
  escapeIndexCell,
  splitIndexCells,
  parseIndexRows,
  buildIndexMarkdown,
  buildMasterSchemaMarkdown,
  buildRefsMarkdown,
  extractDeprecationMeta,
  buildDeprecatedRefsMarkdown,
  buildDeprecatedHandoffSection,
  stripDeprecatedHandoffSection,
  buildSystemSpecMarkdown,
  buildWorkspaceReadmeMarkdown,
  buildLocalizedReqFileContent,
  buildLocalizedAgentsMarkdown,
  extractSrsMetadata
};
