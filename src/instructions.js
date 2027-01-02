const fs = require("fs");
const path = require("path");
const {
  SUPPORTED_LANGS,
  normalizeLangKey,
  detectProjectLanguage,
  extractStatusFromContent,
  extractSpecVersion,
  extractMergeStrategy,
  extractPagesDeploy,
  parseIndexRows,
  buildIndexMarkdown,
  buildSystemSpecMarkdown,
  buildWorkspaceReadmeMarkdown,
  buildLocalizedReqFileContent,
  buildLocalizedAgentsMarkdown
} = require("./i18n");
const {
  isGitWorkingTree,
  getCurrentBranch,
  detectMainBranch,
  getDefaultRemote
} = require("./git");
const { isDraftSpecDir, isExistingDir, isExistingFile, buildImpactIndex } = require("./validator");
const { buildRiskMap, formatRiskMapMarkdownSummary } = require("./map");

const STAGE_ALIASES = {
  init: "init",
  sci: "init",
  "spec:init": "init",
  propose: "propose",
  scp: "propose",
  "spec:propose": "propose",
  analyze: "analyze",
  sca: "analyze",
  "spec:analyze": "analyze",
  commit: "commit",
  scc: "commit",
  "spec:commit": "commit",
  pdf: "pdf",
  spd: "pdf",
  "spec:pdf": "pdf",
  map: "map",
  spm: "map",
  "spec:map": "map",
  deprecate: "deprecate",
  scd: "deprecate",
  "spec:deprecate": "deprecate",
  restore: "restore",
  scr: "restore",
  "spec:restore": "restore"
};

const EXECUTION_PROTOCOL = [
  "做事前先說明任務：開始任何動作前，先向使用者簡要說明本次任務目標、範圍與預期產出。",
  "建立並依任務清單工作：列出可追蹤的任務清單（Task Checklist），嚴格依照清單順序逐項執行並回報完成進度。",
  "完成前準備雙重檢查清單：結案或請求確認前，必須分別核對「流程上檢查清單（Process Checklist）」與「業務上檢查清單（Business Checklist）」。"
];

