const fs = require("fs");
const path = require("path");
const {
  APPROVED_STATUS_RE,
  detectProjectLanguage,
  normalizeLangKey,
  extractStatusFromContent,
  extractSrsMetadata
} = require("./i18n");
const {
  isExistingDir,
  isExistingFile,
  isReqDirName,
  normalizeReqIdKey,
  isDraftSpecDir,
  inspectOpenApiPathsAndRefs,
  normalizeApiEndpoint,
  extractDbTables
} = require("./validator");
const { escapeHtmlForMap } = (() => ({
  escapeHtmlForMap: (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
}))();

const SENSITIVE_DOMAIN_RULES = [
  {
    key: "auth",
    score: 15,
    label: "認證與權限控制",
    pattern: /\b(?:jwt|oauth2?|rbac|acl|password_hash|(?:auth|login|user|jwt|access|refresh)[-_ ]?(?:session|token)|session[-_ ]?(?:id|store|cookie|timeout)|auth(?:entication|orization)?)\b|登入|登录|認證|认证|認証|인증|權限|权限|権限|권한|密碼|密码/i
  },
  {
    key: "payment",
    score: 20,
    label: "金流與帳務交易",
    pattern: /\b(?:payment|billing|checkout|invoice|refund|stripe|linepay|ledger|wallet)\b|金流|付款|結帳|结账|帳務|账务|扣款|退款|發票|发票|決済|결제/i
  },
  {
    key: "pii",
    score: 15,
    label: "個資與資安合規 (PII)",
    pattern: /\b(?:pii|gdpr|ssn|credit_card|encrypt(?:ion|ed)?|masking|privacy)\b|個資|个资|個人資料|个人资料|身分證|身份证|信用卡|加密|個人情報|개인정보/i
  },
  {
    key: "destructive",
    score: 15,
    label: "高風險資料變更／Schema 異動",
    pattern: /\b(?:drop\s+table|truncate|alter\s+table|cascade|soft\s*delete|hard\s*delete|breaking\s+change|migration)\b|刪除資料|删除数据|資料遷移|数据迁移|不可逆/i
  }
];

const SENSITIVE_TERM_FRAGMENT =
  "(?:jwt|oauth\\s*2\\.0|oauth2?|rbac|acl|password_hash|session|token|auth(?:entication|orization)?|登入|登录|認證|认证|認証|인증|權限|权限|権限|권한|密碼|密码|payment|billing|checkout|invoice|refund|stripe|linepay|ledger|wallet|金流|付款|結帳|结账|帳務|账务|扣款|退款|發票|发票|決済|결제|pii|gdpr|ssn|credit_card|encrypt(?:ion|ed)?|masking|privacy|個資|个资|個人資料|个人资料|身分證|身份证|信用卡|加密|個人情報|개인정보|drop\\s+table|drop\\s+column|truncate|alter\\s+table|cascade|soft\\s*delete|hard\\s*delete|breaking\\s+change|migration|刪除資料|删除数据|資料遷移|数据迁移|delete|遷移|迁移|不可逆)";

const NEGATED_SENSITIVE_SPAN_RE = new RegExp(
  `(?:嚴禁|严禁|禁止|不得|不可|不要|不涉及|無需|无需|不需要|不需|不須|不须|不提供|不處理|不处理|不包含|不含|不儲存|不存储|不蒐集|不收集|沒有|没有|非|無|无|免|\\b(?:never|must\\s+not|do\\s+not|does\\s+not|forbid(?:den)?|prohibit(?:ed)?|without|non-|not\\s+(?:involve|include|require|handle|store|collect|contain)|no\\b))(?:\\s*(?:AI|自主|執行|执行|進行|进行|做|run|execute|任何|相關|any|[\\\`'"*]))*\\s*${SENSITIVE_TERM_FRAGMENT}(?:(?:\\s*(?:與|及|或|和|、|,|and|or|\\/)|\\s)*(?:任何|any|[\\\`'"*])*\\s*${SENSITIVE_TERM_FRAGMENT})*`,
  "gi"
);

function matchSensitiveDomains(texts) {
  const cleanedTexts = texts
    .filter(Boolean)
    .map((raw) =>
      String(raw)
        .replace(/<!--\s*sa-spec:deprecation-handoff:start\s*-->[\s\S]*?<!--\s*sa-spec:deprecation-handoff:end\s*-->/g, "")
        .replace(
          /^##\s+(?:[\d.]+\s+)?(?:不要開發什麼|非目標|不包含|不涵蓋|不要开发什么|非目标|対象外|実装対象外|非スコープ|범위 외|제외 범위|Out\s+of\s+Scope|Non-?Goals?|What\s+Not\s+to\s+Build)(?=$|[\s：:（(])[^\n]*\n[\s\S]*?(?=^##\s|(?![\s\S]))/gim,
          ""
        )
        .replace(
          /^#{1,6}\s+(?:[\d.]+\s+)?Migration\s*(?:與資料保留規則|&\s*Retention\s*Rules|与数据保留规则|・データ保持ルール|및\s*데이터\s*보존\s*규칙)\s*$/gim,
          ""
        )
    )
    .join("\n");
  const lines = cleanedTexts.split(/\r?\n/);
  const matched = [];
  const cleanedLines = lines
    .map((line) => line.trim().replace(NEGATED_SENSITIVE_SPAN_RE, " "))
    .filter(Boolean);
  for (const rule of SENSITIVE_DOMAIN_RULES) {
    if (cleanedLines.some((line) => rule.pattern.test(line))) {
      matched.push({ key: rule.key, label: rule.label, score: rule.score });
    }
  }
  return matched;
}

const EXTERNAL_INTEGRATION_RE =
  /\b(Webhook|OAuth\s*2\.0|OAuth|JWT|SMTP|SMS|OTP|Stripe|LinePay|PayPal|Redis|Kafka|RabbitMQ|Elasticsearch|S3|GCS|Firebase|Twilio|SendGrid|GraphQL|gRPC)\b/gi;

const NON_TABLE_FK_WORDS = new Set([
  "id",
  "key",
  "null",
  "none",
  "cascade",
  "restrict",
  "set",
  "bigint",
  "int",
  "integer",
  "varchar",
  "text",
  "uuid",
  "boolean",
  "timestamp",
  "timestamptz",
  "date",
  "fk",
  "pk",
  "char",
  "nchar",
  "nvarchar",
  "decimal",
  "numeric",
  "enum",
  "datetime",
  "tinyint",
  "smallint",
  "varbinary",
  "binary",
  "float",
  "double",
  "bit",
  "year",
  "time"
]);

function extractForeignKeys(dbText) {
  const fks = new Set();
  const text = String(dbText || "");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    // SQL: REFERENCES [schema.]table_name
    for (const m of line.matchAll(/\bREFERENCES\s+(?:[`"']?[a-zA-Z_][a-zA-Z0-9_]*[`"']?\.)?[`"']?([a-zA-Z_][a-zA-Z0-9_]*)[`"']?/gi)) {
      fks.add(m[1]);
    }
    // Markdown FK notes: "FK -> users.id", "FK: users(id)", "外鍵：users.id"
    for (const m of line.matchAll(/(?:\bFK\b|Foreign\s+Key|外鍵|外键|外部キー|외래\s*키)\s*(?:[:：]|->|→)\s*[`"']?([a-zA-Z_][a-zA-Z0-9_]*)(?:\.[a-zA-Z0-9_]+|\([^)]*\))?[`"']?/gi)) {
      const tbl = m[1];
      if (!NON_TABLE_FK_WORDS.has(tbl.toLowerCase())) {
        fks.add(tbl);
      }
    }
    // Markdown constraint table row: e.g. "| FK | fk_orders_user | user_id | 參照 users.id |"
    if (line.startsWith("|")) {
      const cells = line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim());
      if (cells.some((c) => /^(?:FK|Foreign\s*Key|外鍵|外键|外部キー|외래\s*키)$/i.test(c))) {
        for (const cell of cells) {
          if (/^(?:FK|Foreign\s*Key|外鍵|外键|外部キー|외래\s*키)$/i.test(cell)) continue;
          for (const m of cell.matchAll(/[`"']?([a-zA-Z_][a-zA-Z0-9_]*)[`"']?\s*(?:\.[a-zA-Z0-9_]+|\([^)]*\))/g)) {
            const tbl = m[1];
            if (!NON_TABLE_FK_WORDS.has(tbl.toLowerCase())) {
              fks.add(tbl);
            }
          }
          for (const m of cell.matchAll(/(?:參照|参照|参考|참조|ref(?:erences?)?)\s+[`"']?([a-zA-Z_][a-zA-Z0-9_]*)[`"']?/gi)) {
            const tbl = m[1];
            if (!NON_TABLE_FK_WORDS.has(tbl.toLowerCase())) {
              fks.add(tbl);
            }
          }
        }
      }
    }
  }
  return Array.from(fks).sort();
}

function extractReqReferences(texts, selfReqId) {
  const refs = new Set();
  const selfNorm = selfReqId ? normalizeReqIdKey(selfReqId) : null;
  for (const text of texts) {
    if (!text) continue;
    for (const m of String(text).matchAll(/\bREQ-(\d+)\b/gi)) {
      const norm = normalizeReqIdKey(`REQ-${m[1]}`);
      if (norm && norm !== selfNorm) {
        refs.add(norm);
      }
    }
  }
  return Array.from(refs).sort();
}

function extractMetadataTag(text, labelsPattern) {
  if (!text) return "";
  const m = String(text).match(
    new RegExp(`^[-*]\\s*\\*{0,2}(?:${labelsPattern})\\*{0,2}[：:]\\*{0,2}\\s*(.+)$`, "im")
  );
  if (!m) return "";
  const val = m[1].trim().replace(/^[`*]+|[`*]+$/g, "").trim();
  if (/^(?:待補充|待补充|TBD|TODO|未定|미정|無|无|None)[。.]?$/i.test(val)) return "";
  return val;
}

function extractRoles(srsText, pumlTexts) {
  const roles = new Set();
  const roleLine = extractMetadataTag(srsText, "使用者\\/角色|使用者|用户\\/角色|用户|利用者\\/ロール|사용자\\/역할|Users\\s*\\/\\s*Roles|Roles");
  if (roleLine) {
    for (const part of roleLine.split(/[、,，\/;；]/)) {
      const cleaned = part.trim().replace(/^[-*]\s*/, "");
      if (cleaned && cleaned.length <= 32 && !/^(?:待補充|待补充|TBD|未定|미정)[。.]?$/i.test(cleaned)) {
        roles.add(cleaned);
      }
    }
  }
  for (const puml of pumlTexts) {
    for (const m of String(puml || "").matchAll(/^\s*actor\s+"([^"]+)"/gim)) {
      const name = m[1].trim();
      if (name && name.length <= 32) roles.add(name);
    }
  }
  return Array.from(roles).sort();
}

function extractExternals(texts) {
  const exts = new Set();
  for (const text of texts) {
    if (!text) continue;
    for (const m of String(text).matchAll(EXTERNAL_INTEGRATION_RE)) {
      exts.add(m[1].replace(/\s+/g, " "));
    }
  }
  return Array.from(exts).sort();
}

function extractProjectName(cwd) {
  const specPath = path.join(cwd, "project", "system-spec.md");
  if (isExistingFile(specPath)) {
    const content = fs.readFileSync(specPath, "utf8");
    const nameTag = extractMetadataTag(content, "專案名稱|项目名称|プロジェクト名|프로젝트명|Project Name");
    if (nameTag) return nameTag;
    const h1 = content.match(/^#\s+(.+)$/m);
    if (h1) return h1[1].trim();
  }
  return path.basename(cwd) || "sa-spec";
}

function classifyRiskLevel(score) {
  if (score >= 60) return "HIGH";
  if (score >= 30) return "MEDIUM";
  return "LOW";
}

function riskBadgeText(level) {
  if (level === "HIGH") return "🔴 HIGH";
  if (level === "MEDIUM") return "🟡 MEDIUM";
  return "🟢 LOW";
}

function buildRiskMap(cwd) {
  const projectName = extractProjectName(cwd);
  const langConfig = detectProjectLanguage(cwd);
  const projectDir = path.join(cwd, "project");
  if (!isExistingDir(projectDir)) {
    return {
      projectName,
      lang: langConfig.code,
      summary: {
        totalRequirements: 0,
        draftCount: 0,
        approvedCount: 0,
        highRiskCount: 0,
        mediumRiskCount: 0,
        lowRiskCount: 0,
        sharedApiCount: 0,
        sharedTableCount: 0
      },
      requirements: [],
      edges: [],
      sharedApis: [],
      sharedTables: []
    };
  }

  const entries = fs
    .readdirSync(projectDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && (isReqDirName(e.name) || isDraftSpecDir(path.join(projectDir, e.name), e.name)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const apiOwners = new Map();
  const apiCanonical = new Map();
  const apiVariants = new Map();
  const tableOwners = new Map();
  const tableCanonical = new Map();
  const reqIdToDir = new Map();
  const rawReqs = [];

  const isInsideRealRoot = (rootAbs, targetAbs) => {
    try {
      const realRoot = fs.realpathSync(rootAbs);
      const realTarget = fs.realpathSync(targetAbs);
      const rel = path.relative(realRoot, realTarget);
      return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
    } catch (_) {
      return false;
    }
  };

  for (const entry of entries) {
    const dirAbs = path.join(projectDir, entry.name);
    if (!isInsideRealRoot(cwd, dirAbs)) continue;
    const isDraft = !isReqDirName(entry.name);
    const reqId = isDraft ? `DRAFT:${entry.name}` : normalizeReqIdKey(entry.name) || entry.name;

    const readIf = (rel) => {
      const p = path.join(dirAbs, rel);
      return isExistingFile(p) && isInsideRealRoot(cwd, p) ? fs.readFileSync(p, "utf8") : "";
    };

    const srsText = readIf("srs.md");
    const openapiText = readIf("openapi.yaml");
    const dbText = readIf("db-schema.md");
    const handoffText = readIf("handoff.md");

    const umlDir = path.join(dirAbs, "uml");
    const pumlTexts = [];
    if (isExistingDir(umlDir) && isInsideRealRoot(cwd, umlDir)) {
      for (const f of fs.readdirSync(umlDir).filter((n) => n.toLowerCase().endsWith(".puml")).sort()) {
        const fAbs = path.join(umlDir, f);
        if (isExistingFile(fAbs) && isInsideRealRoot(cwd, fAbs)) {
          pumlTexts.push(fs.readFileSync(fAbs, "utf8"));
        }
      }
    }

    const srsMeta = extractSrsMetadata(srsText);
    const status = srsMeta.status || extractStatusFromContent(handoffText) || (isDraft ? "草稿" : "待確認");
    const isApproved = APPROVED_STATUS_RE.test(status);
    const title = srsMeta.title || entry.name.replace(/^REQ-\d+-?/i, "") || entry.name;
    const moduleName = extractMetadataTag(srsText, "模組|模块|モジュール|모듈|Module") || "";

    const apis = openapiText ? inspectOpenApiPathsAndRefs(openapiText).endpoints : [];
    const tables = dbText ? extractDbTables(dbText) : [];
    const selfTableLowers = new Set(tables.map((t) => t.toLowerCase()));
    const foreignKeys = extractForeignKeys(dbText).filter((fk) => !selfTableLowers.has(fk.toLowerCase()));
    const reqRefs = extractReqReferences([srsText, handoffText, dbText], isDraft ? null : reqId);
    const roles = extractRoles(srsText, pumlTexts);
    const externals = extractExternals([srsText, handoffText, openapiText]);

    const sensitiveDomains = matchSensitiveDomains([srsText, handoffText, dbText, openapiText]);

    if (!isDraft) {
      reqIdToDir.set(reqId, entry.name);
    }

    for (const api of apis) {
      const normKey = normalizeApiEndpoint(api);
      if (!apiCanonical.has(normKey)) apiCanonical.set(normKey, api);
      if (!apiVariants.has(normKey)) apiVariants.set(normKey, new Set());
      apiVariants.get(normKey).add(api);
      if (!apiOwners.has(normKey)) apiOwners.set(normKey, []);
      apiOwners.get(normKey).push(entry.name);
    }
    for (const tbl of tables) {
      const tblKey = tbl.toLowerCase();
      if (!tableCanonical.has(tblKey)) tableCanonical.set(tblKey, tbl);
      if (!tableOwners.has(tblKey)) tableOwners.set(tblKey, []);
      tableOwners.get(tblKey).push(entry.name);
    }

    rawReqs.push({
      dir: entry.name,
      id: reqId,
      title,
      module: moduleName,
      status,
      isDraft,
      isApproved,
      apis,
      tables,
      foreignKeys,
      reqRefs,
      roles,
      externals,
      sensitiveDomains
    });
  }

  const reqByDir = new Map(rawReqs.map((r) => [r.dir, r]));
  const edges = [];
  const edgeDedup = new Set();
  const adjacency = new Map(rawReqs.map((r) => [r.dir, new Set()]));

  const addEdge = (from, to, type, via, severity = "MEDIUM") => {
    if (!from || !to || from === to) return;
    const isUndirected = type === "shared_api" || type === "shared_table";
    const pairKey = isUndirected ? [from, to].sort().join("<->") : `${from}->${to}`;
    const dedupKey = `${pairKey}|${type}|${via}`;
    if (edgeDedup.has(dedupKey)) return;
    edgeDedup.add(dedupKey);
    edges.push({ from, to, type, via, severity });
    if (adjacency.has(from)) adjacency.get(from).add(to);
    if (adjacency.has(to)) adjacency.get(to).add(from);
  };

  // 1. Shared API edges (grouped by parameter-normalized endpoint)
  const sharedApis = [];
  for (const [normKey, dirs] of apiOwners.entries()) {
    const uniqueDirs = Array.from(new Set(dirs)).sort();
    if (uniqueDirs.length > 1) {
      const variants = Array.from(apiVariants.get(normKey) || []).sort();
      const displayEndpoint = variants.length > 1 ? normKey : apiCanonical.get(normKey) || normKey;
      const hasApproved = uniqueDirs.some((d) => reqByDir.get(d)?.isApproved);
      const severity = uniqueDirs.length >= 3 || hasApproved ? "HIGH" : "MEDIUM";
      sharedApis.push({
        endpoint: displayEndpoint,
        ...(variants.length > 1 ? { variants } : {}),
        dirs: uniqueDirs,
        severity
      });
      for (let i = 0; i < uniqueDirs.length; i++) {
        for (let j = i + 1; j < uniqueDirs.length; j++) {
          addEdge(uniqueDirs[i], uniqueDirs[j], "shared_api", displayEndpoint, severity);
        }
      }
    }
  }
  sharedApis.sort((a, b) => a.endpoint.localeCompare(b.endpoint));

  // 2. Shared DB Table edges
  const sharedTables = [];
  for (const [tableKey, dirs] of tableOwners.entries()) {
    const uniqueDirs = Array.from(new Set(dirs)).sort();
    if (uniqueDirs.length > 1) {
      const displayTable = tableCanonical.get(tableKey) || tableKey;
      const hasApproved = uniqueDirs.some((d) => reqByDir.get(d)?.isApproved);
      const severity = uniqueDirs.length >= 3 || hasApproved ? "HIGH" : "MEDIUM";
      sharedTables.push({ table: displayTable, dirs: uniqueDirs, severity });
      for (let i = 0; i < uniqueDirs.length; i++) {
        for (let j = i + 1; j < uniqueDirs.length; j++) {
          addEdge(uniqueDirs[i], uniqueDirs[j], "shared_table", displayTable, severity);
        }
      }
    }
  }
  sharedTables.sort((a, b) => a.table.localeCompare(b.table));

  // 3. Cross-requirement Foreign Key edges
  for (const req of rawReqs) {
    for (const fkTable of req.foreignKeys) {
      const fkKey = fkTable.toLowerCase();
      const targetDirs = tableOwners.get(fkKey) || [];
      const canonicalFk = tableCanonical.get(fkKey) || fkTable;
      for (const targetDir of targetDirs) {
        if (targetDir !== req.dir) {
          addEdge(req.dir, targetDir, "foreign_key", `FK -> ${canonicalFk}`, "MEDIUM");
        }
      }
    }
  }

  // 4. Explicit REQ-xxx cross-reference edges
  for (const req of rawReqs) {
    for (const refId of req.reqRefs) {
      const targetDir = reqIdToDir.get(refId);
      if (targetDir && targetDir !== req.dir) {
        addEdge(req.dir, targetDir, "req_ref", refId, "LOW");
      }
    }
  }

  // 5. Compute 1-hop direct neighbors, 2-hop indirect blast radius, and explainable risk scores
  const requirements = rawReqs.map((req) => {
    const directSet = adjacency.get(req.dir) || new Set();
    const directNeighbors = Array.from(directSet).sort();

    const indirectMap = new Map(); // targetDir -> viaDir
    for (const mid of directNeighbors) {
      for (const hop2 of adjacency.get(mid) || []) {
        if (hop2 !== req.dir && !directSet.has(hop2) && !indirectMap.has(hop2)) {
          indirectMap.set(hop2, mid);
        }
      }
    }
    const indirectNeighbors = Array.from(indirectMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([dir, via]) => ({ dir, via }));

    let riskScore = 0;
    const riskReasons = [];

    // API collision scoring
    for (const sa of sharedApis) {
      if (sa.dirs.includes(req.dir)) {
        const peers = sa.dirs.filter((d) => d !== req.dir);
        const involvesApproved = sa.dirs.some((d) => reqByDir.get(d)?.isApproved);
        const pts = involvesApproved ? 35 : 20;
        riskScore += pts;
        riskReasons.push(`共用 API 端點 ${sa.endpoint}（關聯 ${peers.join(", ")}）`);
      }
    }

    // DB Table collision scoring
    for (const st of sharedTables) {
      if (st.dirs.includes(req.dir)) {
        const peers = st.dirs.filter((d) => d !== req.dir);
        const involvesApproved = st.dirs.some((d) => reqByDir.get(d)?.isApproved);
        const pts = st.dirs.length >= 3 ? 40 : involvesApproved ? 30 : 15;
        riskScore += pts;
        riskReasons.push(`共用核心資料表 ${st.table}（共 ${st.dirs.length} 個需求：${peers.join(", ")}）`);
      }
    }

    // FK coupling scoring
    const fkEdges = edges.filter((e) => e.type === "foreign_key" && (e.from === req.dir || e.to === req.dir));
    if (fkEdges.length > 0) {
      riskScore += Math.min(30, fkEdges.length * 15);
      const fkPeers = Array.from(new Set(fkEdges.map((e) => (e.from === req.dir ? e.to : e.from)))).sort();
      riskReasons.push(`跨需求外鍵相依（${fkPeers.join(", ")}）`);
    }

    // 2-hop blast radius scoring
    if (indirectNeighbors.length > 0) {
      riskScore += Math.min(25, indirectNeighbors.length * 10);
      riskReasons.push(
        `2-hop 連鎖波及 ${indirectNeighbors.length} 個需求（${indirectNeighbors.map((n) => `${n.dir} via ${n.via}`).join("；")}）`
      );
    }

    // Sensitive domain signals
    for (const dom of req.sensitiveDomains) {
      riskScore += dom.score;
      riskReasons.push(`敏感領域：${dom.label}`);
    }

    const cappedScore = Math.min(100, riskScore);
    const riskLevel = classifyRiskLevel(cappedScore);

    return {
      dir: req.dir,
      id: req.id,
      title: req.title,
      module: req.module,
      status: req.status,
      isDraft: req.isDraft,
      isApproved: req.isApproved,
      apis: req.apis,
      tables: req.tables,
      foreignKeys: req.foreignKeys,
      reqRefs: req.reqRefs,
      roles: req.roles,
      externals: req.externals,
      directNeighbors,
      indirectNeighbors,
      riskScore: cappedScore,
      riskLevel,
      riskReasons
    };
  });

  const summary = {
    totalRequirements: requirements.length,
    draftCount: requirements.filter((r) => r.isDraft).length,
    approvedCount: requirements.filter((r) => r.isApproved).length,
    highRiskCount: requirements.filter((r) => r.riskLevel === "HIGH").length,
    mediumRiskCount: requirements.filter((r) => r.riskLevel === "MEDIUM").length,
    lowRiskCount: requirements.filter((r) => r.riskLevel === "LOW").length,
    sharedApiCount: sharedApis.length,
    sharedTableCount: sharedTables.length
  };

  return {
    projectName,
    lang: langConfig.code,
    summary,
    requirements,
    edges,
    sharedApis,
    sharedTables
  };
}

function queryFocusBlastRadius(riskMap, rawTarget) {
  const query = String(rawTarget || "").trim();
  if (!query) return null;

  // Optional explicit type prefixes: req:, table:, db:, api:
  let forcedType = null;
  let effectiveQuery = query;
  const prefixMatch = query.match(/^(req|table|db|api)\s*:\s*(.+)$/i);
  if (prefixMatch) {
    forcedType = prefixMatch[1].toLowerCase() === "db" ? "table" : prefixMatch[1].toLowerCase();
    effectiveQuery = prefixMatch[2].trim();
  }

  const qLower = effectiveQuery.toLowerCase();
  const qNormReq = normalizeReqIdKey(effectiveQuery);

  const buildReqResult = (matchedReq) => {
    const relatedEdges = riskMap.edges.filter((e) => e.from === matchedReq.dir || e.to === matchedReq.dir);
    return {
      targetType: "requirement",
      target: matchedReq.dir,
      requirement: matchedReq,
      directAffected: matchedReq.directNeighbors,
      indirectAffected: matchedReq.indirectNeighbors,
      edges: relatedEdges,
      riskLevel: matchedReq.riskLevel,
      riskScore: matchedReq.riskScore,
      riskReasons: matchedReq.riskReasons
    };
  };

  // 1. Exact Requirement ID or exact dir match (e.g. REQ-001, REQ-001-auth, passwordless-login)
  if (!forcedType || forcedType === "req") {
    const isBareReqId = /^REQ-\d+$/i.test(effectiveQuery);
    const exactReq =
      riskMap.requirements.find((r) => r.dir.toLowerCase() === qLower || r.id.toLowerCase() === qLower) ||
      (isBareReqId && qNormReq ? riskMap.requirements.find((r) => r.id === qNormReq) : null);
    if (exactReq) return buildReqResult(exactReq);
  }

  // 2. Exact DB Table match (takes precedence over REQ slug when not prefixed with REQ-xxx)
  if (!forcedType || forcedType === "table") {
    const tableHolders = riskMap.requirements.filter(
      (r) => r.tables.some((t) => t.toLowerCase() === qLower) || r.foreignKeys.some((t) => t.toLowerCase() === qLower)
    );
    if (tableHolders.length > 0) {
      const canonicalTable =
        tableHolders[0].tables.find((t) => t.toLowerCase() === qLower) ||
        tableHolders[0].foreignKeys.find((t) => t.toLowerCase() === qLower) ||
        effectiveQuery;
      const directDirs = tableHolders.map((r) => r.dir).sort();
      const directSet = new Set(directDirs);
      const indirectMap = new Map();
      for (const r of tableHolders) {
        for (const n of r.directNeighbors) {
          if (!directSet.has(n) && !indirectMap.has(n)) {
            indirectMap.set(n, r.dir);
          }
        }
      }
      const indirectAffected = Array.from(indirectMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([dir, via]) => ({ dir, via }));
      const hasApproved = tableHolders.some((r) => r.isApproved);
      const score = Math.min(100, (directDirs.length >= 3 ? 65 : directDirs.length === 2 ? 40 : 15) + (hasApproved ? 20 : 0) + indirectAffected.length * 10);
      const reasons = [
        `資料表 ${canonicalTable} 被 ${directDirs.length} 個需求使用或參照（${directDirs.join(", ")}）`,
        ...(hasApproved ? ["包含已審核需求，變更欄位或約束屬高風險異動"] : []),
        ...(indirectAffected.length > 0 ? [`間接波及 ${indirectAffected.length} 個相鄰需求`] : [])
      ];
      const canonicalLower = canonicalTable.toLowerCase();
      return {
        targetType: "table",
        target: canonicalTable,
        directAffected: directDirs,
        indirectAffected,
        edges: riskMap.edges.filter((e) => {
          const viaLower = String(e.via || "").toLowerCase();
          return viaLower === canonicalLower || viaLower === `fk -> ${canonicalLower}`;
        }),
        riskLevel: classifyRiskLevel(score),
        riskScore: score,
        riskReasons: reasons
      };
    }
  }

  // 3. API Endpoint match (exact, parameter-normalized, or path substring)
  if (!forcedType || forcedType === "api") {
    const qNormApi = normalizeApiEndpoint(effectiveQuery);
    const apiMatchesQuery = (apiStr) => {
      const lower = apiStr.toLowerCase();
      if (lower.includes(qLower)) return true;
      if (qNormApi) {
        const normApi = normalizeApiEndpoint(apiStr);
        return normApi === qNormApi || normApi.toLowerCase().includes(qNormApi.toLowerCase());
      }
      return false;
    };
    const apiHolders = riskMap.requirements.filter((r) => r.apis.some(apiMatchesQuery));
    if (apiHolders.length > 0) {
      const matchedEndpoints = Array.from(
        new Set(apiHolders.flatMap((r) => r.apis.filter(apiMatchesQuery)))
      ).sort();
      const matchedNormSet = new Set(matchedEndpoints.map((ep) => normalizeApiEndpoint(ep)));
      const directDirs = apiHolders.map((r) => r.dir).sort();
      const directSet = new Set(directDirs);
      const indirectMap = new Map();
      for (const r of apiHolders) {
        for (const n of r.directNeighbors) {
          if (!directSet.has(n) && !indirectMap.has(n)) {
            indirectMap.set(n, r.dir);
          }
        }
      }
      const indirectAffected = Array.from(indirectMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([dir, via]) => ({ dir, via }));
      const hasApproved = apiHolders.some((r) => r.isApproved);
      const score = Math.min(100, (directDirs.length >= 2 ? 45 : 15) + (hasApproved ? 20 : 0) + indirectAffected.length * 10);
      return {
        targetType: "api",
        target: matchedEndpoints.join(", "),
        directAffected: directDirs,
        indirectAffected,
        edges: riskMap.edges.filter(
          (e) => matchedEndpoints.includes(e.via) || matchedNormSet.has(normalizeApiEndpoint(e.via))
        ),
        riskLevel: classifyRiskLevel(score),
        riskScore: score,
        riskReasons: [
          `API ${matchedEndpoints.join(", ")} 涉及 ${directDirs.length} 個需求（${directDirs.join(", ")}）`,
          ...(hasApproved ? ["包含已審核 API 契約，異動需評估向後相容性"] : [])
        ]
      };
    }
  }

  // 4. Requirement slug or title fallback match
  if (!forcedType || forcedType === "req") {
    const slugOrTitleReq =
      riskMap.requirements.find((r) => r.dir.replace(/^REQ-\d+-?/i, "").toLowerCase() === qLower) ||
      riskMap.requirements.find((r) => r.title.toLowerCase().includes(qLower));
    if (slugOrTitleReq) return buildReqResult(slugOrTitleReq);
  }

  return null;
}

function formatTerminalMap(riskMap, focusResult = null) {
  const lines = [];
  if (focusResult) {
    lines.push(`sa-spec map --focus ${focusResult.target}`);
    lines.push(`目標類型: ${focusResult.targetType} | 風險評級: ${riskBadgeText(focusResult.riskLevel)} (${focusResult.riskScore}/100)`);
    lines.push(`├─ 直接影響 (1-hop): ${focusResult.directAffected.length > 0 ? focusResult.directAffected.join(", ") : "無"}`);
    lines.push(
      `├─ 連鎖波及 (2-hop): ${
        focusResult.indirectAffected.length > 0
          ? focusResult.indirectAffected.map((n) => `${n.dir} (經由 ${n.via})`).join(", ")
          : "無"
      }`
    );
    if (focusResult.requirement) {
      const r = focusResult.requirement;
      lines.push(`├─ API 端點: ${r.apis.join(", ") || "無"}`);
      lines.push(`├─ DB 資料表: ${r.tables.join(", ") || "無"}${r.foreignKeys.length > 0 ? ` (FK -> ${r.foreignKeys.join(", ")})` : ""}`);
      if (r.roles.length > 0) lines.push(`├─ 涉及角色: ${r.roles.join(", ")}`);
      if (r.externals.length > 0) lines.push(`├─ 外部整合: ${r.externals.join(", ")}`);
    }
    if (focusResult.riskReasons.length > 0) {
      lines.push("└─ 風險原因:");
      focusResult.riskReasons.forEach((reason, idx) => {
        const branch = idx === focusResult.riskReasons.length - 1 ? "   └─" : "   ├─";
        lines.push(`${branch} ${reason}`);
      });
    } else {
      lines.push("└─ 風險原因: 無明顯跨需求衝突或高風險訊號");
    }
    return lines.join("\n");
  }

  const s = riskMap.summary;
  lines.push(`sa-spec map — ${riskMap.projectName} 關聯與風險心智圖`);
  lines.push(
    `總覽: ${s.totalRequirements} 個需求 (已審核 ${s.approvedCount} / 草稿 ${s.draftCount}) | 🔴 高風險 ${s.highRiskCount} / 🟡 中風險 ${s.mediumRiskCount} / 🟢 低風險 ${s.lowRiskCount}`
  );
  if (s.totalRequirements === 0) {
    lines.push("目前 project/ 內尚無需求或草稿目錄。");
    return lines.join("\n");
  }

  if (riskMap.sharedApis.length > 0 || riskMap.sharedTables.length > 0) {
    lines.push("\n核心共享熱點 (Risk Hotspots):");
    for (const sa of riskMap.sharedApis) {
      lines.push(`  ├─ [API ${sa.severity}] ${sa.endpoint} ──▶ ${sa.dirs.join(", ")}`);
    }
    for (const st of riskMap.sharedTables) {
      lines.push(`  ├─ [DB  ${st.severity}] ${st.table} ──▶ ${st.dirs.join(", ")}`);
    }
  }

  lines.push("\n需求關聯與風險樹:");
  riskMap.requirements.forEach((r, idx) => {
    const isLast = idx === riskMap.requirements.length - 1;
    const prefix = isLast ? "└─" : "├─";
    const pad = isLast ? "   " : "│  ";
    lines.push(`${prefix} ${riskBadgeText(r.riskLevel)} (${r.riskScore}) ${r.dir} — ${r.title} [${r.status}]`);
    lines.push(`${pad}├─ API : ${r.apis.join(", ") || "無"}`);
    lines.push(`${pad}├─ DB  : ${r.tables.join(", ") || "無"}${r.foreignKeys.length > 0 ? ` (FK -> ${r.foreignKeys.join(", ")})` : ""}`);
    lines.push(`${pad}├─ 關聯: 直接 [${r.directNeighbors.join(", ") || "無"}]${r.indirectNeighbors.length > 0 ? ` | 2-hop [${r.indirectNeighbors.map((n) => `${n.dir} via ${n.via}`).join(", ")}]` : ""}`);
    if (r.roles.length > 0 || r.externals.length > 0) {
      lines.push(
        `${pad}├─ 維度: ${[r.roles.length > 0 ? `角色(${r.roles.join("/")})` : "", r.externals.length > 0 ? `整合(${r.externals.join("/")})` : ""].filter(Boolean).join(" | ")}`
      );
    }
    lines.push(`${pad}└─ 風險: ${r.riskReasons.join("；") || "無明顯跨需求風險"}`);
  });

  return lines.join("\n");
}

function sanitizeMindmapLabel(text) {
  return String(text || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[<>]/g, "")
    .trim();
}

const MAP_UI_COPY = {
  "zh-tw": {
    htmlLang: "zh-TW",
    mapSubtitle: "關聯與風險心智圖",
    htmlTitleSuffix: "需求關聯與風險心智圖",
    directNeighbor: "直接關聯",
    indirectHop: "2-hop 波及",
    riskLabel: "風險",
    dbHotspots: "核心共享資料表 (DB Hotspots)",
    apiHotspots: "共享 API 端點 (API Hotspots)",
    searchPlaceholder: "搜尋 REQ 編號、資料表、API 或角色...",
    filterAll: "全部",
    filterHigh: "🔴 高風險",
    filterMed: "🟡 中風險",
    filterLow: "🟢 低風險",
    resetBtn: "重設視角",
    backBtn: "← 返回",
    legendHigh: "高風險需求",
    legendMed: "中風險需求",
    legendLow: "低風險需求",
    legendHub: "共享 DB / API 熱點",
    legendHint: "實線 = 直接關聯 (1-hop) ｜ 點擊節點高亮爆炸半徑",
    kpiTotal: "需求總數",
    kpiHigh: "🔴 高風險",
    kpiMed: "🟡 中風險",
    kpiLow: "🟢 低風險",
    kpiSharedApi: "共享 API",
    overviewTitle: "專案風險總覽",
    overviewEmpty: "點擊左側任一需求、共享資料表或 API 節點，即可檢視 1-hop 直接影響、2-hop 連鎖爆炸半徑與風險原因。",
    hotspotsHeading: "🔥 核心共享熱點",
    allReqsHeading: "所有需求清單（依風險排序）",
    riskReasonsHeading: "風險原因",
    noRiskMsg: "無明顯跨需求風險",
    directHeading: "直接影響 (1-hop)",
    indirectHeading: "連鎖波及 (2-hop)",
    noneLabel: "無",
    apiHeading: "API 端點",
    dbHeading: "DB 資料表",
    rolesHeading: "角色與外部整合",
    sharedHubBadge: "共享熱點",
    hubReqsHeading: "直接相依需求"
  },
  en: {
    htmlLang: "en",
    mapSubtitle: "Dependency & Risk Mindmap",
    htmlTitleSuffix: "Dependency & Risk Map",
    directNeighbor: "Direct Links",
    indirectHop: "2-hop Impact",
    riskLabel: "Risk",
    dbHotspots: "Shared DB Tables (DB Hotspots)",
    apiHotspots: "Shared API Endpoints (API Hotspots)",
    searchPlaceholder: "Search REQ ID, table, API, or role...",
    filterAll: "All",
    filterHigh: "🔴 HIGH",
    filterMed: "🟡 MEDIUM",
    filterLow: "🟢 LOW",
    resetBtn: "Reset View",
    backBtn: "← Back",
    legendHigh: "High Risk REQ",
    legendMed: "Medium Risk REQ",
    legendLow: "Low Risk REQ",
    legendHub: "Shared DB / API Hotspot",
    legendHint: "Solid = Direct (1-hop) | Click node to highlight blast radius",
    kpiTotal: "Total REQs",
    kpiHigh: "🔴 High",
    kpiMed: "🟡 Medium",
    kpiLow: "🟢 Low",
    kpiSharedApi: "Shared API",
    overviewTitle: "Project Risk Overview",
    overviewEmpty: "Click any requirement, shared table, or API node to inspect its 1-hop dependencies, 2-hop blast radius, and risk reasons.",
    hotspotsHeading: "🔥 Core Shared Hotspots",
    allReqsHeading: "All Requirements (by Risk Score)",
    riskReasonsHeading: "Risk Reasons",
    noRiskMsg: "No significant cross-requirement risk",
    directHeading: "Direct Impact (1-hop)",
    indirectHeading: "Indirect Impact (2-hop)",
    noneLabel: "None",
    apiHeading: "API Endpoints",
    dbHeading: "DB Tables",
    rolesHeading: "Roles & Integrations",
    sharedHubBadge: "Shared Hotspot",
    hubReqsHeading: "Dependent Requirements"
  },
  "zh-cn": {
    htmlLang: "zh-CN",
    mapSubtitle: "关联与风险思维导图",
    htmlTitleSuffix: "需求关联与风险图谱",
    directNeighbor: "直接关联",
    indirectHop: "2-hop 波及",
    riskLabel: "风险",
    dbHotspots: "核心共享数据表 (DB Hotspots)",
    apiHotspots: "共享 API 端点 (API Hotspots)",
    searchPlaceholder: "搜索 REQ 编号、数据表、API 或角色...",
    filterAll: "全部",
    filterHigh: "🔴 高风险",
    filterMed: "🟡 中风险",
    filterLow: "🟢 低风险",
    resetBtn: "重置视角",
    backBtn: "← 返回",
    legendHigh: "高风险需求",
    legendMed: "中风险需求",
    legendLow: "低风险需求",
    legendHub: "共享 DB / API 热点",
    legendHint: "实线 = 直接关联 (1-hop) ｜ 点击节点高亮爆炸半径",
    kpiTotal: "需求总数",
    kpiHigh: "🔴 高风险",
    kpiMed: "🟡 中风险",
    kpiLow: "🟢 低风险",
    kpiSharedApi: "共享 API",
    overviewTitle: "项目风险总览",
    overviewEmpty: "点击左侧任意需求、共享数据表或 API 节点，即可查看 1-hop 直接影响、2-hop 连锁爆炸半径与风险原因。",
    hotspotsHeading: "🔥 核心共享热点",
    allReqsHeading: "所有需求列表（按风险排序）",
    riskReasonsHeading: "风险原因",
    noRiskMsg: "无明显跨需求风险",
    directHeading: "直接影响 (1-hop)",
    indirectHeading: "连锁波及 (2-hop)",
    noneLabel: "无",
    apiHeading: "API 端点",
    dbHeading: "DB 数据表",
    rolesHeading: "角色与外部集成",
    sharedHubBadge: "共享热点",
    hubReqsHeading: "直接依赖需求"
  },
  ja: {
    htmlLang: "ja",
    mapSubtitle: "関連・リスクマインドマップ",
    htmlTitleSuffix: "要件関連・リスクマップ",
    directNeighbor: "直接関連",
    indirectHop: "2-hop 波及",
    riskLabel: "リスク",
    dbHotspots: "共有 DB テーブル (DB Hotspots)",
    apiHotspots: "共有 API エンドポイント (API Hotspots)",
    searchPlaceholder: "REQ 番号・テーブル・API・ロールを検索...",
    filterAll: "すべて",
    filterHigh: "🔴 高リスク",
    filterMed: "🟡 中リスク",
    filterLow: "🟢 低リスク",
    resetBtn: "視点リセット",
    backBtn: "← 戻る",
    legendHigh: "高リスク要件",
    legendMed: "中リスク要件",
    legendLow: "低リスク要件",
    legendHub: "共有 DB / API ホットスポット",
    legendHint: "実線 = 直接関連 (1-hop) ｜ ノードクリックで影響範囲を強調",
    kpiTotal: "要件数",
    kpiHigh: "🔴 高リスク",
    kpiMed: "🟡 中リスク",
    kpiLow: "🟢 低リスク",
    kpiSharedApi: "共有 API",
    overviewTitle: "プロジェクトリスク概要",
    overviewEmpty: "左側の要件・共有テーブル・API ノードをクリックすると、1-hop 直接影響、2-hop 波及範囲、リスク理由を確認できます。",
    hotspotsHeading: "🔥 共有ホットスポット",
    allReqsHeading: "要件一覧（リスク順）",
    riskReasonsHeading: "リスク理由",
    noRiskMsg: "顕著な要件間リスクはありません",
    directHeading: "直接影響 (1-hop)",
    indirectHeading: "連鎖波及 (2-hop)",
    noneLabel: "なし",
    apiHeading: "API エンドポイント",
    dbHeading: "DB テーブル",
    rolesHeading: "ロール・外部連携",
    sharedHubBadge: "共有ホットスポット",
    hubReqsHeading: "直接依存要件"
  },
  ko: {
    htmlLang: "ko",
    mapSubtitle: "연관 및 리스크 마인드맵",
    htmlTitleSuffix: "요구사항 연관 및 리스크 맵",
    directNeighbor: "직접 연관",
    indirectHop: "2-hop 파급",
    riskLabel: "리스크",
    dbHotspots: "핵심 공유 테이블 (DB Hotspots)",
    apiHotspots: "공유 API 엔드포인트 (API Hotspots)",
    searchPlaceholder: "REQ 번호, 테이블, API 또는 역할 검색...",
    filterAll: "전체",
    filterHigh: "🔴 고위험",
    filterMed: "🟡 중위험",
    filterLow: "🟢 저위험",
    resetBtn: "뷰 초기화",
    backBtn: "← 뒤로",
    legendHigh: "고위험 요구사항",
    legendMed: "중위험 요구사항",
    legendLow: "저위험 요구사항",
    legendHub: "공유 DB / API 핫스팟",
    legendHint: "실선 = 직접 연관 (1-hop) ｜ 노드 클릭 시 폭발 반경 강조",
    kpiTotal: "요구사항 수",
    kpiHigh: "🔴 고위험",
    kpiMed: "🟡 중위험",
    kpiLow: "🟢 저위험",
    kpiSharedApi: "공유 API",
    overviewTitle: "프로젝트 리스크 요약",
    overviewEmpty: "왼쪽의 요구사항, 공유 테이블 또는 API 노드를 클릭하면 1-hop 직접 영향, 2-hop 연쇄 파급 반경 및 리스크 원인을 확인할 수 있습니다.",
    hotspotsHeading: "🔥 핵심 공유 핫스팟",
    allReqsHeading: "전체 요구사항 목록 (리스크순)",
    riskReasonsHeading: "리스크 원인",
    noRiskMsg: "뚜렷한 요구사항 간 리스크 없음",
    directHeading: "직접 영향 (1-hop)",
    indirectHeading: "연쇄 파급 (2-hop)",
    noneLabel: "없음",
    apiHeading: "API 엔드포인트",
    dbHeading: "DB 테이블",
    rolesHeading: "역할 및 외부 연동",
    sharedHubBadge: "공유 핫스팟",
    hubReqsHeading: "직접 의존 요구사항"
  }
};

function getMapUiCopy(langCode) {
  return MAP_UI_COPY[normalizeLangKey(langCode)] || MAP_UI_COPY["zh-tw"];
}

function buildMindmapPlantUml(riskMap) {
  const ui = getMapUiCopy(riskMap.lang);
  const colorMap = { HIGH: "#FEE2E2", MEDIUM: "#FEF3C7", LOW: "#DCFCE7" };
  const iconMap = { HIGH: "[HIGH]", MEDIUM: "[MED]", LOW: "[LOW]" };
  const lines = [
    "@startmindmap",
    `title ${sanitizeMindmapLabel(riskMap.projectName)} - ${ui.mapSubtitle}`,
    "",
    `* ${sanitizeMindmapLabel(riskMap.projectName)} (${riskMap.summary.totalRequirements} REQs)`
  ];

  // Right side: Requirements & their dependencies/risks
  const sortedReqs = [...riskMap.requirements].sort((a, b) => b.riskScore - a.riskScore || a.dir.localeCompare(b.dir));
  for (const r of sortedReqs) {
    const bg = colorMap[r.riskLevel] || "#F3F4F6";
    lines.push(`**[${bg}] ${iconMap[r.riskLevel]} ${sanitizeMindmapLabel(r.dir)} (${sanitizeMindmapLabel(r.title)}) [${sanitizeMindmapLabel(r.status)}]`);
    if (r.apis.length > 0) {
      lines.push(`*** API: ${sanitizeMindmapLabel(r.apis.join(", "))}`);
    }
    if (r.tables.length > 0) {
      lines.push(`*** DB: ${sanitizeMindmapLabel(r.tables.join(", "))}`);
    }
    if (r.foreignKeys.length > 0) {
      lines.push(`*** FK -> ${sanitizeMindmapLabel(r.foreignKeys.join(", "))}`);
    }
    if (r.directNeighbors.length > 0) {
      lines.push(`***[#FFE4E6] ${ui.directNeighbor}: ${sanitizeMindmapLabel(r.directNeighbors.join(", "))}`);
    }
    if (r.indirectNeighbors.length > 0) {
      lines.push(`***[#FEF9C3] ${ui.indirectHop}: ${sanitizeMindmapLabel(r.indirectNeighbors.map((n) => `${n.dir} via ${n.via}`).join(", "))}`);
    }
    if (r.riskReasons.length > 0) {
      lines.push(`*** ${ui.riskLabel} (${r.riskScore}): ${sanitizeMindmapLabel(r.riskReasons.slice(0, 3).join(" / "))}`);
    }
  }

  // Left side: Shared Risk Hotspots (Tables & APIs)
  if (riskMap.sharedTables.length > 0 || riskMap.sharedApis.length > 0) {
    lines.push("");
    lines.push("left side");
    if (riskMap.sharedTables.length > 0) {
      lines.push(`**[#FEE2E2] ${ui.dbHotspots}`);
      for (const st of riskMap.sharedTables) {
        const bg = st.severity === "HIGH" ? "#FECACA" : "#FDE68A";
        lines.push(`***[${bg}] ${sanitizeMindmapLabel(st.table)} (${st.dirs.length})`);
        for (const d of st.dirs) {
          lines.push(`**** ${sanitizeMindmapLabel(d)}`);
        }
      }
    }
    if (riskMap.sharedApis.length > 0) {
      lines.push(`**[#FEE2E2] ${ui.apiHotspots}`);
      for (const sa of riskMap.sharedApis) {
        const bg = sa.severity === "HIGH" ? "#FECACA" : "#FDE68A";
        lines.push(`***[${bg}] ${sanitizeMindmapLabel(sa.endpoint)} (${sa.dirs.length})`);
        for (const d of sa.dirs) {
          lines.push(`**** ${sanitizeMindmapLabel(d)}`);
        }
      }
    }
  }

  lines.push("@endmindmap", "");
  return lines.join("\n");
}

function buildInteractiveRiskMapHtml(riskMap) {
  const ui = getMapUiCopy(riskMap.lang);
  const safeJson = (obj) =>
    JSON.stringify(obj)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  const safeDataJson = safeJson(riskMap);
  const safeUiJson = safeJson(ui);
  const title = `${riskMap.projectName} — ${ui.htmlTitleSuffix}`;

  return `<!DOCTYPE html>
<html lang="${escapeHtmlForMap(ui.htmlLang)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlForMap(title)}</title>
  <style>
    :root {
      --bg: #0f172a; --panel: #1e293b; --card: #273549; --border: #334155;
      --text: #f1f5f9; --muted: #94a3b8;
      --high: #ef4444; --high-bg: rgba(239,68,68,.18);
      --med: #f59e0b; --med-bg: rgba(245,158,11,.18);
      --low: #22c55e; --low-bg: rgba(34,197,94,.18);
      --accent: #38bdf8; --purple: #a78bfa;
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang TC", "Microsoft JhengHei", "Segoe UI", sans-serif; background: var(--bg); color: var(--text); height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
    header { padding: 12px 20px; background: var(--panel); border-bottom: 1px solid var(--border); display: flex; flex-wrap: wrap; align-items: center; gap: 14px; justify-content: space-between; }
    header h1 { margin: 0; font-size: 17px; display: flex; align-items: center; gap: 8px; }
    .kpis { display: flex; gap: 8px; flex-wrap: wrap; font-size: 12px; }
    .kpi { padding: 4px 10px; border-radius: 999px; background: var(--card); border: 1px solid var(--border); }
    .kpi.high { background: var(--high-bg); border-color: var(--high); color: #fca5a5; }
    .kpi.med { background: var(--med-bg); border-color: var(--med); color: #fcd34d; }
    .kpi.low { background: var(--low-bg); border-color: var(--low); color: #86efac; }
    .toolbar { padding: 10px 20px; background: #162032; border-bottom: 1px solid var(--border); display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .toolbar input { background: var(--panel); border: 1px solid var(--border); color: var(--text); padding: 6px 12px; border-radius: 6px; width: 260px; font-size: 13px; }
    .btn { background: var(--card); border: 1px solid var(--border); color: var(--text); padding: 5px 11px; border-radius: 6px; cursor: pointer; font-size: 12px; }
    .btn.active { border-color: var(--accent); background: rgba(56,189,248,.18); color: #7dd3fc; }
    .btn:hover { filter: brightness(1.15); }
    main { flex: 1; display: flex; min-height: 0; }
    #canvas-wrap { flex: 1; position: relative; overflow: hidden; background: radial-gradient(circle at center, #17253d 0%, #0f172a 75%); }
    svg { width: 100%; height: 100%; cursor: grab; display: block; }
    svg:active { cursor: grabbing; }
    .legend { position: absolute; left: 14px; bottom: 14px; background: rgba(15,23,42,.88); border: 1px solid var(--border); padding: 8px 12px; border-radius: 8px; font-size: 11px; color: var(--muted); display: flex; gap: 12px; flex-wrap: wrap; pointer-events: none; }
    .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
    aside { width: 370px; max-width: 42vw; background: var(--panel); border-left: 1px solid var(--border); overflow-y: auto; padding: 16px; }
    aside h2 { margin: 0 0 8px 0; font-size: 16px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; margin-right: 6px; }
    .badge.HIGH { background: var(--high-bg); color: #fca5a5; border: 1px solid var(--high); }
    .badge.MEDIUM { background: var(--med-bg); color: #fcd34d; border: 1px solid var(--med); }
    .badge.LOW { background: var(--low-bg); color: #86efac; border: 1px solid var(--low); }
    .badge.HUB { background: rgba(167,139,250,.18); color: #ddd6fe; border: 1px solid var(--purple); }
    .sec { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--border); }
    .sec h3 { margin: 0 0 6px 0; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
    .chip { display: inline-block; background: var(--card); border: 1px solid var(--border); padding: 3px 8px; border-radius: 5px; font-size: 12px; margin: 2px 4px 2px 0; cursor: pointer; }
    .chip:hover { border-color: var(--accent); }
    .chip.hop1 { border-color: var(--high); background: var(--high-bg); }
    .chip.hop2 { border-color: var(--med); background: var(--med-bg); }
    ul.reasons { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.55; }
    .empty { color: var(--muted); font-size: 13px; }
    .node-group { cursor: pointer; transition: opacity .15s; }
    .node-group.dimmed { opacity: .18; }
    .edge-line { transition: opacity .15s; pointer-events: none; }
    .edge-line.dimmed { opacity: .08; }
  </style>
</head>
<body>
  <header>
    <div style="display:flex;align-items:center;gap:10px">
      <button class="btn" id="standaloneBackBtn" type="button" style="display:none">${escapeHtmlForMap(ui.backBtn || "← 返回")}</button>
      <h1><span>🧭</span> ${escapeHtmlForMap(title)}</h1>
    </div>
    <div class="kpis" id="kpis"></div>
  </header>
  <div class="toolbar">
    <input id="search" type="search" placeholder="${escapeHtmlForMap(ui.searchPlaceholder)}" />
    <button class="btn active" data-filter="ALL">${escapeHtmlForMap(ui.filterAll)}</button>
    <button class="btn" data-filter="HIGH">${escapeHtmlForMap(ui.filterHigh)}</button>
    <button class="btn" data-filter="MEDIUM">${escapeHtmlForMap(ui.filterMed)}</button>
    <button class="btn" data-filter="LOW">${escapeHtmlForMap(ui.filterLow)}</button>
    <button class="btn" id="resetBtn">${escapeHtmlForMap(ui.resetBtn)}</button>
  </div>
  <main>
    <div id="canvas-wrap">
      <svg id="svg" viewBox="-640 -420 1280 840"></svg>
      <div class="legend">
        <span><i class="dot" style="background:#ef4444"></i>${escapeHtmlForMap(ui.legendHigh)}</span>
        <span><i class="dot" style="background:#f59e0b"></i>${escapeHtmlForMap(ui.legendMed)}</span>
        <span><i class="dot" style="background:#22c55e"></i>${escapeHtmlForMap(ui.legendLow)}</span>
        <span><i class="dot" style="background:#a78bfa"></i>${escapeHtmlForMap(ui.legendHub)}</span>
        <span>${escapeHtmlForMap(ui.legendHint)}</span>
      </div>
    </div>
    <aside id="inspector"></aside>
  </main>
  <script>
    const DATA = ${safeDataJson};
    const UI = ${safeUiJson};
    const svg = document.getElementById("svg");
    const inspector = document.getElementById("inspector");
    const kpis = document.getElementById("kpis");
    const searchEl = document.getElementById("search");
    let activeFilter = "ALL";
    let selectedId = null;
    let viewBox = { x: -640, y: -420, w: 1280, h: 840 };

    const esc = (s) => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
    const riskColor = (lvl) => lvl === "HIGH" ? "#ef4444" : lvl === "MEDIUM" ? "#f59e0b" : "#22c55e";

    // Render KPIs
    const s = DATA.summary;
    kpis.innerHTML = [
      '<span class="kpi">' + esc(UI.kpiTotal) + ' ' + s.totalRequirements + '</span>',
      '<span class="kpi high">' + esc(UI.kpiHigh) + ' ' + s.highRiskCount + '</span>',
      '<span class="kpi med">' + esc(UI.kpiMed) + ' ' + s.mediumRiskCount + '</span>',
      '<span class="kpi low">' + esc(UI.kpiLow) + ' ' + s.lowRiskCount + '</span>',
      '<span class="kpi">' + esc(UI.kpiSharedApi) + ' ' + s.sharedApiCount + ' / DB ' + s.sharedTableCount + '</span>'
    ].join("");

    // Build radial mind-map layout: Center Project -> Inner Ring Shared Hubs -> Outer Ring Requirements
    const nodes = [];
    const links = [];
    const nodeMap = new Map();

    const rootNode = { id: "__ROOT__", kind: "root", label: DATA.projectName, x: 0, y: 0, r: 44, color: "#38bdf8" };
    nodes.push(rootNode); nodeMap.set(rootNode.id, rootNode);

    const hubs = [
      ...DATA.sharedTables.map((t) => ({ id: "DB:" + t.table, kind: "table", label: "DB: " + t.table, dirs: t.dirs, severity: t.severity })),
      ...DATA.sharedApis.map((a) => ({ id: "API:" + a.endpoint, kind: "api", label: a.endpoint, dirs: a.dirs, severity: a.severity }))
    ];
    hubs.forEach((h, i) => {
      const ang = (Math.PI * 2 * i) / Math.max(1, hubs.length) - Math.PI / 2;
      const rad = 165;
      const node = { ...h, x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r: 26, color: "#a78bfa" };
      nodes.push(node); nodeMap.set(node.id, node);
      links.push({ from: rootNode.id, to: node.id, kind: "root", label: "" });
    });

    const reqs = DATA.requirements;
    reqs.forEach((r, i) => {
      const ang = (Math.PI * 2 * i) / Math.max(1, reqs.length) - Math.PI / 3;
      const rad = hubs.length > 0 ? 315 : 220;
      const node = { id: r.dir, kind: "req", label: r.dir, sub: r.title, data: r, x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r: 30, color: riskColor(r.riskLevel) };
      nodes.push(node); nodeMap.set(node.id, node);
      if (hubs.length === 0) {
        links.push({ from: rootNode.id, to: node.id, kind: "root", label: "" });
      }
    });

    hubs.forEach((h) => {
      h.dirs.forEach((d) => {
        if (nodeMap.has(d)) links.push({ from: h.id, to: d, kind: "hub", label: h.label });
      });
    });

    DATA.edges.forEach((e) => {
      if (e.type === "foreign_key" || e.type === "req_ref") {
        if (nodeMap.has(e.from) && nodeMap.has(e.to)) {
          links.push({ from: e.from, to: e.to, kind: e.type, label: e.via });
        }
      }
    });

    // Connect isolated requirements to root so mind map stays connected
    const connectedReqs = new Set(links.flatMap((l) => [l.from, l.to]));
    reqs.forEach((r) => {
      if (!connectedReqs.has(r.dir)) {
        links.push({ from: rootNode.id, to: r.dir, kind: "root", label: "" });
      }
    });

    function getHighlightSet(id) {
      if (!id || id === "__ROOT__") return null;
      const set = new Set([id]);
      const n = nodeMap.get(id);
      if (!n) return set;
      if (n.kind === "req") {
        n.data.directNeighbors.forEach((d) => set.add(d));
        n.data.indirectNeighbors.forEach((x) => set.add(x.dir));
        hubs.forEach((h) => {
          if (h.dirs.includes(id) || h.dirs.filter((d) => set.has(d)).length >= 2) {
            set.add(h.id);
          }
        });
      } else if (n.kind === "table" || n.kind === "api") {
        n.dirs.forEach((d) => {
          set.add(d);
          const rn = nodeMap.get(d);
          if (rn && rn.data) rn.data.directNeighbors.forEach((n2) => set.add(n2));
        });
      }
      return set;
    }

    function renderGraph() {
      svg.setAttribute("viewBox", [viewBox.x, viewBox.y, viewBox.w, viewBox.h].join(" "));
      const q = searchEl.value.trim().toLowerCase();
      const hl = getHighlightSet(selectedId);

      const matchesSearch = (n) => {
        if (!q) return true;
        if (n.label.toLowerCase().includes(q) || (n.sub || "").toLowerCase().includes(q)) return true;
        if (n.kind === "req") {
          const hay = [...n.data.apis, ...n.data.tables, ...n.data.roles, ...n.data.externals, ...n.data.riskReasons].join(" ").toLowerCase();
          return hay.includes(q);
        }
        return false;
      };

      const matchesFilter = (n) => {
        if (activeFilter === "ALL" || n.kind !== "req") return true;
        return n.data.riskLevel === activeFilter;
      };

      const isNodeVisible = (n) => (!hl || hl.has(n.id)) && matchesSearch(n) && matchesFilter(n);

      let out = "";
      links.forEach((l) => {
        const a = nodeMap.get(l.from), b = nodeMap.get(l.to);
        if (!a || !b) return;
        const dim = (hl && !(hl.has(l.from) && hl.has(l.to))) || !isNodeVisible(a) || !isNodeVisible(b);
        const stroke = l.kind === "hub" ? "#a78bfa" : l.kind === "foreign_key" ? "#f59e0b" : l.kind === "req_ref" ? "#38bdf8" : "#475569";
        const dash = l.kind === "req_ref" ? ' stroke-dasharray="5,4"' : l.kind === "foreign_key" ? ' stroke-dasharray="8,3"' : "";
        out += '<line class="edge-line' + (dim ? " dimmed" : "") + '" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + stroke + '" stroke-width="' + (l.kind === "root" ? 1.4 : 2.2) + '" stroke-opacity="0.72"' + dash + ' />';
      });

      nodes.forEach((n) => {
        const dim = !isNodeVisible(n);
        const isSel = selectedId === n.id;
        out += '<g class="node-group' + (dim ? " dimmed" : "") + '" data-id="' + esc(n.id) + '" transform="translate(' + n.x + ',' + n.y + ')">';
        out += '<circle r="' + n.r + '" fill="' + n.color + '" fill-opacity="0.22" stroke="' + n.color + '" stroke-width="' + (isSel ? 3.5 : 2) + '" />';
        out += '<text y="' + (n.sub ? -3 : 4) + '" text-anchor="middle" fill="#f8fafc" font-size="' + (n.kind === "root" ? 13 : 11) + '" font-weight="600">' + esc(n.label.length > 22 ? n.label.slice(0, 20) + "…" : n.label) + '</text>';
        if (n.sub) {
          out += '<text y="12" text-anchor="middle" fill="#cbd5e1" font-size="9.5">' + esc(n.sub.length > 18 ? n.sub.slice(0, 16) + "…" : n.sub) + '</text>';
        }
        out += "</g>";
      });
      svg.innerHTML = out;
      svg.querySelectorAll(".node-group").forEach((g) => {
        g.addEventListener("click", () => {
          const id = g.getAttribute("data-id");
          selectedId = selectedId === id ? null : id;
          renderGraph();
          renderInspector();
        });
      });
    }

    function renderInspector() {
      if (!selectedId || selectedId === "__ROOT__") {
        let html = '<h2>' + esc(UI.overviewTitle) + '</h2>';
        html += '<p class="empty">' + esc(UI.overviewEmpty) + '</p>';
        if (DATA.sharedTables.length || DATA.sharedApis.length) {
          html += '<div class="sec"><h3>' + esc(UI.hotspotsHeading) + '</h3>';
          DATA.sharedTables.forEach((t) => { html += '<span class="chip hop1" data-jump="DB:' + esc(t.table) + '">DB: ' + esc(t.table) + ' (' + t.dirs.length + ')</span>'; });
          DATA.sharedApis.forEach((a) => { html += '<span class="chip hop1" data-jump="API:' + esc(a.endpoint) + '">' + esc(a.endpoint) + ' (' + a.dirs.length + ')</span>'; });
          html += '</div>';
        }
        html += '<div class="sec"><h3>' + esc(UI.allReqsHeading) + '</h3>';
        [...DATA.requirements].sort((a,b) => b.riskScore - a.riskScore).forEach((r) => {
          html += '<div style="margin-bottom:6px"><span class="badge ' + r.riskLevel + '">' + r.riskLevel + ' ' + r.riskScore + '</span><span class="chip" data-jump="' + esc(r.dir) + '">' + esc(r.dir) + '</span></div>';
        });
        html += '</div>';
        inspector.innerHTML = html;
      } else {
        const n = nodeMap.get(selectedId);
        if (n && n.kind === "req") {
          const r = n.data;
          let html = '<h2>' + esc(r.dir) + '</h2>';
          html += '<div><span class="badge ' + r.riskLevel + '">' + r.riskLevel + ' (' + r.riskScore + '/100)</span><span class="badge HUB">' + esc(r.status) + '</span></div>';
          html += '<p style="margin:8px 0 0;font-size:13px;color:#cbd5e1">' + esc(r.title) + '</p>';
          html += '<div class="sec"><h3>' + esc(UI.riskReasonsHeading) + '</h3>' + (r.riskReasons.length ? '<ul class="reasons">' + r.riskReasons.map((x) => '<li>' + esc(x) + '</li>').join("") + '</ul>' : '<p class="empty">' + esc(UI.noRiskMsg) + '</p>') + '</div>';
          html += '<div class="sec"><h3>' + esc(UI.directHeading) + '</h3>' + (r.directNeighbors.length ? r.directNeighbors.map((d) => '<span class="chip hop1" data-jump="' + esc(d) + '">' + esc(d) + '</span>').join("") : '<p class="empty">' + esc(UI.noneLabel) + '</p>') + '</div>';
          html += '<div class="sec"><h3>' + esc(UI.indirectHeading) + '</h3>' + (r.indirectNeighbors.length ? r.indirectNeighbors.map((x) => '<span class="chip hop2" data-jump="' + esc(x.dir) + '">' + esc(x.dir) + ' (via ' + esc(x.via) + ')</span>').join("") : '<p class="empty">' + esc(UI.noneLabel) + '</p>') + '</div>';
          html += '<div class="sec"><h3>' + esc(UI.apiHeading) + '</h3>' + (r.apis.length ? r.apis.map((a) => '<span class="chip">' + esc(a) + '</span>').join("") : '<p class="empty">' + esc(UI.noneLabel) + '</p>') + '</div>';
          html += '<div class="sec"><h3>' + esc(UI.dbHeading) + '</h3>' + (r.tables.length ? r.tables.map((t) => '<span class="chip">' + esc(t) + '</span>').join("") : '<p class="empty">' + esc(UI.noneLabel) + '</p>') + (r.foreignKeys.length ? '<div style="margin-top:6px;font-size:12px;color:#fcd34d">FK → ' + esc(r.foreignKeys.join(", ")) + '</div>' : '') + '</div>';
          if (r.roles.length || r.externals.length) {
            html += '<div class="sec"><h3>' + esc(UI.rolesHeading) + '</h3>' + [...r.roles.map((x) => '<span class="chip">👤 ' + esc(x) + '</span>'), ...r.externals.map((x) => '<span class="chip">🔌 ' + esc(x) + '</span>')].join("") + '</div>';
          }
          inspector.innerHTML = html;
        } else if (n) {
          let html = '<h2>' + esc(n.label) + '</h2><div><span class="badge ' + (n.severity === "HIGH" ? "HIGH" : "MEDIUM") + '">' + esc(UI.sharedHubBadge) + ' ' + esc(n.severity) + '</span></div>';
          html += '<div class="sec"><h3>' + esc(UI.hubReqsHeading) + ' (' + n.dirs.length + ')</h3>' + n.dirs.map((d) => '<span class="chip hop1" data-jump="' + esc(d) + '">' + esc(d) + '</span>').join("") + '</div>';
          inspector.innerHTML = html;
        }
      }
      inspector.querySelectorAll("[data-jump]").forEach((el) => {
        el.addEventListener("click", () => {
          selectedId = el.getAttribute("data-jump");
          renderGraph();
          renderInspector();
        });
      });
    }

    // Pan & Zoom
    let dragging = false, startPt = null;
    svg.addEventListener("mousedown", (e) => { if (e.target === svg) { dragging = true; startPt = { x: e.clientX, y: e.clientY, vx: viewBox.x, vy: viewBox.y }; } });
    window.addEventListener("mousemove", (e) => {
      if (!dragging || !startPt) return;
      const scale = viewBox.w / svg.clientWidth;
      viewBox.x = startPt.vx - (e.clientX - startPt.x) * scale;
      viewBox.y = startPt.vy - (e.clientY - startPt.y) * scale;
      svg.setAttribute("viewBox", [viewBox.x, viewBox.y, viewBox.w, viewBox.h].join(" "));
    });
    window.addEventListener("mouseup", () => { dragging = false; });
    svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.1 : 0.9;
      const nw = Math.min(6400, Math.max(320, viewBox.w * factor));
      const nh = (nw / viewBox.w) * viewBox.h;
      viewBox.x -= (nw - viewBox.w) / 2;
      viewBox.y -= (nh - viewBox.h) / 2;
      viewBox.w = nw; viewBox.h = nh;
      svg.setAttribute("viewBox", [viewBox.x, viewBox.y, viewBox.w, viewBox.h].join(" "));
    }, { passive: false });

    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-filter]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeFilter = btn.getAttribute("data-filter");
        renderGraph();
      });
    });
    searchEl.addEventListener("input", renderGraph);
    document.getElementById("resetBtn").addEventListener("click", () => {
      selectedId = null; activeFilter = "ALL"; searchEl.value = "";
      viewBox = { x: -640, y: -420, w: 1280, h: 840 };
      document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-filter") === "ALL"));
      renderGraph(); renderInspector();
    });

    const backBtn = document.getElementById("standaloneBackBtn");
    if (backBtn && window.self === window.top && (window.history.length > 1 || document.referrer)) {
      backBtn.style.display = "inline-block";
      backBtn.addEventListener("click", () => {
        if (window.history.length > 1) window.history.back();
        else if (document.referrer) window.location.href = document.referrer;
      });
    }

    renderGraph();
    renderInspector();
  </script>
</body>
</html>
`;
}

function formatRiskMapMarkdownSummary(riskMap) {
  const lines = [];
  const s = riskMap.summary;
  lines.push(
    `- 風險分佈: 🔴 高風險 ${s.highRiskCount} / 🟡 中風險 ${s.mediumRiskCount} / 🟢 低風險 ${s.lowRiskCount}（共 ${s.totalRequirements} 個需求）`
  );
  if (riskMap.requirements.length > 0) {
    lines.push("| 需求目錄 | 風險評級 | 直接關聯 (1-hop) | 連鎖波及 (2-hop) | 主要風險原因 |");
    lines.push("|---|---|---|---|---|");
    for (const r of riskMap.requirements) {
      const indirectStr =
        r.indirectNeighbors.length > 0
          ? r.indirectNeighbors.map((n) => `${n.dir} via ${n.via}`).join(", ")
          : "-";
      lines.push(
        `| \`${r.dir}\` | ${riskBadgeText(r.riskLevel)} (${r.riskScore}) | ${r.directNeighbors.join(", ") || "-"} | ${indirectStr} | ${r.riskReasons.slice(0, 2).join("；") || "-"} |`
      );
    }
  }
  return lines;
}

module.exports = {
  extractForeignKeys,
  extractReqReferences,
  buildRiskMap,
  queryFocusBlastRadius,
  formatTerminalMap,
  buildMindmapPlantUml,
  buildInteractiveRiskMapHtml,
  formatRiskMapMarkdownSummary
};