const STAGE_CONFIG = {
  init: {
    stage: "init",
    command: "spec:init (sci)",
    summary: "初始化系統分析專案結構、鎖定主要語言並檢查 Git 狀態。",
    recommendedRules: ["system-spec", "file-style"],
    recommendedTemplates: ["system-spec", "index"],
    steps: [
      "載入 AGENTS.md 與 sa-spec CLI 內建規範（無須在專案中建立 skills/ 或 rules/）。",
      "檢查主要語言：若使用者尚未指定，主動詢問選擇 zh-TW、en、zh-CN、ja、ko 之一（禁止自行預設），並寫入 project/system-spec.md。",
      "確認 project/index.md 與 project/system-spec.md 存在（尚未建立時可執行 sa-spec init --lang <code>）。",
      "檢查 Git 狀態：未安裝時提醒但不中斷；未初始化時執行 git init；已是 Git repo 時僅回報狀態。"
    ],
    tasks: [
      "說明本次初始化任務目標與將建立的專案檔案清單",
      "確認專案主要語言（未指定時先詢問使用者選擇 5 種語系之一）",
      "檢查並初始化 Git repository 與遠端設定狀態",
      "執行 sa-spec init --lang <code> 建立根目錄與 project/ 基礎結構",
      "核對流程與業務檢查清單後回報初始化結果"
    ],
    processChecklist: [
      "已確認 Git 狀態（未安裝已提醒、未初始化已執行 git init、已初始化無重複操作）",
      "已確認 AGENTS.md、project/index.md、project/system-spec.md 皆為一般檔案且版本與 CLI 一致",
      "專案內未殘留舊版 skills/ 或 rules/ 目錄",
      "已執行 sa-spec doctor / sa-spec check 確認基礎結構通過"
    ],
    businessChecklist: [
      "專案主要語言已由使用者明確選定（zh-TW / en / zh-CN / ja / ko），未擅自預設",
      "project/system-spec.md 已正確記錄語言設定與初始合併策略",
      "專有名詞與專案定位符合使用者預期，未填入未確認的業務背景"
    ]
  },
  propose: {
    stage: "propose",
    command: "spec:propose (scp)",
    summary: "建立需求 feature 分支並產出延遲定號（{{REQ_ID}}）草稿目錄。",
    recommendedRules: ["spec", "simplicity", "file-style"],
    recommendedTemplates: ["srs", "handoff", "history", "openapi", "db-schema"],
    steps: [
      "選配 MCP／外部票券：若使用者提供外部票券單號或網址（如 Jira / Trello / Linear / GitHub Issue），環境有對應 MCP 工具時先讀取內容作為提案輸入與分支命名依據；不論是否啟用 MCP，皆將來源以 Markdown 連結記於 srs.md 檔頭（例如 - 外部單號：[PROJ-123](URL) 或 - External Ref: [PROJ-123](URL)，以便 index.md 與 PDF 皆可點擊）；未提供則直接略過。",
      "新需求：依需求英文短名建立並切換至專屬 feature 分支（feat/<name>）；若已在 feature branch 則沿用（若需求標題為中文，需提供英文 --slug）。",
      "既有需求修改（scc 後再次修訂）：執行 sa-spec revise --id REQ-xxx 建立並切換至 feat/REQ-xxx-<slug> 新分支，直接針對既有 project/REQ-xxx-<slug>/ 修訂（保留原 REQ-xxx 編號，不另建新資料夾）。",
      "鐵律：若有設定 Git remote，立即將新建分支執行 git push -u <remote> <branch>；推送失敗僅回報認證或網路問題。",
      "新需求執行 sa-spec new --name <name> [--slug <ascii-slug>] [--no-ui] 建立 project/<slug>/ 草稿目錄（內部使用 {{REQ_ID}} 佔位）；整理摘要、目標、初步流程與最多 3 個高影響待確認事項。"
    ],
    tasks: [
      "說明本次提案任務目標、需求範圍與將建立／檢出的分支",
      "新需求：執行 sa-spec new --name <name> [--slug <ascii-slug>] --branch [--no-ui] 建立 feat/<slug>（含遠端推送）、{{REQ_ID}} 草稿與風險預檢；既有修訂：執行 sa-spec revise --id REQ-xxx 從最新主分支建立 feat/REQ-xxx-<slug> 並重設待確認狀態",
      "檢視自動輸出之關聯與風險檢查結果（必要時搭配 sa-spec map --focus）",
      "整理需求摘要、初步流程與最多 3 個待確認問題",
      "核對流程與業務檢查清單後請使用者確認方向"
    ],
    processChecklist: [
      "新需求已切換至專屬 feat/<slug> 分支，或既有修訂已從最新主分支切出 feat/REQ-xxx-<slug>，若有 remote 已推送",
      "新需求草稿建於 project/<slug>/ 且統一使用 {{REQ_ID}} 佔位；既有修訂僅修改目標 project/REQ-xxx-<slug>/ 並保留原編號",
      "未修改 project/index.md 正式序號，亦未更動任何未授權的既有 REQ-* 目錄",
      "產出文件 100% 使用鎖定專案語言（技術術語保留原生英文）"
    ],
    businessChecklist: [
      "需求目標、核心使用者/角色與預期範圍描述清晰",
      "待確認問題控制在 3 個以內，聚焦權限、資料、API/DB 或驗收邊界",
      "未自行幻想或補寫未經使用者確認的業務規則與系統行為"
    ]
  },
  analyze: {
    stage: "analyze",
    command: "spec:analyze (sca)",
    summary: "全面檢查既有需求衝突，無衝突才產出 SRS、UML、OpenAPI、DB Schema 與 Handoff 草稿。",
    recommendedRules: [
      "spec",
      "simplicity",
      "uml-style",
      "wireframe",
      "db-table",
      "estimation",
      "system-spec",
      "file-style",
      "history",
      "review"
    ],
    recommendedTemplates: ["srs", "openapi", "db-schema", "handoff", "history", "uml-sequence", "uml-wireframe"],
    steps: [
      "先確認已同步主分支最新規格（如有 remote 先執行 git fetch），避免多人平行開發漏檢衝突。",
      "優先檢視 project/refs.md（Table / API ↔ 功能雙向對照表）、project/master-schema.md（現行資料表欄位快照）與下方「跨需求輕量影響索引 (impactIndex)」過濾出 API Paths、DB Tables 重疊或領域相關的 REQ-* 目錄，再讀取這些相關需求與 project/index.md、project/system-spec.md 進行語意衝突分析（避免無差別全量讀取；歷史棄用原因與日期可查閱 project/_deprecated/refs.md）。",
      "若發現衝突：列出衝突需求編號與檔案、原因、影響範圍及最多 3 個待釐清問題，立即停止產出設計文件且不修改既有需求。",
      "若無衝突：以鎖定語言產出 SRS、uml/*.puml（每檔單一 @start...@end；涉及 UI 必產出 PlantUML Salt uml/wireframe.puml；純後端在 handoff.md 標註「無 UI 介面需求」）、OpenAPI YAML、DB Schema、Handoff 草稿、system-spec 更新建議與未修改其他需求聲明；此階段不可直接寫入 project/system-spec.md。",
      "若為棄用既有已定號需求：未定號草稿（project/<slug>/）不得進入 _deprecated/，應直接刪除草稿/分支；僅已定號 REQ-xxx 可透過 sa-spec deprecate --id REQ-xxx 移至 project/_deprecated/（ID 永久保留不重用），並於 handoff.md 自動/人工補齊「棄用與程式移除／遷移指引」（嚴禁 AI 自主執行 DROP TABLE / DROP COLUMN / TRUNCATE / DELETE，凡涉及資料表或欄位移除與資料刪除皆須交由人工介入審核與執行）。",
      "風險門檻 Subagent 審查：若 riskMap 判定為 LOW 或 MEDIUM 風險且關聯需求 < 3 個，由主對話依雙重 Checklists 自行審查即可（0 額外 Token）；僅當 riskMap 判定為 HIGH 風險或關聯需求 >= 3 個且執行環境支援 Subagent 時，派 1 個唯讀審查 Subagent 只讀相關 REQ-* 與本次草稿做反方挑錯（查語意衝突、遺漏例外流程、權限漏洞與契約不一致）。"
    ],
    tasks: [
      "說明本次分析任務目標、檢視對象與預期交付文件",
      "同步遠端/主分支最新規格，並先用 impactIndex（sa-spec impact）過濾相關 REQ-* 與 system-spec.md 檢查語意衝突",
      "確認無衝突後，依序起草 srs.md、uml/*.puml、openapi.yaml、db-schema.md、handoff.md 與 history.md",
      "整理 project/system-spec.md 更新建議（僅提出建議，不直接寫入）",
      "核對流程與業務檢查清單後提交草稿供使用者審核"
    ],
    processChecklist: [
      "已先同步主分支/遠端，並透過 impactIndex 過濾相關 REQ-* 完成衝突檢查（若曾有衝突則已先停止並釐清）",
      "uml/ 嚴格遵守單檔單圖（每檔僅一組 @start...@end）；含 UI 者已產出 uml/wireframe.puml，純後端已於 handoff.md 標註無 UI",
      "未直接修改 project/system-spec.md 與其他 REQ-* 目錄，且文件未擅自標示「已審核」",
      "handoff.md 完整包含必要章節且僅整理已存在之規格契約，全文件 100% 符合鎖定語言"
    ],
    businessChecklist: [
      "需求目標、主要流程、例外流程與失敗情境完整無缺漏",
      "角色權限、資料存取邊界與狀態轉換邏輯前後一致",
      "SRS、UML、OpenAPI (request/response/狀態碼) 與 DB Schema (欄位/型別/關聯/約束) 四方契約一致",
      "驗收條件具體可測試，未確認規則已明確列為待確認事項而非擅自假設",
      "無過度設計（YAGNI）：未為未來假設預留抽象層、猜測性欄位或擅自引入未確認基礎設施"
    ]
  },
  commit: {
    stage: "commit",
    command: "spec:commit (scc)",
    summary: "僅對使用者明確確認的無衝突版本定號歸檔、更新索引與系統規格，並依合併策略提交與推送。",
    recommendedRules: ["history", "system-spec", "review", "estimation", "file-style"],
    recommendedTemplates: ["history", "index", "system-spec"],
    steps: [
      "先確認已獲使用者明確同意後，才可將 srs.md / handoff.md / db-schema.md 狀態改為「已審核」，並依確認內容更新 project/system-spec.md、補齊 handoff.md 11 項必要章節與 history.md（未經確認不可標示「已審核」）。",
      "檢查目前工作區的 Pages 自動部署設定（context.systemSpec.pagesDeploy）：若為 \"unset\"（尚未詢問過），在執行 finalize 前先詢問使用者是否要啟用 Pages 自動部署（github / gitlab / bitbucket / none），並透過 sa-spec finalize --pages <choice> 寫入 project/system-spec.md 與產生對應 CI workflow；若已有設定（含 none）則直接沿用，不再重複詢問。",
      "於定號合併前執行 sa-spec check --strict 通過前置品質閘門（交付物齊全、單檔單圖、契約一致、已審核無待補充 / TBD）。",
      "執行 sa-spec finalize --name <slug-or-REQ-xxx>：若有 Git remote 先推分支並 fetch --prune 遠端狀態；新需求自動向主分支（main/master 與遠端主分支）查詢最新可用序號定號 REQ-xxx 並替換 {{REQ_ID}}，既有 REQ-xxx 修訂則自動保留原編號，同時更新 project/index.md 與既有 mindmap.puml。",
      "預設 auto-merge 模式會在工作區乾淨後自動建立 commit、切回主分支合併、推送主分支至 remote，並自動刪除本機與遠端 feature 分支（若遠端主分支受保護推送失敗，則自動退回並保留 feature 分支改走 PR；若需強制 PR 模式可加 --pr / --no-merge 或設 合併策略：pr）。",
      "選配 MCP 串接：finalize 會自動將 srs.md 檔頭的外部連結同步至 project/index.md（無須手動編輯 index.md）；歸檔完成後，若該需求有記錄外部票券且環境有對應 MCP 工具，詢問或依使用者指示將 handoff.md 摘要與狀態回寫至該票券（並區分已合併主分支或待 PR 合併）；無則直接略過。"
    ],
    tasks: [
      "說明本次歸檔任務目標、確認版本狀態與預期 Git 操作",
      "確認使用者已同意後，更新文件為已審核並寫入已確認的 project/system-spec.md、handoff.md 與 history.md",
      "檢查 context.systemSpec.pagesDeploy：若為 unset，歸檔前詢問使用者是否啟用 Pages 自動部署（github / gitlab / bitbucket / none）並透過 --pages 寫入記憶；若已設定則沿用不再重複詢問",
      "先執行 sa-spec check --strict 通過歸檔前檢查（確保無缺漏與未補充佔位）",
      "執行 sa-spec finalize --name <slug-or-REQ-xxx> [--pages <provider>] 完成 remote 同步、REQ-xxx 定號、提交與自動合併／清理分支",
      "最後再次執行 sa-spec check --strict 驗證歸檔與索引同步，並核對雙重檢查清單後回報結果"
    ],
    processChecklist: [
      "已先推 feature 分支並 fetch 遠端，由主分支最新序號定號，無 {{REQ_ID}} 殘留",
      "sa-spec check --strict 通過（交付物完整、單檔單圖、序號唯一、index.md 同步）",
      "commit 僅包含本次歸檔相關檔案，訊息符合 docs(REQ-xxx): 名稱 - 說明 格式",
      "已依合併策略完成 auto-merge/push 或推送 feature 分支等待 PR",
      "Pages 自動部署設定（pagesDeploy）已於初次歸檔前確認並記錄於 project/system-spec.md（已設定者未重複詢問）"
    ],
    businessChecklist: [
      "歸檔內容為使用者明確確認的最終版本（未經確認未標示為「已審核」）",
      "project/system-spec.md 與 history.md 已準確反映本次確認的系統變更與決策",
      "handoff.md 已清楚載明開發入口、限制與驗收標準，未夾帶未確認假設"
    ]
  },
  pdf: {
    stage: "pdf",
    command: "spec:pdf (spd)",
    summary: "將單一 Markdown 或整個需求資料夾匯出為 PDF（支援 PlantUML 圖表轉繪與分頁合併）。",
    recommendedRules: ["file-style"],
    recommendedTemplates: [],
    steps: [
      "轉換單檔 Markdown：執行 sa-spec pdf <file.md> [--output <path.pdf>]。",
      "整包合併匯出單一需求：執行 sa-spec pdf REQ-001（或需求目錄 slug）。",
      "拆分為多份獨立 PDF：加上 --split；批次匯出全部需求：執行 sa-spec pdf --all [--split]。"
    ],
    tasks: [
      "說明本次 PDF 匯出目標（單檔、整包需求或全專案）與輸出選項",
      "確認 PlantUML 隱私渲染模式（預設離線/本機或指定 --online-uml / --no-uml-render）",
      "執行 sa-spec pdf 指令產生 PDF 檔案",
      "核對流程與業務檢查清單後回報輸出路徑"
    ],
    processChecklist: [
      "指令參數未混用互斥選項（--split/--all 未與 --output 並用）",
      "未在未授權情況下將 .puml 傳送至公開 PlantUML 伺服器",
      "PDF 產生成功且輸出檔案存在於預期路徑"
    ],
    businessChecklist: [
      "匯出的文件為使用者指定的正確需求版本（草稿或已定號 REQ-xxx）",
      "整包合併內容與圖表章節齊全，可作為對外或跨團隊審閱交付物"
    ]
  },
  map: {
    stage: "map",
    command: "spec:map (spm)",
    summary: "自動或在 AI Chat 重新檢查全專案關聯與風險心智圖，並針對高風險或契約不一致處進行修正。",
    recommendedRules: ["spec", "review", "db-table"],
    recommendedTemplates: ["srs", "openapi", "db-schema", "handoff"],
    steps: [
      "執行 sa-spec map --json（若使用者指定特定需求、資料表或 API，加上 --focus <target>）取得最新 1-hop 直接影響、2-hop 連鎖爆炸半徑與紅/黃/綠風險評級。",
      "視需要產生視覺化輸出：執行 sa-spec map --puml（產生 project/mindmap.puml）或 sa-spec map --html（產生互動式 project/risk-map.html）。",
      "檢視高/中風險原因（共用 API、共用資料表、外鍵相依、2-hop 波及），比對相關需求的 srs.md、openapi.yaml、db-schema.md 與 handoff.md；若屬 HIGH 風險或關聯需求 >= 3 個且環境支援 Subagent，可派 1 個唯讀審查 Subagent 只讀相關節點做交叉挑錯，修正後執行 sa-spec check --strict 驗證。"
    ],
    tasks: [
      "說明本次關聯與風險檢查範圍（全專案或特定 --focus 目標）",
      "執行 sa-spec map [--focus <target>] --json 重新計算 1-hop / 2-hop 影響與風險",
      "核對高/中風險原因與跨需求契約一致性，必要時修正規格或補齊依賴",
      "執行 sa-spec check --strict 驗證修正結果並核對雙重檢查清單"
    ],
    processChecklist: [
      "已取得最新 sa-spec map 計算結果（未憑記憶猜測關聯）",
      "若僅查閱或修正單一需求分支，未誤改其他未授權 REQ-* 目錄",
      "修正後已執行 sa-spec check --strict 通過驗證"
    ],
    businessChecklist: [
      "所有 HIGH / MEDIUM 風險原因（共用 API、共用 Table、FK、2-hop 波及）皆已評估或納入修正",
      "上下游依賴需求的 API 契約、DB 欄位與驗收條件保持一致"
    ]
  },
  deprecate: {
    stage: "deprecate",
    command: "spec:deprecate (scd)",
    summary: "棄用並備份已定號需求至 project/_deprecated/（永久保留 REQ-xxx 編號、產出 AI 程式移除／遷移指引，未定號草稿直接刪除不進入備份）。",
    recommendedRules: ["spec", "review", "db-table", "history"],
    recommendedTemplates: ["handoff", "history", "index"],
    steps: [
      "確認目標為已定號需求（project/REQ-xxx-*）；若為未定號草稿（project/<slug>/），嚴禁移入 _deprecated/，應提醒使用者並直接刪除草稿目錄與 feature 分支。",
      "執行 sa-spec map --focus REQ-xxx --json 檢查 1-hop 直接依賴方；若仍有其他現行需求共用資料表或引用該需求，先向使用者說明影響範圍並確認是否已修訂依賴方或確定一併下線（必要時加 --force）。",
      "獲使用者明確同意後，執行 sa-spec deprecate --id REQ-xxx [--reason \"...\"] [--superseded-by REQ-yyy] [--force]：自動將狀態更新為「已棄用」、注入 AI 程式移除／遷移指引至 handoff.md、移至 project/_deprecated/、更新雙索引並建立 commit 與合併。",
      "嚴格提醒：handoff.md 中的 DB 清理僅限移除程式碼層存取與盤點關聯；凡涉及 DROP TABLE、DROP COLUMN、TRUNCATE 或 DELETE 等破壞性操作，嚴禁 AI 自主執行，必須交由人工審核與介入處理。",
      "選配 MCP 串接：棄用完成後，若該需求有記錄外部票券且環境有對應 MCP 工具，提醒或協助在該票券補上棄用說明；無則直接略過。"
    ],
    tasks: [
      "說明本次棄用目標、影響範圍（1-hop 依賴）與預期備份路徑",
      "確認目標為已定號 REQ-xxx（非未定號草稿）並檢查 1-hop 依賴與替代需求",
      "取得使用者確認後執行 sa-spec deprecate 完成備份、handoff 注入、雙索引更新與合併",
      "執行 sa-spec check --strict 驗證結構與索引同步，並核對雙重檢查清單"
    ],
    processChecklist: [
      "未將未定號草稿移入 project/_deprecated/；已定號 REQ-xxx 編號永久保留未重用",
      "已檢查 1-hop 依賴並獲使用者明確同意後才執行 deprecate",
      "sa-spec check --strict 通過，project/index.md 與 project/_deprecated/index.md 皆同步"
    ],
    businessChecklist: [
      "棄用原因與替代需求（--superseded-by）清楚明確，handoff.md 已包含 API／UI／相依性下線指引",
      "已明確標註 DROP TABLE / DROP COLUMN / TRUNCATE / DELETE 嚴禁 AI 自主執行、須人工介入"
    ]
  },
  restore: {
    stage: "restore",
    command: "spec:restore (scr)",
    summary: "將 project/_deprecated/ 中的已棄用需求恢復啟用回 project/（保留原 REQ-xxx 編號、清除棄用區塊並重設狀態為待確認）。",
    recommendedRules: ["spec", "review", "history"],
    recommendedTemplates: ["handoff", "history", "index"],
    steps: [
      "確認目標存在於 project/_deprecated/REQ-xxx-*，並向使用者說明將恢復該需求至現行規格目錄（狀態將重設為待確認，需再經過 sca 與 scc 確認）。",
      "執行 sa-spec restore --id REQ-xxx：將目錄移回 project/、移除 handoff.md 的棄用交接區塊、將狀態重設為「待確認」、寫入 history.md 恢復紀錄並重建雙索引與自動合併。",
      "恢復啟用後，建議執行 spec:analyze (sca) 檢查該需求與目前現行需求的最新 API / DB 相容性與衝突，確認無誤後再透過 spec:commit (scc) 重新審核歸檔。",
      "選配 MCP 串接：恢復啟用完成後，若該需求有記錄外部票券且環境有對應 MCP 工具，提醒或協助在該票券補上已恢復啟用之說明；無則直接略過。"
    ],
    tasks: [
      "說明本次恢復啟用目標（project/_deprecated/REQ-xxx-*）與預期結果",
      "執行 sa-spec restore --id REQ-xxx 完成搬移、狀態重設與雙索引更新",
      "執行 sa-spec check --strict 驗證，並建議後續以 sca 檢查最新相容性"
    ],
    processChecklist: [
      "已保留原 REQ-xxx 編號並從 project/_deprecated/ 移回 project/",
      "handoff.md 棄用區塊已清除、狀態已重設為待確認且 history.md 已記錄",
      "sa-spec check --strict 通過，雙索引已同步更新"
    ],
    businessChecklist: [
      "已提醒使用者恢復後需透過 sca 確認與現行系統 API / DB 規格是否仍有衝突"
    ]
  }
};

const TEMPLATE_DEFINITIONS = [
  { name: "AGENTS", path: "AGENTS.md", description: "專案根目錄 AI 入口規範" },
  { name: "readme", path: "readme.md", description: "使用者規格專案說明檔" },
  { name: "index", path: path.join("project", "index.md"), description: "需求清單總索引" },
  { name: "system-spec", path: path.join("project", "system-spec.md"), description: "系統總體規格書範本" },
  { name: "srs", path: path.join("project", "req", "srs.md"), description: "需求規格書 (SRS) 範本" },
  { name: "openapi", path: path.join("project", "req", "openapi.yaml"), description: "OpenAPI 3.x 契約範本" },
  { name: "db-schema", path: path.join("project", "req", "db-schema.md"), description: "DB Schema 範本" },
  { name: "handoff", path: path.join("project", "req", "handoff.md"), description: "AI 開發交接摘要範本" },
  { name: "history", path: path.join("project", "req", "history.md"), description: "需求版本歷程範本" },
  { name: "uml-sequence", path: path.join("project", "req", "uml", "sequence.puml"), description: "PlantUML 循序圖範本" },
  { name: "uml-wireframe", path: path.join("project", "req", "uml", "wireframe.puml"), description: "PlantUML Salt UI 線框圖範本" }
];

function readTemplateFile(templatesDir, relativePath) {
  return fs.readFileSync(path.join(templatesDir, relativePath), "utf8");
}

function getPositionalArgs(args, valueFlags = []) {
  const result = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (valueFlags.includes(arg)) {
      i += 1;
      continue;
    }
    if (!arg.startsWith("-")) {
      result.push(arg);
    }
  }
  return result;
}

function getOption(args, flag) {
  const eqPrefix = `${flag}=`;
  const eqArg = args.find((arg) => arg.startsWith(eqPrefix));
  if (eqArg !== undefined) {
    const value = eqArg.slice(eqPrefix.length);
    if (!value) {
      throw new Error(`參數 ${flag} 缺少設定值。`);
    }
    return value;
  }

  const index = args.indexOf(flag);
  if (index < 0) {
    return null;
  }
  const next = args[index + 1];
  if (!next || next.startsWith("-")) {
    throw new Error(`參數 ${flag} 缺少設定值。`);
  }
  return next;
}

function stripFrontmatter(content) {
  return content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "").trim();
}

function listRuleEntries(templatesDir) {
  const rulesDir = path.join(templatesDir, "rules");
  if (!fs.existsSync(rulesDir)) return [];
  return fs
    .readdirSync(rulesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => {
      const name = entry.name.replace(/\.md$/i, "");
      const relPath = path.join("rules", entry.name);
      const content = readTemplateFile(templatesDir, relPath);
      const headingMatch = content.match(/^#\s+(.+)$/m);
      return {
        name,
        file: entry.name,
        path: relPath,
        title: headingMatch ? headingMatch[1].trim() : name,
        source: "builtin"
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function listProjectRuleEntries(cwd) {
  if (!cwd) return [];
  const customRulesDir = path.join(cwd, ".sa-spec", "rules");
  if (!isExistingDir(customRulesDir)) return [];
  return fs
    .readdirSync(customRulesDir, { withFileTypes: true })
    .filter((entry) => entry.name.toLowerCase().endsWith(".md") && isExistingFile(path.join(customRulesDir, entry.name)))
    .map((entry) => {
      const name = entry.name.replace(/\.md$/i, "");
      const absPath = path.join(customRulesDir, entry.name);
      const content = fs.readFileSync(absPath, "utf8");
      const headingMatch = content.match(/^#\s+(.+)$/m);
      return {
        name,
        file: entry.name,
        path: `.sa-spec/rules/${entry.name}`,
        absPath,
        title: headingMatch ? headingMatch[1].trim() : name,
        source: "project"
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function listMergedRuleEntries(cwd, templatesDir) {
  const builtin = listRuleEntries(templatesDir);
  const project = listProjectRuleEntries(cwd);
  const byName = new Map(builtin.map((r) => [r.name.toLowerCase(), { ...r }]));
  for (const pr of project) {
    const key = pr.name.toLowerCase();
    if (byName.has(key)) {
      const existing = byName.get(key);
      existing.source = "builtin+project";
      existing.projectPath = pr.path;
      existing.projectAbsPath = pr.absPath;
      existing.projectTitle = pr.title;
    } else {
      byName.set(key, pr);
    }
  }
  return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function readMergedRuleContent(entry, templatesDir) {
  if (entry.source === "project") {
    return fs.readFileSync(entry.absPath, "utf8").trim();
  }
  const builtinContent = readTemplateFile(templatesDir, entry.path).trim();
  if (entry.source === "builtin+project" && entry.projectAbsPath && isExistingFile(entry.projectAbsPath)) {
    const ext = fs.readFileSync(entry.projectAbsPath, "utf8").trim();
    if (ext) {
      return `${builtinContent}\n\n---\n\n### 專案擴充規則 (${entry.projectPath})\n\n${ext}`;
    }
  }
  return builtinContent;
}

function listTemplateEntries(templatesDir) {
  return TEMPLATE_DEFINITIONS.filter((def) => fs.existsSync(path.join(templatesDir, def.path))).map((def) => ({
    name: def.name,
    path: def.path.replace(/\\/g, "/"),
    description: def.description
  }));
}

function collectWorkspaceContext(cwd, isSourceRepoFlag, packageVersion) {
  const systemSpecPath = path.join(cwd, "project", "system-spec.md");
  const indexPath = path.join(cwd, "project", "index.md");
  const agentsPath = path.join(cwd, "AGENTS.md");
  const projectDir = path.join(cwd, "project");

  let systemSpecStatus = null;
  let recordedSpecVersion = null;
  let mergeStrategy = "auto-merge";
  let pagesDeploy = "unset";
  if (isExistingFile(systemSpecPath)) {
    const content = fs.readFileSync(systemSpecPath, "utf8");
    systemSpecStatus = extractStatusFromContent(content) || "未標示";
    recordedSpecVersion = extractSpecVersion(content);
    mergeStrategy = extractMergeStrategy(content);
    pagesDeploy = extractPagesDeploy(content);
  }

  const requirements = isExistingFile(indexPath)
    ? parseIndexRows(fs.readFileSync(indexPath, "utf8"))
    : [];

  const deprecatedDir = path.join(projectDir, "_deprecated");
  const deprecatedIndexPath = path.join(deprecatedDir, "index.md");
  const deprecated = isExistingFile(deprecatedIndexPath)
    ? parseIndexRows(fs.readFileSync(deprecatedIndexPath, "utf8"))
    : isExistingDir(deprecatedDir)
      ? fs
          .readdirSync(deprecatedDir, { withFileTypes: true })
          .filter((e) => e.isDirectory() && /^REQ-\d+/i.test(e.name))
          .map((e) => ({ id: (e.name.match(/^(REQ-\d+)/i) || ["", e.name])[1].toUpperCase(), title: e.name }))
      : [];

  const drafts = [];
  if (isExistingDir(projectDir)) {
    for (const entry of fs.readdirSync(projectDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (isDraftSpecDir(path.join(projectDir, entry.name), entry.name)) {
        drafts.push(entry.name);
      }
    }
    drafts.sort();
  }

  const gitInside = isGitWorkingTree(cwd);
  const hasSkills = !isSourceRepoFlag && isExistingDir(path.join(cwd, "skills"));
  const hasRules = !isSourceRepoFlag && isExistingDir(path.join(cwd, "rules"));
  const customRules = listProjectRuleEntries(cwd).map((r) => r.name);

  return {
    cwd,
    isSourceRepo: isSourceRepoFlag,
    cliVersion: packageVersion,
    initialized: isExistingFile(agentsPath) && isExistingFile(indexPath) && isExistingFile(systemSpecPath),
    language: detectProjectLanguage(cwd),
    git: {
      isGitRepo: gitInside,
      branch: gitInside ? getCurrentBranch(cwd) : null,
      mainBranch: gitInside ? detectMainBranch(cwd) : null,
      remote: gitInside ? getDefaultRemote(cwd) : null
    },
    systemSpec: {
      exists: isExistingFile(systemSpecPath),
      status: systemSpecStatus,
      specVersion: recordedSpecVersion,
      versionMatch: !recordedSpecVersion || recordedSpecVersion === packageVersion,
      mergeStrategy,
      pagesDeploy
    },
    requirements: {
      count: requirements.length,
      items: requirements
    },
    deprecated: {
      count: deprecated.length,
      items: deprecated
    },
    drafts,
    customRules,
    legacyFiles: {
      hasSkills,
      hasRules
    }
  };
}

function formatContextLines(context) {
  const lines = [
    `- 工作目錄: ${context.cwd}`,
    `- 專案初始化: ${context.initialized ? "已初始化" : "尚未完整初始化"}`,
    `- 鎖定語言: ${context.language.label} (${context.language.code})`,
    `- 套件版本: CLI ${context.cliVersion}${
      context.systemSpec.specVersion
        ? ` / 專案記錄 ${context.systemSpec.specVersion}${context.systemSpec.versionMatch ? "" : " (版本不一致!)"}`
        : ""
    }`,
    `- 合併策略: ${context.systemSpec.mergeStrategy}`,
    `- Pages 自動部署: ${context.systemSpec.pagesDeploy === "unset" ? "尚未設定（scc 前請詢問使用者，決定後記住不再重複詢問）" : context.systemSpec.pagesDeploy}`,
    `- Git 狀態: ${
      context.git.isGitRepo
        ? `branch=${context.git.branch || "detached"}, main=${context.git.mainBranch || "未設定"}, remote=${context.git.remote || "無"}`
        : "尚未初始化 Git"
    }`,
    `- 系統規格書: ${context.systemSpec.exists ? context.systemSpec.status : "缺少 project/system-spec.md"}`,
    `- 已歸檔需求數: ${context.requirements.count}${
      context.requirements.items.length > 0
        ? ` (${context.requirements.items.map((r) => r.id).join(", ")})`
        : ""
    }`,
    ...(context.deprecated && context.deprecated.count > 0
      ? [
          `- 已棄用備份數: ${context.deprecated.count} (${context.deprecated.items.map((r) => r.id).join(", ")})`
        ]
      : []),
    `- 進行中草稿: ${context.drafts.length > 0 ? context.drafts.join(", ") : "無"}`,
    ...(context.customRules && context.customRules.length > 0
      ? [`- 專案自訂規則 (.sa-spec/rules/): ${context.customRules.join(", ")}`]
      : [])
  ];
  if (context.legacyFiles.hasSkills || context.legacyFiles.hasRules) {
    lines.push("- 注意: 偵測到舊版 skills/ 或 rules/ 目錄，建議執行 `sa-spec upgrade` 移除並改用套件內建規範。");
  }
  if (context.systemSpec.exists && context.systemSpec.specVersion && !context.systemSpec.versionMatch) {
    lines.push(
      `- 警告: 專案規範版本 (${context.systemSpec.specVersion}) 與目前 CLI (${context.cliVersion}) 不同，請確認團隊版本一致或執行 \`sa-spec upgrade\`。`
    );
  }
  return lines;
}

function runInstructions({ cwd, templatesDir, isSourceRepoFlag, packageVersion, args = [], fail }) {
  const asJson = args.includes("--json");
  const withRules = args.includes("--with-rules") || args.includes("--full");
  const positional = getPositionalArgs(args, ["--name", "--id"]);
  const rawStage = positional[0];
  const reqName = getOption(args, "--name");
  const reqId = getOption(args, "--id");
  const context = collectWorkspaceContext(cwd, isSourceRepoFlag, packageVersion);

  if (!rawStage) {
    const stages = Object.values(STAGE_CONFIG);
    const availableRules = listMergedRuleEntries(cwd, templatesDir);
    const availableTemplates = listTemplateEntries(templatesDir);
    if (asJson) {
      console.log(
        JSON.stringify(
          {
            executionProtocol: EXECUTION_PROTOCOL,
            context,
            stages,
            availableRules,
            availableTemplates
          },
          null,
          2
        )
      );
      return;
    }

    const output = [
      "# sa-spec instructions",
      "",
      "## 任務執行原則 (Execution Protocol)",
      ...EXECUTION_PROTOCOL.map((item, idx) => `${idx + 1}. ${item}`),
      "",
      "## 目前工作區狀態",
      ...formatContextLines(context),
      "",
      "## 可用階段指令",
      ...stages.map((s) => `- \`${s.stage}\` (${s.command}): ${s.summary}`),
      "",
      "## 常用規範與範本查詢",
      "- `sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map> [--with-rules] [--json]`",
      `- \`sa-spec rules [${availableRules.map((r) => r.name).join("|")}|all] [--list] [--json]\``,
      `- \`sa-spec templates [${availableTemplates.map((t) => t.name).join("|")}] [--lang <code>] [--list] [--json]\``
    ];
    console.log(output.join("\n"));
    return;
  }

  const normalizedStage = rawStage.toLowerCase();
  const stageKey = Object.prototype.hasOwnProperty.call(STAGE_ALIASES, normalizedStage)
    ? STAGE_ALIASES[normalizedStage]
    : null;
  if (!stageKey) {
    fail(`不支援的階段 "${rawStage}"。可用階段: init (sci), propose (scp), analyze (sca), commit (scc), deprecate (scd), restore (scr), pdf (spd), map (spm)`);
    return;
  }

  const stage = STAGE_CONFIG[stageKey];
  const skillRaw = readTemplateFile(templatesDir, path.join("skills", "system-analysis", "SKILL.md"));
  const skillContent = stripFrontmatter(skillRaw);
  const languageDirective =
    context.language.code !== "zh-TW"
      ? `IMPORTANT: This project's locked language is ${context.language.label}. Write ALL generated specification artifacts (srs.md, uml/*.puml, openapi.yaml, db-schema.md, handoff.md, history.md) 100% in ${context.language.label}, keeping only standard technical terms (REST API, Webhook, JWT, OAuth 2.0, Payload, Idempotency, Redis, etc.) in English. Do NOT leak Traditional Chinese phrasing from the reference guide below into output documents.`
      : "";
  const mergedRulesMap = new Map(listMergedRuleEntries(cwd, templatesDir).map((r) => [r.name.toLowerCase(), r]));
  const includedRules = withRules
    ? stage.recommendedRules.map((ruleName) => {
        const merged = mergedRulesMap.get(ruleName.toLowerCase());
        return {
          name: ruleName,
          source: merged ? merged.source : "builtin",
          content: merged
            ? readMergedRuleContent(merged, templatesDir)
            : readTemplateFile(templatesDir, path.join("rules", `${ruleName}.md`)).trim()
        };
      })
    : [];
  const projectRules = listProjectRuleEntries(cwd).map((pr) => ({
    name: pr.name,
    path: pr.path,
    title: pr.title,
    content: fs.readFileSync(pr.absPath, "utf8").trim()
  }));

  const impactIndex = stage.stage === "analyze" ? buildImpactIndex(cwd) : null;
  const riskMap =
    stage.stage === "analyze" || stage.stage === "propose" || stage.stage === "map" ? buildRiskMap(cwd) : null;

  if (asJson) {
    const payload = {
      stage: stage.stage,
      command: stage.command,
      summary: stage.summary,
      target: {
        name: reqName || null,
        id: reqId || null
      },
      context,
      ...(impactIndex ? { impactIndex } : {}),
      ...(riskMap ? { riskMap } : {}),
      ...(projectRules.length > 0 ? { projectRules } : {}),
      executionProtocol: EXECUTION_PROTOCOL,
      ...(languageDirective ? { languageDirective } : {}),
      steps: stage.steps,
      tasks: stage.tasks,
      processChecklist: stage.processChecklist,
      businessChecklist: stage.businessChecklist,
      recommendedRules: stage.recommendedRules,
      recommendedTemplates: stage.recommendedTemplates,
      skillDocument: skillContent
    };
    if (withRules) {
      payload.rules = includedRules;
    }
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const sections = [
    `# sa-spec instructions: ${stage.command}`,
    "",
    stage.summary,
    ...(reqName || reqId ? ["", `目標需求: ${[reqId, reqName].filter(Boolean).join(" / ")}`] : []),
    "",
    "## 任務執行原則 (Execution Protocol)",
    ...EXECUTION_PROTOCOL.map((item, idx) => `${idx + 1}. ${item}`),
    "",
    "## 目前工作區狀態",
    ...formatContextLines(context),
    ...(impactIndex
      ? [
          "",
          "## 跨需求輕量影響索引 (API / DB Impact Matrix)",
          ...(impactIndex.requirements.length === 0
            ? ["- 目前尚無既有需求或草稿的 API / DB 紀錄。"]
            : [
                "| 需求目錄 | 狀態 | API Endpoints | DB Tables |",
                "|---|---|---|---|",
                ...impactIndex.requirements.map(
                  (r) =>
                    `| \`${r.dir}\` | ${r.status || (r.isDraft ? "草稿" : "-")} | ${r.apis.join(", ") || "-"} | ${r.tables.join(", ") || "-"} |`
                )
              ]),
          ...(impactIndex.apiCollisions.length > 0
            ? ["", `- 潛在 API 重疊: ${impactIndex.apiCollisions.map((c) => `${c.endpoint} (${c.dirs.join(", ")})`).join("；")}`]
            : []),
          ...(impactIndex.tableCollisions.length > 0
            ? [`- 潛在 DB Table 重疊: ${impactIndex.tableCollisions.map((c) => `${c.table} (${c.dirs.join(", ")})`).join("；")}`]
            : [])
        ]
      : []),
    ...(riskMap && riskMap.summary.totalRequirements > 0
      ? [
          "",
          "## 關聯與風險心智圖摘要 (Risk & Blast Radius Map)",
          ...formatRiskMapMarkdownSummary(riskMap),
          "- 進階查詢: `sa-spec map --focus <REQ-xxx|table|api>`、`sa-spec map --puml`、`sa-spec map --html`"
        ]
      : []),
    "",
    `## 階段重點步驟 (${stage.stage})`,
    ...stage.steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    `## 任務清單 (Task Checklist - ${stage.stage})`,
    ...stage.tasks.map((task) => `- [ ] ${task}`),
    "",
    "## 流程檢查清單 (Process Checklist)",
    ...stage.processChecklist.map((item) => `- [ ] ${item}`),
    "",
    "## 業務檢查清單 (Business Checklist)",
    ...stage.businessChecklist.map((item) => `- [ ] ${item}`),
    "",
    "## 相關規範與範本",
    `- 建議規範: ${stage.recommendedRules.map((r) => `\`sa-spec rules ${r}\``).join("、") || "無"}`,
    `- 建議範本: ${stage.recommendedTemplates.map((t) => `\`sa-spec templates ${t}\``).join("、") || "無"}`,
    ...(languageDirective ? ["", "## 語言強制規範 (Language Directive)", languageDirective] : []),
    "",
    "## 完整系統分析規範 (SKILL.md)",
    skillContent
  ];

  if (includedRules.length > 0) {
    sections.push("", "## 本階段完整補充規則");
    for (const rule of includedRules) {
      sections.push("", `<!-- rule: ${rule.name} -->`, rule.content);
    }
  }

  const includedRuleNames = new Set(includedRules.map((r) => r.name.toLowerCase()));
  const unmergedProjectRules = withRules
    ? projectRules.filter((pr) => !includedRuleNames.has(pr.name.toLowerCase()))
    : projectRules;
  if (unmergedProjectRules.length > 0) {
    sections.push("", "## 專案級客製規則 (.sa-spec/rules/)");
    for (const pr of unmergedProjectRules) {
      sections.push("", `<!-- project-rule: ${pr.name} (${pr.path}) -->`, pr.content);
    }
  }

  console.log(sections.join("\n"));
}

function runRules({ cwd = null, templatesDir, args = [], fail }) {
  const asJson = args.includes("--json");
  const listOnly = args.includes("--list");
  const showAll = args.includes("--all");
  const positional = getPositionalArgs(args);
  const target = positional[0];
  const entries = listMergedRuleEntries(cwd, templatesDir);

  if (listOnly || (!target && !showAll)) {
    if (asJson) {
      console.log(JSON.stringify({ rules: entries }, null, 2));
      return;
    }
    const lines = [
      "# sa-spec rules",
      "",
      ...entries.map((entry) => {
        const badge = entry.source === "builtin" ? "" : ` [${entry.source}]`;
        return `- \`${entry.name}\`${badge}: ${entry.title}`;
      }),
      "",
      "使用方式: `sa-spec rules <name>`、`sa-spec rules all` 或 `sa-spec rules --json`（支援 .sa-spec/rules/*.md 專案客製擴充）"
    ];
    console.log(lines.join("\n"));
    return;
  }

  if (showAll || target.toLowerCase() === "all") {
    const detailed = entries.map((entry) => ({
      ...entry,
      content: readMergedRuleContent(entry, templatesDir)
    }));
    if (asJson) {
      console.log(JSON.stringify({ rules: detailed }, null, 2));
      return;
    }
    const output = detailed
      .map((item) => `<!-- rule: ${item.name} (${item.file}, source=${item.source}) -->\n\n${item.content}`)
      .join("\n\n---\n\n");
    console.log(output);
    return;
  }

  const normalized = target.replace(/\.md$/i, "").toLowerCase();
  const matched = entries.find((entry) => entry.name.toLowerCase() === normalized);
  if (!matched) {
    fail(`找不到規範 "${target}"。可用規範: ${entries.map((e) => e.name).join(", ")}`);
    return;
  }

  const content = readMergedRuleContent(matched, templatesDir);
  if (asJson) {
    console.log(JSON.stringify({ ...matched, content }, null, 2));
    return;
  }
  console.log(content);
}

function getTemplatesPackageVersion(templatesDir) {
  try {
    const pkgPath = path.join(templatesDir, "..", "package.json");
    if (fs.existsSync(pkgPath)) {
      return JSON.parse(fs.readFileSync(pkgPath, "utf8")).version || "0.3.1";
    }
  } catch {
    // ignore read failure
  }
  return "0.3.1";
}

function buildLocalizedTemplateByName(name, langConfig, templatesDir) {
  const reqMap = {
    srs: "srs.md",
    openapi: "openapi.yaml",
    "db-schema": "db-schema.md",
    handoff: "handoff.md",
    history: "history.md",
    "uml-sequence": "uml/sequence.puml",
    "uml-main": "uml/sequence.puml",
    "uml-wireframe": "uml/wireframe.puml"
  };
  if (name === "AGENTS") {
    return buildLocalizedAgentsMarkdown(langConfig.code, templatesDir).trim();
  }
  if (name === "readme") {
    return buildWorkspaceReadmeMarkdown(langConfig.code).trim();
  }
  if (name === "index") {
    return buildIndexMarkdown(langConfig.code, []).trim();
  }
  if (name === "system-spec") {
    return buildSystemSpecMarkdown(langConfig, getTemplatesPackageVersion(templatesDir)).trim();
  }
  if (reqMap[name]) {
    return buildLocalizedReqFileContent(langConfig.code, reqMap[name], {
      REQ_ID: "{{REQ_ID}}",
      REQ_NAME: "{{REQ_NAME}}"
    }).trim();
  }
  return null;
}

function runTemplatesList({ cwd = process.cwd(), templatesDir, args = [], fail }) {
  const asJson = args.includes("--json");
  const listOnly = args.includes("--list");
  const langOverride = getOption(args, "--lang") || "";

  let langConfig = detectProjectLanguage(cwd);
  if (langOverride) {
    const normalizedLang = String(langOverride).toLowerCase().trim().replace(/_/g, "-");
    if (!Object.prototype.hasOwnProperty.call(SUPPORTED_LANGS, normalizedLang)) {
      fail(`不支援的語言 "${langOverride}"。可用語言: ${Object.values(SUPPORTED_LANGS).map((l) => l.code).join(", ")}`);
      return;
    }
    langConfig = SUPPORTED_LANGS[normalizedLang];
  }

  const positional = getPositionalArgs(args, ["--lang"]);
  const target = positional[0];
  const entries = listTemplateEntries(templatesDir);

  if (listOnly || !target) {
    if (asJson) {
      console.log(JSON.stringify({ language: langConfig.code, templates: entries }, null, 2));
      return;
    }
    const lines = [
      "# sa-spec templates",
      "",
      ...entries.map((entry) => `- \`${entry.name}\` (${entry.path}): ${entry.description}`),
      "",
      "使用方式: `sa-spec templates <name> [--lang <code>]` 或 `sa-spec templates <name> --json`"
    ];
    console.log(lines.join("\n"));
    return;
  }

  const rawNormalized = target.replace(/\\/g, "/").toLowerCase();
  const normalized =
    rawNormalized === "uml-main" || rawNormalized === "project/req/uml/main.puml"
      ? "uml-sequence"
      : rawNormalized;
  const matched = entries.find(
    (entry) => entry.name.toLowerCase() === normalized || entry.path.toLowerCase() === normalized
  );
  if (!matched) {
    fail(`找不到範本 "${target}"。可用範本: ${entries.map((e) => e.name).join(", ")}`);
    return;
  }

  const localized = buildLocalizedTemplateByName(matched.name, langConfig, templatesDir);
  const content = localized !== null ? localized : readTemplateFile(templatesDir, matched.path).trim();
  if (asJson) {
    console.log(JSON.stringify({ ...matched, language: langConfig.code, content }, null, 2));
    return;
  }
  console.log(content);
}

module.exports = {
  STAGE_ALIASES,
  STAGE_CONFIG,
  TEMPLATE_DEFINITIONS,
  getPositionalArgs,
  getOption,
  collectWorkspaceContext,
  runInstructions,
  runRules,
  runTemplatesList
};
