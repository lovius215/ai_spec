const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const { URL } = require("url");
const { markdownToHtmlBody, renderPlantUmlToSvg, escapeHtml } = require("./pdf");
const {
  detectProjectLanguage,
  extractStatusFromContent,
  extractSpecVersion,
  extractSrsMetadata,
  extractDeprecationMeta
} = require("./i18n");
const {
  DEPRECATED_DIR_NAME,
  isExistingDir,
  isExistingFile,
  isReqDirName,
  isDraftSpecDir,
  inspectOpenApiPathsAndRefs
} = require("./validator");
const { buildRiskMap, buildInteractiveRiskMapHtml } = require("./map");
const { getOption } = require("./instructions");

function getWorkspacesRegistryPath() {
  if (process.env.SA_SPEC_UI_WORKSPACES_FILE) {
    return path.resolve(process.env.SA_SPEC_UI_WORKSPACES_FILE);
  }
  return path.join(os.homedir(), ".sa-spec", "workspaces.json");
}

function isValidSaSpecWorkspace(dirPath) {
  if (!dirPath) return false;
  try {
    const abs = path.resolve(dirPath);
    return isExistingDir(abs) && isExistingDir(path.join(abs, "project"));
  } catch (_) {
    return false;
  }
}

function loadRegisteredWorkspaces(initialCwd) {
  const regPath = getWorkspacesRegistryPath();
  const list = [];
  const seen = new Set();

  const addIfValid = (p) => {
    if (!p) return;
    const abs = path.resolve(String(p));
    if (seen.has(abs) || !isValidSaSpecWorkspace(abs)) return;
    seen.add(abs);
    list.push(abs);
  };

  addIfValid(initialCwd);

  try {
    if (isExistingFile(regPath)) {
      const parsed = JSON.parse(fs.readFileSync(regPath, "utf8"));
      if (Array.isArray(parsed)) {
        for (const item of parsed) addIfValid(item);
      }
    }
  } catch (_) {}

  return list;
}

function saveRegisteredWorkspaces(workspaces) {
  const regPath = getWorkspacesRegistryPath();
  fs.mkdirSync(path.dirname(regPath), { recursive: true });
  fs.writeFileSync(regPath, `${JSON.stringify(workspaces, null, 2)}\n`, "utf8");
}

function registerWorkspace(wsPath) {
  if (process.env.SA_SPEC_NO_UI_REGISTER === "1") {
    return { ok: false, status: "disabled" };
  }
  if (!isValidSaSpecWorkspace(wsPath)) {
    return { ok: false, status: "invalid" };
  }
  const abs = path.resolve(String(wsPath));
  const current = loadRegisteredWorkspaces(null);
  if (current.includes(abs)) {
    return { ok: true, status: "exists" };
  }
  current.push(abs);
  try {
    saveRegisteredWorkspaces(current);
    return { ok: true, status: "added" };
  } catch (_) {
    return { ok: false, status: "error" };
  }
}

function resolveAllowedWorkspace(requestedPath, initialCwd) {
  const allowed = loadRegisteredWorkspaces(initialCwd);
  if (!requestedPath) {
    return allowed[0] || (isExistingDir(initialCwd) ? path.resolve(initialCwd) : null);
  }
  const abs = path.resolve(String(requestedPath));
  if (allowed.includes(abs)) return abs;
  return null;
}

function summarizeWorkspace(wsPath) {
  const langCfg = detectProjectLanguage(wsPath);
  const projectDir = path.join(wsPath, "project");
  let reqCount = 0;
  if (isExistingDir(projectDir)) {
    for (const entry of fs.readdirSync(projectDir, { withFileTypes: true })) {
      if (entry.isDirectory() && (isReqDirName(entry.name) || isDraftSpecDir(path.join(projectDir, entry.name), entry.name))) {
        reqCount += 1;
      }
    }
  }
  return {
    path: wsPath,
    name: path.basename(wsPath) || wsPath,
    lang: langCfg.code,
    reqCount
  };
}

function readMarkdownDoc(filePath, options = {}) {
  const wsRoot = options && options.wsRoot ? options.wsRoot : null;
  if (!isExistingFile(filePath) || (wsRoot && !isPathInsideRealRoot(wsRoot, filePath))) {
    return { exists: false, raw: "", html: "" };
  }
  const raw = fs.readFileSync(filePath, "utf8");
  return {
    exists: true,
    raw,
    html: markdownToHtmlBody(raw, { noUmlRender: true, ...options })
  };
}

function collectRequirementsList(wsPath, riskMap) {
  const projectDir = path.join(wsPath, "project");
  const riskByDir = new Map((riskMap && Array.isArray(riskMap.requirements) ? riskMap.requirements : []).map((r) => [r.dir, r]));
  const active = [];
  const deprecated = [];

  if (!isExistingDir(projectDir) || !isPathInsideRealRoot(wsPath, projectDir)) return { active, deprecated };

  const readReqSummary = (dirAbs, dirName, isDeprecated) => {
    const readSafeFile = (fAbs) =>
      isExistingFile(fAbs) && isPathInsideRealRoot(wsPath, fAbs) ? fs.readFileSync(fAbs, "utf8") : "";
    const srsRaw = readSafeFile(path.join(dirAbs, "srs.md"));
    const handoffRaw = readSafeFile(path.join(dirAbs, "handoff.md"));
    const historyRaw = readSafeFile(path.join(dirAbs, "history.md"));
    const meta = extractSrsMetadata(srsRaw);
    const idMatch = dirName.match(/^(REQ-\d+)/i);
    const id = idMatch ? idMatch[1].toUpperCase() : "DRAFT";
    const isDraft = !idMatch;
    const status = meta.status || extractStatusFromContent(handoffRaw) || "-";
    const umlDir = path.join(dirAbs, "uml");
    const umlFiles = isExistingDir(umlDir) && isPathInsideRealRoot(wsPath, umlDir)
      ? fs
          .readdirSync(umlDir)
          .filter((f) => {
            const p = path.join(umlDir, f);
            return f.toLowerCase().endsWith(".puml") && isExistingFile(p) && isPathInsideRealRoot(wsPath, p);
          })
          .sort()
      : [];
    const risk = riskByDir.get(dirName);
    const depMeta = isDeprecated ? extractDeprecationMeta(handoffRaw, historyRaw) : null;

    return {
      dir: dirName,
      id,
      title: meta.title || dirName,
      description: meta.description || "",
      status,
      externalRef: meta.externalRef || "",
      isDraft,
      isDeprecated,
      umlCount: umlFiles.length,
      riskLevel: risk ? risk.riskLevel : null,
      riskScore: risk ? risk.riskScore : 0,
      deprecatedDate: depMeta ? depMeta.date : "",
      deprecatedReason: depMeta ? depMeta.reason : ""
    };
  };

  for (const entry of fs.readdirSync(projectDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue;
    const dirAbs = path.join(projectDir, entry.name);
    if (entry.name === DEPRECATED_DIR_NAME) {
      for (const depEntry of fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!depEntry.isDirectory()) continue;
        deprecated.push(readReqSummary(path.join(dirAbs, depEntry.name), depEntry.name, true));
      }
      continue;
    }
    if (isReqDirName(entry.name) || isDraftSpecDir(dirAbs, entry.name)) {
      active.push(readReqSummary(dirAbs, entry.name, false));
    }
  }

  return { active, deprecated };
}

function getProjectPayload(wsPath) {
  const projectDir = path.join(wsPath, "project");
  const langCfg = detectProjectLanguage(wsPath);
  const sysSpecAbs = path.join(projectDir, "system-spec.md");
  const sysSpecRaw = isExistingFile(sysSpecAbs) && isPathInsideRealRoot(wsPath, sysSpecAbs)
    ? fs.readFileSync(sysSpecAbs, "utf8")
    : "";
  const riskMap = buildRiskMap(wsPath);
  const { active, deprecated } = collectRequirementsList(wsPath, riskMap);

  return {
    workspace: wsPath,
    projectName: path.basename(wsPath) || wsPath,
    lang: langCfg.code,
    langLabel: langCfg.label,
    specVersion: extractSpecVersion(sysSpecRaw) || "-",
    systemStatus: extractStatusFromContent(sysSpecRaw) || "-",
    summary: {
      activeCount: active.filter((r) => !r.isDraft).length,
      draftCount: active.filter((r) => r.isDraft).length,
      deprecatedCount: deprecated.length,
      highRiskCount: riskMap.summary.highRiskCount,
      mediumRiskCount: riskMap.summary.mediumRiskCount,
      lowRiskCount: riskMap.summary.lowRiskCount
    },
    requirements: active,
    deprecatedRequirements: deprecated,
    docs: {
      systemSpec: readMarkdownDoc(sysSpecAbs, { wsRoot: wsPath }),
      index: readMarkdownDoc(path.join(projectDir, "index.md"), { wsRoot: wsPath }),
      refs: readMarkdownDoc(path.join(projectDir, "refs.md"), { wsRoot: wsPath }),
      masterSchema: readMarkdownDoc(path.join(projectDir, "master-schema.md"), { wsRoot: wsPath })
    }
  };
}

function isSafeChildDirName(name) {
  if (!name || typeof name !== "string") return false;
  if (name.includes("..") || name.includes("/") || name.includes("\\")) return false;
  return path.basename(name) === name;
}

function stripYamlScalarQuotes(raw) {
  const trimmed = String(raw || "").trim();
  const dqMatch = trimmed.match(/^"((?:\\.|[^"\\])*)"(?:\s+#.*)?$/);
  if (dqMatch) {
    return dqMatch[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  const sqMatch = trimmed.match(/^'((?:''|[^'])*)'(?:\s+#.*)?$/);
  if (sqMatch) {
    return sqMatch[1].replace(/''/g, "'");
  }
  return trimmed.replace(/\s+#.*$/, "").trim();
}

function parseInlineFlowPairs(flowText) {
  const out = {};
  const text = String(flowText || "").trim();
  const inner = text.startsWith("{") && text.endsWith("}") ? text.slice(1, -1) : text;
  const parts = [];
  let current = "";
  let depth = 0;
  let quote = null;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      current += ch;
      if (ch === quote && inner[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === "{" || ch === "[") {
      depth += 1;
      current += ch;
    } else if (ch === "}" || ch === "]") {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());

  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx <= 0) continue;
    const key = part.slice(0, colonIdx).trim();
    const valRaw = part.slice(colonIdx + 1).trim();
    out[key] = stripYamlScalarQuotes(valRaw);
  }
  return out;
}

function parseOpenApiDetails(openapiRaw) {
  const info = { title: "", version: "", description: "" };
  const endpoints = [];
  const schemas = [];
  if (!openapiRaw) return { info, endpoints, schemas };

  const lines = String(openapiRaw).split(/\r?\n/);
  const HTTP_METHODS = new Set(["get", "put", "post", "delete", "options", "head", "patch", "trace"]);
  let topSection = "";
  let pathIndent = -1;
  let opIndent = -1;
  let currentPath = "";
  let currentOp = null;
  let inResponses = false;
  let responsesIndent = -1;
  let respCodeIndent = -1;
  let currentResp = null;

  let schemasIndent = -1;
  let schemaNameIndent = -1;
  let schemaSectionIndent = -1;
  let propNameIndent = -1;
  let inSchemas = false;
  let currentSchema = null;
  let inProperties = false;
  let currentProp = null;
  let inRequiredList = false;

  let blockTarget = null; // { indent, assign(text) }
  let blockLines = [];
  const flushBlock = () => {
    if (blockTarget) {
      const joined = blockLines.join(" ").replace(/\s+/g, " ").trim();
      if (joined) blockTarget.assign(joined);
    }
    blockTarget = null;
    blockLines = [];
  };

  for (const rawLine of lines) {
    const indent = (rawLine.match(/^ */) || [""])[0].length;
    const trimmed = rawLine.trim();

    if (blockTarget) {
      if (!trimmed) {
        blockLines.push("");
        continue;
      }
      if (indent > blockTarget.indent) {
        blockLines.push(trimmed);
        continue;
      }
      flushBlock();
    }

    if (!trimmed || /^\s*#/.test(rawLine)) continue;

    if (indent === 0) {
      const topMatch = trimmed.match(/^([a-zA-Z0-9_-]+)\s*:/);
      topSection = topMatch ? topMatch[1] : "";
      pathIndent = -1;
      opIndent = -1;
      currentPath = "";
      currentOp = null;
      inResponses = false;
      responsesIndent = -1;
      respCodeIndent = -1;
      inSchemas = false;
      schemasIndent = -1;
      schemaNameIndent = -1;
      schemaSectionIndent = -1;
      propNameIndent = -1;
      currentSchema = null;
      inProperties = false;
      currentProp = null;
      inRequiredList = false;
      continue;
    }

    if (topSection === "info") {
      const kv = trimmed.match(/^(title|version|description)\s*:\s*(.*)$/);
      if (kv) {
        const rawVal = kv[2].replace(/\s+#.*$/, "").trim();
        if (/^[|>][+-]?\d*$/.test(rawVal)) {
          blockTarget = { indent, assign: (t) => { info[kv[1]] = t; } };
        } else {
          info[kv[1]] = stripYamlScalarQuotes(kv[2]);
        }
      }
      continue;
    }

    if (topSection === "paths") {
      if (pathIndent === -1 || indent <= pathIndent) {
        let parsedPath = null;
        const dqPath = trimmed.match(/^"((?:\\.|[^"\\])+)"\s*:(?:\s|$)/);
        const sqPath = trimmed.match(/^'((?:''|[^'])+)'\s*:(?:\s|$)/);
        const plainPath = trimmed.match(/^(\/[^\s#]*?)\s*:(?:\s|$)/);
        if (dqPath && dqPath[1].startsWith("/")) parsedPath = dqPath[1].trim();
        else if (sqPath && sqPath[1].startsWith("/")) parsedPath = sqPath[1].replace(/''/g, "'").trim();
        else if (plainPath) parsedPath = plainPath[1].trim();
        if (parsedPath) {
          pathIndent = indent;
          opIndent = -1;
          currentPath = parsedPath;
          currentOp = null;
          inResponses = false;
          responsesIndent = -1;
          respCodeIndent = -1;
          currentResp = null;
        }
        continue;
      }
      if (currentPath && (opIndent === -1 || indent <= opIndent)) {
        const mm = trimmed.match(/^([a-zA-Z]+)\s*:/);
        const method = mm ? mm[1].toLowerCase() : "";
        opIndent = indent;
        if (HTTP_METHODS.has(method)) {
          currentOp = { method, path: currentPath, summary: "", responses: [], _childIndent: -1 };
          endpoints.push(currentOp);
        } else {
          currentOp = null;
        }
        inResponses = false;
        responsesIndent = -1;
        respCodeIndent = -1;
        currentResp = null;
        continue;
      }
      if (currentOp) {
        if (currentOp._childIndent === -1) {
          currentOp._childIndent = indent;
        }
        if (indent === currentOp._childIndent) {
          if (trimmed.startsWith("responses:")) {
            inResponses = true;
            responsesIndent = indent;
            respCodeIndent = -1;
            currentResp = null;
          } else {
            inResponses = false;
            const sm = trimmed.match(/^(summary|description)\s*:\s*(.+)$/);
            if (sm && (!currentOp.summary || sm[1] === "summary")) {
              const rawVal = sm[2].replace(/\s+#.*$/, "").trim();
              if (/^[|>][+-]?\d*$/.test(rawVal)) {
                blockTarget = { indent, assign: (t) => { currentOp.summary = t; } };
              } else {
                currentOp.summary = stripYamlScalarQuotes(sm[2]);
              }
            }
          }
          continue;
        }
        if (inResponses && (respCodeIndent === -1 || indent <= respCodeIndent)) {
          const rm = trimmed.match(/^["']?(\d{3}|default)["']?\s*:/);
          if (rm) {
            respCodeIndent = indent;
            currentResp = { code: rm[1], description: "" };
            currentOp.responses.push(currentResp);
          }
          continue;
        }
        if (inResponses && currentResp && indent > respCodeIndent) {
          const dm = trimmed.match(/^description\s*:\s*(.+)$/);
          if (dm && !currentResp.description) {
            const rawVal = dm[1].replace(/\s+#.*$/, "").trim();
            if (/^[|>][+-]?\d*$/.test(rawVal)) {
              const respRef = currentResp;
              blockTarget = { indent, assign: (t) => { respRef.description = t; } };
            } else {
              currentResp.description = stripYamlScalarQuotes(dm[1]);
            }
          }
        }
      }
      continue;
    }

    if (topSection === "components") {
      if (schemasIndent === -1 || indent <= schemasIndent) {
        inSchemas = trimmed.startsWith("schemas:");
        schemasIndent = indent;
        schemaNameIndent = -1;
        schemaSectionIndent = -1;
        propNameIndent = -1;
        currentSchema = null;
        inProperties = false;
        inRequiredList = false;
        continue;
      }
      if (inSchemas && (schemaNameIndent === -1 || indent <= schemaNameIndent)) {
        const sm = trimmed.match(/^["']?([a-zA-Z0-9_.-]+)["']?\s*:/);
        if (sm) {
          schemaNameIndent = indent;
          schemaSectionIndent = -1;
          propNameIndent = -1;
          currentSchema = { name: sm[1], type: "object", requiredSet: new Set(), properties: [] };
          schemas.push(currentSchema);
          inProperties = false;
          currentProp = null;
          inRequiredList = false;
        }
        continue;
      }
      if (inSchemas && currentSchema) {
        if (schemaSectionIndent === -1 || indent <= schemaSectionIndent) {
          schemaSectionIndent = indent;
          propNameIndent = -1;
          inProperties = trimmed.startsWith("properties:");
          inRequiredList = trimmed.startsWith("required:");
          currentProp = null;
          if (inRequiredList && trimmed.includes("[")) {
            const arr = trimmed.slice(trimmed.indexOf("[") + 1, trimmed.lastIndexOf("]"));
            for (const item of arr.split(",")) {
              const clean = stripYamlScalarQuotes(item);
              if (clean) currentSchema.requiredSet.add(clean);
            }
            inRequiredList = false;
          }
          const tm = trimmed.match(/^type\s*:\s*(.+)$/);
          if (tm) currentSchema.type = stripYamlScalarQuotes(tm[1]);
          continue;
        }
        if (inRequiredList && trimmed.startsWith("-")) {
          const reqName = stripYamlScalarQuotes(trimmed.slice(1));
          if (reqName) currentSchema.requiredSet.add(reqName);
          continue;
        }
        if (inProperties && (propNameIndent === -1 || indent <= propNameIndent)) {
          const pm = trimmed.match(/^["']?([a-zA-Z0-9_.-]+)["']?\s*:(?:\s*(.*))?$/);
          if (pm) {
            propNameIndent = indent;
            const rest = (pm[2] || "").trim();
            if (rest.startsWith("{")) {
              const flow = parseInlineFlowPairs(rest);
              currentProp = {
                name: pm[1],
                rawType: flow.type || "any",
                rawFormat: flow.format || "",
                itemType: "",
                description: flow.description || "",
                example: flow.example || "",
                _attrIndent: -1,
                _inItems: false,
                _itemsIndent: -1
              };
            } else {
              currentProp = {
                name: pm[1],
                rawType: "",
                rawFormat: "",
                itemType: "",
                description: "",
                example: "",
                _attrIndent: -1,
                _inItems: false,
                _itemsIndent: -1
              };
            }
            currentSchema.properties.push(currentProp);
          }
          continue;
        }
        if (inProperties && currentProp && indent > propNameIndent) {
          if (currentProp._attrIndent === -1) {
            currentProp._attrIndent = indent;
          }
          if (indent === currentProp._attrIndent) {
            if (trimmed.startsWith("items:")) {
              currentProp._inItems = true;
              currentProp._itemsIndent = indent;
              const inlineItems = trimmed.slice("items:".length).trim();
              if (inlineItems.startsWith("{")) {
                const flowItems = parseInlineFlowPairs(inlineItems);
                if (flowItems.type) currentProp.itemType = flowItems.type;
              }
              continue;
            }
            currentProp._inItems = false;
            const fm = trimmed.match(/^(type|format|description|example)\s*:\s*(.+)$/);
            if (fm) {
              const rawVal = fm[2].replace(/\s+#.*$/, "").trim();
              if (/^[|>][+-]?\d*$/.test(rawVal)) {
                const propRef = currentProp;
                const field = fm[1];
                blockTarget = {
                  indent,
                  assign: (t) => {
                    if (field === "description" || field === "example") propRef[field] = t;
                  }
                };
              } else {
                const val = stripYamlScalarQuotes(fm[2]);
                if (fm[1] === "type") currentProp.rawType = val;
                else if (fm[1] === "format") currentProp.rawFormat = val;
                else if (fm[1] === "description" || fm[1] === "example") currentProp[fm[1]] = val;
              }
            }
          } else if (currentProp._inItems && indent > currentProp._itemsIndent) {
            const itm = trimmed.match(/^type\s*:\s*(.+)$/);
            if (itm && !currentProp.itemType) {
              currentProp.itemType = stripYamlScalarQuotes(itm[1]);
            }
          }
        }
      }
    }
  }
  flushBlock();

  for (const ep of endpoints) {
    delete ep._childIndent;
  }
  for (const sc of schemas) {
    sc.properties = sc.properties.map((p) => {
      let typeLabel = p.rawType || "any";
      if (typeLabel === "array" && p.itemType) {
        typeLabel = `array<${p.itemType}>`;
      }
      if (p.rawFormat) {
        typeLabel = `${typeLabel} (${p.rawFormat})`;
      }
      return {
        name: p.name,
        type: typeLabel,
        description: p.description || "",
        example: p.example || "",
        required: sc.requiredSet.has(p.name)
      };
    });
    delete sc.requiredSet;
  }

  return { info, endpoints, schemas };
}

function isPathInsideRealRoot(rootAbs, targetAbs) {
  try {
    const rootReal = fs.realpathSync(rootAbs);
    const targetReal = fs.realpathSync(targetAbs);
    const rel = path.relative(rootReal, targetReal);
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
  } catch (_) {
    return false;
  }
}

function getRequirementDetailPayload(wsPath, reqDirName, isDeprecated, options = {}) {
  if (!isSafeChildDirName(reqDirName)) return null;
  const baseDir = isDeprecated
    ? path.join(wsPath, "project", DEPRECATED_DIR_NAME)
    : path.join(wsPath, "project");
  const reqAbs = path.join(baseDir, reqDirName);
  const relCheck = path.relative(baseDir, reqAbs);
  if (!relCheck || relCheck.startsWith("..") || path.isAbsolute(relCheck) || !isExistingDir(reqAbs)) {
    return null;
  }
  if (!isPathInsideRealRoot(baseDir, reqAbs)) {
    return null;
  }

  const readSafeText = (fileAbs) => {
    if (!isExistingFile(fileAbs) || !isPathInsideRealRoot(reqAbs, fileAbs)) return null;
    return fs.readFileSync(fileAbs, "utf8");
  };
  const readSafeMd = (fileAbs) => {
    const raw = readSafeText(fileAbs);
    if (raw === null) return { exists: false, raw: "", html: "" };
    return { exists: true, raw, html: markdownToHtmlBody(raw, { noUmlRender: true }) };
  };

  const srs = readSafeMd(path.join(reqAbs, "srs.md"));
  const handoff = readSafeMd(path.join(reqAbs, "handoff.md"));
  const dbSchema = readSafeMd(path.join(reqAbs, "db-schema.md"));
  const history = readSafeMd(path.join(reqAbs, "history.md"));

  const openapiAbs = path.join(reqAbs, "openapi.yaml");
  const openapiRawOrNull = readSafeText(openapiAbs);
  const openapiRaw = openapiRawOrNull || "";
  const openapiParsed = openapiRaw ? inspectOpenApiPathsAndRefs(openapiRaw) : { endpoints: [], invalidPathKeys: [], missingResponses: [], missingRefs: [] };
  const openapiDetails = openapiRaw ? parseOpenApiDetails(openapiRaw) : { info: { title: "", version: "", description: "" }, endpoints: [], schemas: [] };

  const umlDir = path.join(reqAbs, "uml");
  const uml = [];
  if (isExistingDir(umlDir) && isPathInsideRealRoot(reqAbs, umlDir)) {
    for (const file of fs.readdirSync(umlDir).sort()) {
      if (!file.toLowerCase().endsWith(".puml")) continue;
      const pumlAbs = path.join(umlDir, file);
      const raw = readSafeText(pumlAbs);
      if (raw === null) continue;
      const allowNet = Boolean(options.onlineUml || process.env.SA_SPEC_PLANTUML_SERVER);
      const svg = renderPlantUmlToSvg(raw, { offlineUml: !allowNet, onlineUml: Boolean(options.onlineUml) });
      uml.push({ name: file, raw, svg: svg || null });
    }
  }

  const meta = extractSrsMetadata(srs.raw);
  const idMatch = reqDirName.match(/^(REQ-\d+)/i);
  return {
    dir: reqDirName,
    id: idMatch ? idMatch[1].toUpperCase() : "DRAFT",
    title: meta.title || reqDirName,
    status: meta.status || extractStatusFromContent(handoff.raw) || "-",
    externalRef: meta.externalRef || "",
    isDeprecated: Boolean(isDeprecated),
    files: {
      srs,
      handoff,
      dbSchema,
      history,
      openapi: {
        exists: openapiRawOrNull !== null,
        raw: openapiRaw,
        details: openapiDetails,
        ...openapiParsed
      },
      uml
    }
  };
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error("Payload too large");
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function isAllowedLocalRequest(req, getExpectedPort) {
  const secFetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (secFetchSite === "cross-site") {
    return false;
  }
  const expectedPort = typeof getExpectedPort === "function" ? getExpectedPort() : null;
  const hostHeader = req.headers.host;
  let hostPort = null;
  if (hostHeader) {
    const hm = String(hostHeader).trim().match(/^(?:127\.0\.0\.1|localhost)(?::(\d+))?$/i);
    if (!hm) {
      return false;
    }
    hostPort = hm[1] || null;
    if (expectedPort && hostPort && String(hostPort) !== String(expectedPort)) {
      return false;
    }
  }
  const method = String(req.method || "GET").toUpperCase();
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  if ((method === "POST" || method === "DELETE") && contentType && !contentType.includes("application/json")) {
    return false;
  }
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
      return false;
    }
    const targetPort = expectedPort ? String(expectedPort) : hostPort;
    if (targetPort) {
      const originPort = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
      if (originPort !== String(targetPort)) {
        return false;
      }
    }
    return true;
  } catch (_) {
    return false;
  }
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function buildStudioHtml(packageVersion, options = {}) {
  const staticMode = Boolean(options && options.staticMode);
  const badgeText = staticMode ? `v${escapeHtml(packageVersion)} · Static Pages` : `v${escapeHtml(packageVersion)} · Local`;
  return `<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>sa-spec Studio (v${escapeHtml(packageVersion)})</title>
  <style>
    :root {
      --bg: #0f172a;
      --panel: #111c33;
      --surface: #ffffff;
      --surface-muted: #f8fafc;
      --border: #e2e8f0;
      --dark-border: #1e293b;
      --text: #0f172a;
      --text-muted: #64748b;
      --accent: #2563eb;
      --accent-soft: #eff6ff;
      --ok: #16a34a;
      --warn: #d97706;
      --err: #dc2626;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang TC", "PingFang SC", "Segoe UI", Roboto, sans-serif;
      color: var(--text);
      background: var(--surface-muted);
      height: 100vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    header.topbar {
      height: 52px;
      background: var(--bg);
      color: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 16px;
      border-bottom: 1px solid var(--dark-border);
      gap: 12px;
      flex-shrink: 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 14px;
      white-space: nowrap;
    }
    .brand .badge {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(37, 99, 235, 0.25);
      color: #93c5fd;
    }
    .ws-controls, .action-controls {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    select.ws-select {
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 12.5px;
      max-width: 340px;
    }
    button.btn {
      border: 1px solid #334155;
      background: #1e293b;
      color: #f1f5f9;
      border-radius: 6px;
      padding: 6px 11px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    button.btn:hover { background: #334155; }
    button.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    button.btn.primary:hover { background: #1d4ed8; }
    button.btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .layout {
      flex: 1;
      display: flex;
      min-height: 0;
    }
    aside.sidebar {
      width: 290px;
      background: var(--surface);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      min-height: 0;
      flex-shrink: 0;
    }
    .sidebar-search {
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
    }
    .sidebar-search input {
      width: 100%;
      padding: 7px 10px;
      border: 1px solid var(--border);
      border-radius: 6px;
      font-size: 12.5px;
    }
    .sidebar-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 10px 8px;
    }
    .nav-section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted);
      padding: 8px 10px 4px;
    }
    .nav-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 7px 10px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      color: var(--text);
      margin-bottom: 2px;
    }
    .nav-item:hover { background: #f1f5f9; }
    .nav-item.active {
      background: var(--accent-soft);
      color: #1d4ed8;
      font-weight: 600;
    }
    .nav-item-main {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .pill {
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      flex-shrink: 0;
      background: #e2e8f0;
      color: #334155;
    }
    .pill.ok { background: #dcfce7; color: #166534; }
    .pill.warn { background: #fef3c7; color: #92400e; }
    .pill.err { background: #fee2e2; color: #991b1b; }
    .pill.high { background: #fee2e2; color: #991b1b; }
    .pill.medium { background: #fef3c7; color: #92400e; }
    .pill.low { background: #dcfce7; color: #166534; }
    main.workspace {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      position: relative;
    }
    .action-banner {
      display: none;
      padding: 10px 18px;
      border-bottom: 1px solid var(--border);
      background: #ffffff;
      font-size: 12.5px;
      max-height: 220px;
      overflow-y: auto;
    }
    .action-banner.visible { display: block; }
    .action-banner.ok { border-left: 4px solid var(--ok); background: #f0fdf4; }
    .action-banner.err { border-left: 4px solid var(--err); background: #fef2f2; }
    .doc-header {
      background: var(--surface);
      padding: 14px 22px 0;
      border-bottom: 1px solid var(--border);
      flex-shrink: 0;
    }
    .doc-title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding-bottom: 10px;
    }
    .doc-title {
      font-size: 18px;
      font-weight: 700;
      margin: 0;
    }
    .doc-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      font-size: 12px;
      color: var(--text-muted);
    }
    .tabs {
      display: flex;
      gap: 4px;
      margin-top: 4px;
      overflow-x: auto;
    }
    .tab {
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 600;
      color: var(--text-muted);
      border-bottom: 2px solid transparent;
      cursor: pointer;
      white-space: nowrap;
    }
    .tab:hover { color: var(--text); }
    .tab.active {
      color: var(--accent);
      border-bottom-color: var(--accent);
    }
    .content-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 20px 24px 36px;
      min-height: 0;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 20px 24px;
      max-width: 1060px;
    }
    .card.full { max-width: none; height: calc(100vh - 150px); padding: 0; overflow: hidden; }
    iframe.risk-frame { width: 100%; height: 100%; border: 0; }
    .md-body h1 { font-size: 20px; border-bottom: 1px solid var(--border); padding-bottom: 8px; margin-top: 0; }
    .md-body h2 { font-size: 16px; margin-top: 20px; border-bottom: 1px solid #f1f5f9; padding-bottom: 4px; }
    .md-body h3 { font-size: 14px; margin-top: 14px; }
    .md-body p, .md-body li { font-size: 13.5px; line-height: 1.65; }
    .md-body table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12.5px; }
    .md-body th, .md-body td { border: 1px solid var(--border); padding: 7px 10px; vertical-align: top; }
    .md-body th { background: #f8fafc; font-weight: 600; }
    .md-body th.nowrap, .md-body td.nowrap { white-space: nowrap; }
    .md-body code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 12px; color: #b91c1c; }
    .md-body pre { background: #0f172a; color: #e2e8f0; padding: 12px 14px; border-radius: 8px; overflow-x: auto; font-size: 12px; line-height: 1.5; }
    .md-body pre code { background: transparent; color: inherit; padding: 0; }
    .uml-card { margin-bottom: 18px; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: #fff; }
    .uml-card-head { display: flex; justify-content: space-between; align-items: center; padding: 8px 14px; background: #f8fafc; border-bottom: 1px solid var(--border); font-size: 12.5px; font-weight: 600; }
    .uml-svg-wrap { padding: 14px; text-align: center; overflow-x: auto; }
    .uml-svg-wrap svg { max-width: 100%; height: auto; }
    pre.raw-code { background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 8px; overflow-x: auto; font-size: 12px; line-height: 1.5; margin: 0; }
    .md-body .code-block { margin: 12px 0; border-radius: 8px; overflow: hidden; border: 1px solid #1e293b; }
    .md-body .code-lang { background: #1e293b; color: #94a3b8; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; padding: 4px 12px; }
    .md-body .code-block pre { margin: 0; border-radius: 0; }
    .md-body blockquote { margin: 12px 0; padding: 8px 14px; border-left: 3px solid #94a3b8; background: #f8fafc; color: #334155; border-radius: 0 6px 6px 0; }
    .md-body blockquote p { margin: 4px 0; }
    .md-body .alert { margin: 12px 0; padding: 10px 14px; border-left: 4px solid #3b82f6; background: #eff6ff; border-radius: 0 8px 8px 0; }
    .md-body .alert-title { font-size: 12px; font-weight: 700; margin-bottom: 4px; color: #1e40af; }
    .md-body .alert-tip { border-left-color: #16a34a; background: #f0fdf4; }
    .md-body .alert-tip .alert-title { color: #166534; }
    .md-body .alert-important { border-left-color: #7c3aed; background: #f5f3ff; }
    .md-body .alert-important .alert-title { color: #5b21b6; }
    .md-body .alert-warning { border-left-color: #d97706; background: #fffbeb; }
    .md-body .alert-warning .alert-title { color: #92400e; }
    .md-body .alert-caution { border-left-color: #dc2626; background: #fef2f2; }
    .md-body .alert-caution .alert-title { color: #991b1b; }
    #sidebarList.is-busy { pointer-events: none; opacity: 0.6; }
    .method-badge { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 700; text-transform: uppercase; background: #dbeafe; color: #1e40af; }
    .method-badge.post { background: #dcfce7; color: #166534; }
    .method-badge.put, .method-badge.patch { background: #fef3c7; color: #92400e; }
    .method-badge.delete { background: #fee2e2; color: #991b1b; }
    .oa-ep-card { border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; margin-bottom: 12px; background: #fff; }
    .oa-ep-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .oa-resp-list { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
    .oa-resp-pill { font-size: 11.5px; padding: 2px 8px; border-radius: 999px; background: #f1f5f9; color: #334155; border: 1px solid #e2e8f0; }
    .oa-resp-pill.s2 { background: #dcfce7; color: #166534; border-color: #bbf7d0; }
    .oa-resp-pill.s4, .oa-resp-pill.s5 { background: #fee2e2; color: #991b1b; border-color: #fecaca; }
    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 16px; max-width: 1060px; }
    .stat-box { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; }
    .stat-label { font-size: 11.5px; color: var(--text-muted); }
    .stat-val { font-size: 20px; font-weight: 700; margin-top: 2px; }
    dialog.modal { border: 1px solid var(--border); border-radius: 10px; padding: 18px 20px; width: 460px; max-width: 92vw; }
    dialog.modal::backdrop { background: rgba(15, 23, 42, 0.55); }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
    .top-progress {
      height: 3px;
      width: 100%;
      background: transparent;
      overflow: hidden;
      flex-shrink: 0;
      position: relative;
    }
    .top-progress-bar {
      display: none;
      position: absolute;
      top: 0;
      left: 0;
      height: 100%;
      width: 38%;
      background: linear-gradient(90deg, #3b82f6, #60a5fa, #2563eb);
      animation: studio-progress 1.1s ease-in-out infinite;
    }
    .top-progress.active { background: rgba(37, 99, 235, 0.14); }
    .top-progress.active .top-progress-bar { display: block; }
    .spinner {
      display: inline-block;
      width: 14px;
      height: 14px;
      border: 2px solid #cbd5e1;
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: studio-spin 0.7s linear infinite;
      vertical-align: middle;
      flex-shrink: 0;
    }
    .loading-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      color: #1d4ed8;
      background: #dbeafe;
      padding: 2px 10px;
      border-radius: 999px;
    }
    .loading-card {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .loading-card-head {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 14px;
      font-weight: 600;
      color: #334155;
    }
    .skeleton-line {
      height: 12px;
      border-radius: 6px;
      background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
      background-size: 200% 100%;
      animation: studio-pulse 1.2s ease-in-out infinite;
    }
    @keyframes studio-progress {
      0% { transform: translateX(-110%); }
      100% { transform: translateX(280%); }
    }
    @keyframes studio-spin {
      to { transform: rotate(360deg); }
    }
    @keyframes studio-pulse {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
    .schema-jump-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 10px 12px;
      margin: 0 0 14px;
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    .schema-jump-label {
      font-size: 12px;
      font-weight: 700;
      color: #475569;
      margin-right: 4px;
    }
    .schema-jump-chip {
      border: 1px solid #cbd5e1;
      background: #fff;
      color: #1e40af;
      border-radius: 999px;
      padding: 3px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s;
    }
    .schema-jump-chip:hover {
      background: #eff6ff;
      border-color: #93c5fd;
    }
    a.tbl-jump-link {
      color: #1d4ed8;
      text-decoration: none;
      font-weight: 600;
    }
    a.tbl-jump-link:hover {
      text-decoration: underline;
    }
    .flash-highlight {
      animation: studio-flash 1.4s ease-out;
    }
    @keyframes studio-flash {
      0% { background: #fef08a; border-radius: 4px; }
      100% { background: transparent; }
    }
    .page-footer {
      max-width: 1060px;
      margin-top: 18px;
      padding-top: 12px;
      border-top: 1px solid var(--border);
      display: flex;
      justify-content: flex-end;
      align-items: center;
    }
    .btn-top-footer {
      border: 1px solid #cbd5e1;
      background: var(--surface);
      color: #334155;
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-top-footer:hover {
      background: #f1f5f9;
      color: #0f172a;
    }
    .btn-back-inline {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-back-inline:hover {
      background: #e2e8f0;
      color: #0f172a;
    }
    .dash-quick-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
      max-width: 1060px;
    }
    .dash-nav-btn {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      border-radius: 8px;
      padding: 7px 12px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .dash-nav-btn:hover {
      background: var(--accent-soft);
      border-color: #93c5fd;
      color: #1d4ed8;
    }
    .dash-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }
    .dash-table th, .dash-table td {
      border: 1px solid var(--border);
      padding: 8px 10px;
      text-align: left;
      vertical-align: middle;
    }
    .dash-table th {
      background: #f8fafc;
      font-weight: 700;
      color: #334155;
      white-space: nowrap;
    }
    .dash-req-links {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .dash-tab-btn {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #1e40af;
      border-radius: 4px;
      padding: 2px 7px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .dash-tab-btn:hover {
      background: #dbeafe;
      border-color: #93c5fd;
    }
    .back-to-top {
      position: absolute;
      right: 24px;
      bottom: 22px;
      z-index: 20;
      border: 1px solid #cbd5e1;
      background: rgba(255, 255, 255, 0.95);
      color: #0f172a;
      border-radius: 999px;
      padding: 7px 13px;
      font-size: 12px;
      font-weight: 700;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.14);
      cursor: pointer;
      opacity: 0;
      pointer-events: none;
      transform: translateY(6px);
      transition: opacity 0.18s ease, transform 0.18s ease;
    }
    .back-to-top.visible {
      opacity: 1;
      pointer-events: auto;
      transform: translateY(0);
    }
    .back-to-top:hover {
      background: #eff6ff;
      border-color: #93c5fd;
      color: #1d4ed8;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span>sa-spec Studio</span>
      <span class="badge">${badgeText}</span>
    </div>
    <div class="ws-controls"${staticMode ? ' style="display:none"' : ''}>
      <select id="wsSelect" class="ws-select" title="切換本機專案"></select>
      <button id="addWsBtn" class="btn">+ 加入專案目錄</button>
    </div>
    <div class="action-controls"${staticMode ? ' style="display:none"' : ''}>
      <button id="btnCheck" class="btn primary">Check --strict</button>
      <button id="btnReindex" class="btn">Reindex</button>
      <button id="btnPdf" class="btn" disabled>匯出 PDF</button>
      <button id="btnRefresh" class="btn">重新整理</button>
    </div>
  </header>
  <div id="topProgress" class="top-progress" aria-hidden="true"><div class="top-progress-bar"></div></div>

  <div class="layout">
    <aside class="sidebar">
      <div class="sidebar-search">
        <input id="reqFilter" type="search" placeholder="搜尋 REQ-xxx / 標題..." />
      </div>
      <div id="sidebarList" class="sidebar-scroll"></div>
    </aside>
    <main class="workspace">
      <div id="actionBanner" class="action-banner"></div>
      <div id="docHeader" class="doc-header"></div>
      <div id="contentArea" class="content-scroll"></div>
      <button id="backToTopBtn" type="button" class="back-to-top" title="回到頂部">↑ TOP</button>
    </main>
  </div>

  <dialog id="addWsModal" class="modal">
    <h3 style="margin-top:0">加入本機 sa-spec 專案目錄</h3>
    <p style="font-size:12.5px;color:#475569;margin:6px 0 10px">可直接點選「選擇資料夾...」，或輸入包含 <code>project/</code> 資料夾的本機絕對路徑：</p>
    <div style="display:flex;gap:8px;align-items:center">
      <input id="wsPathInput" type="text" placeholder="/Users/name/git/my-spec" style="flex:1;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px" />
      <button id="browseWsBtn" type="button" class="btn" style="background:#f1f5f9;color:#0f172a;border-color:#cbd5e1">選擇資料夾...</button>
    </div>
    <div id="wsModalErr" style="color:#dc2626;font-size:12px;margin-top:6px"></div>
    <div class="modal-actions">
      <button id="cancelWsBtn" class="btn" style="background:#f1f5f9;color:#0f172a;border-color:#cbd5e1">取消</button>
      <button id="confirmWsBtn" class="btn primary">加入並切換</button>
    </div>
  </dialog>

  <script>
    const STATIC_MODE = ${staticMode ? "true" : "false"};
    const state = {
      workspaces: [],
      currentWs: "",
      project: null,
      view: { kind: "project", doc: "dashboard" }, // or { kind: "req", dir, deprecated, tab: "srs" }
      reqDetail: null,
      reqCache: {},
      navHistory: [],
      pendingCount: 0,
      projectSeq: 0,
      loadSeq: 0,
      filter: ""
    };

    const $ = (id) => document.getElementById(id);

    function beginGlobalLoading() {
      state.pendingCount += 1;
      const bar = $("topProgress");
      if (bar) bar.classList.add("active");
    }

    function endGlobalLoading() {
      state.pendingCount = Math.max(0, state.pendingCount - 1);
      const bar = $("topProgress");
      if (bar && state.pendingCount === 0) bar.classList.remove("active");
    }

    function renderLoadingState(title, subtitle) {
      $("docHeader").innerHTML =
        '<div class="doc-title-row"><h1 class="doc-title">' + esc(title) + '</h1>' +
        '<div class="doc-meta"><span class="loading-pill"><span class="spinner"></span> 載入中...</span></div></div>';
      $("contentArea").innerHTML =
        '<div class="card loading-card">' +
        '<div class="loading-card-head"><span class="spinner"></span><span>' + esc(subtitle || "正在載入內容，請稍候...") + '</span></div>' +
        '<div class="skeleton-line" style="width:72%"></div>' +
        '<div class="skeleton-line" style="width:94%"></div>' +
        '<div class="skeleton-line" style="width:58%"></div>' +
        '</div>';
      $("contentArea").scrollTop = 0;
    }

    function renderLoadError(title, message) {
      $("docHeader").innerHTML =
        '<div class="doc-title-row"><h1 class="doc-title">' + esc(title) + '</h1>' +
        '<div class="doc-meta"><span class="pill err">載入失敗</span></div></div>';
      $("contentArea").innerHTML =
        '<div class="card" style="border-color:#fca5a5;background:#fef2f2;color:#991b1b">' +
        '<strong>無法載入內容</strong><div style="margin-top:6px;font-size:13px">' + esc(message || "請稍後再試或點選重新整理。") + '</div>' +
        '</div>';
    }

    function esc(s) {
      return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function statusClass(st) {
      const s = String(st || "");
      if (/已審核|已核准|已確認|Approved|Confirmed|已审核|承認済み|승인됨/i.test(s)) return "ok";
      if (/已棄用|Deprecated|已弃用|廃止|폐기됨/i.test(s)) return "err";
      return "warn";
    }

    async function api(url, opts = {}) {
      const res = await fetch(url, opts);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      return data;
    }

    function readUrlState() {
      const sp = new URLSearchParams(window.location.search);
      return {
        ws: sp.get("ws") || "",
        kind: sp.get("kind") || "",
        doc: sp.get("doc") || "",
        dir: sp.get("dir") || "",
        dep: sp.get("dep") === "1",
        tab: sp.get("tab") || ""
      };
    }

    const ALLOWED_REQ_TABS = ["srs", "uml", "openapi", "dbSchema", "handoff", "history"];
    function normalizeReqTab(tab) {
      return ALLOWED_REQ_TABS.includes(tab) ? tab : "srs";
    }

    function buildReqHref(dir, isDeprecated, tab = "srs") {
      const sp = new URLSearchParams();
      if (!STATIC_MODE && state.currentWs) sp.set("ws", state.currentWs);
      sp.set("kind", "req");
      sp.set("dir", dir || "");
      sp.set("dep", isDeprecated ? "1" : "0");
      sp.set("tab", normalizeReqTab(tab));
      return "?" + sp.toString();
    }

    function renderExternalRefHtml(rawRef, compact = false) {
      const raw = String(rawRef || "").trim();
      if (!raw) return "";
      const parts = [];
      const mdLinkRe = /\\[([^\\]]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)/gi;
      let lastIdx = 0;
      let m;
      while ((m = mdLinkRe.exec(raw)) !== null) {
        if (m.index > lastIdx) {
          const between = raw.slice(lastIdx, m.index).replace(/^[,;\\s]+|[,;\\s]+$/g, "");
          if (between && !compact) parts.push("<code>" + esc(between) + "</code>");
        }
        parts.push('<a href="' + esc(m[2]) + '" target="_blank" rel="noopener noreferrer" style="color:#2563eb;font-weight:600">' + esc(m[1]) + '</a>');
        lastIdx = m.index + m[0].length;
      }
      const rest = raw.slice(lastIdx).trim();
      if (rest) {
        const tokens = rest.split(/[,;\\s]+/).filter(Boolean);
        for (const tk of tokens) {
          if (/^https?:\\/\\//i.test(tk)) {
            parts.push('<a href="' + esc(tk) + '" target="_blank" rel="noopener noreferrer" style="color:#2563eb;font-weight:600">' + (compact ? "[外部單]" : esc(tk)) + '</a>');
          } else if (!compact) {
            parts.push("<code>" + esc(tk) + "</code>");
          }
        }
      }
      return parts.join(" ");
    }

    function syncUrlState() {
      const sp = new URLSearchParams();
      if (!STATIC_MODE && state.currentWs) sp.set("ws", state.currentWs);
      sp.set("kind", state.view.kind);
      if (state.view.kind === "project") {
        sp.set("doc", state.view.doc || "dashboard");
      } else {
        sp.set("dir", state.view.dir || "");
        sp.set("dep", state.view.deprecated ? "1" : "0");
        sp.set("tab", normalizeReqTab(state.view.tab));
      }
      window.history.replaceState(null, "", "?" + sp.toString());
    }

    function initViewFromUrl() {
      const u = readUrlState();
      if (u.kind === "req" && u.dir) {
        state.view = { kind: "req", dir: u.dir, deprecated: u.dep, tab: normalizeReqTab(u.tab) };
      } else if (u.kind === "project" && u.doc) {
        state.view = { kind: "project", doc: u.doc };
      }
    }

    function renderEmptyWorkspaceOnboarding() {
      $("sidebarList").innerHTML = '<div style="padding:14px 12px;font-size:12.5px;color:#64748b">尚未加入任何專案目錄。</div>';
      $("docHeader").innerHTML =
        '<div class="doc-title-row"><h1 class="doc-title">歡迎使用 sa-spec Studio</h1>' +
        '<div class="doc-meta"><span class="pill">尚未選擇工作區</span></div></div>';
      $("contentArea").innerHTML =
        '<div class="card">' +
        '<h2 style="margin-top:0;font-size:17px">請先加入一個本機 sa-spec 專案目錄</h2>' +
        '<p style="font-size:13.5px;color:#475569;line-height:1.65">目前啟動目錄尚未初始化 <code>project/</code>，且工作區清單為空。你可以點選下方按鈕選擇已初始化的專案目錄，或在目標專案執行 <code>sa-spec init</code>。</p>' +
        '<button id="emptyAddWsBtn" type="button" class="btn primary">+ 加入專案目錄</button>' +
        '</div>';
      const emptyBtn = $("emptyAddWsBtn");
      if (emptyBtn) emptyBtn.addEventListener("click", () => $("addWsBtn").click());
    }

    async function loadWorkspaces(preferWs) {
      if (STATIC_MODE) {
        state.workspaces = [{ path: ".", name: "Static", reqCount: 0 }];
        state.currentWs = ".";
        await loadProject();
        return;
      }
      const urlState = readUrlState();
      const targetWs = preferWs || urlState.ws;
      const data = await api("/api/workspaces");
      state.workspaces = data.workspaces || [];
      if (targetWs && state.workspaces.some((w) => w.path === targetWs)) {
        state.currentWs = targetWs;
      } else if (!state.currentWs || !state.workspaces.some((w) => w.path === state.currentWs)) {
        const validCurrent = data.current && state.workspaces.some((w) => w.path === data.current) ? data.current : "";
        state.currentWs = validCurrent || (state.workspaces[0] && state.workspaces[0].path) || "";
      }
      renderWorkspaceSelect();
      if (state.currentWs) {
        await loadProject();
      } else {
        renderEmptyWorkspaceOnboarding();
      }
    }

    function renderWorkspaceSelect() {
      const sel = $("wsSelect");
      sel.innerHTML = state.workspaces
        .map((w) => '<option value="' + esc(w.path) + '">' + esc(w.name) + ' (' + w.reqCount + ' reqs) — ' + esc(w.path) + '</option>')
        .join("");
      sel.value = state.currentWs;
    }

    async function loadProject() {
      state.reqCache = {};
      const pSeq = ++state.projectSeq;
      state.loadSeq += 1;
      const wsSel = $("wsSelect");
      const refreshBtn = $("btnRefresh");
      const sidebarEl = $("sidebarList");
      if (wsSel) wsSel.disabled = true;
      if (sidebarEl) sidebarEl.classList.add("is-busy");
      if (refreshBtn) {
        refreshBtn.disabled = true;
        refreshBtn.textContent = "載入中...";
      }
      renderLoadingState("載入專案中...", "正在讀取工作區結構與需求索引...");
      beginGlobalLoading();
      try {
        const projUrl = STATIC_MODE
          ? "./data/project.json"
          : "/api/project?ws=" + encodeURIComponent(state.currentWs);
        const proj = await api(projUrl);
        if (pSeq !== state.projectSeq) return;
        state.project = proj;
        renderSidebar();
        if (state.view.kind === "req") {
          const stillExists =
            (state.project.requirements || []).some((r) => r.dir === state.view.dir && !state.view.deprecated) ||
            (state.project.deprecatedRequirements || []).some((r) => r.dir === state.view.dir && state.view.deprecated);
          if (stillExists) {
            await selectReq(state.view.dir, state.view.deprecated, normalizeReqTab(state.view.tab), { skipHistory: true });
            return;
          }
        }
        const allowedProjDocs = ["dashboard", "systemSpec", "index", "refs", "masterSchema", "riskMap"];
        const docKey = state.view.kind === "project" && allowedProjDocs.includes(state.view.doc) ? state.view.doc : "dashboard";
        selectProjectDoc(docKey, { skipHistory: true });
      } catch (err) {
        if (pSeq !== state.projectSeq) return;
        renderLoadError("載入專案失敗", err.message);
      } finally {
        if (wsSel) wsSel.disabled = false;
        if (sidebarEl) sidebarEl.classList.remove("is-busy");
        if (refreshBtn) {
          refreshBtn.disabled = false;
          refreshBtn.textContent = "重新整理";
        }
        endGlobalLoading();
      }
    }

    function renderSidebar() {
      const p = state.project;
      if (!p) return;
      const q = state.filter.trim().toLowerCase();
      const matchFilter = (r) =>
        !q || r.dir.toLowerCase().includes(q) || (r.title || "").toLowerCase().includes(q) || (r.id || "").toLowerCase().includes(q);

      const projLinks = [
        { id: "dashboard", label: "總覽首頁 (Overview)" },
        { id: "systemSpec", label: "系統概覽 (system-spec)" },
        { id: "index", label: "需求索引 (index.md)" },
        { id: "refs", label: "關聯對照表 (refs.md)" },
        { id: "masterSchema", label: "DB 快照 (master-schema)" },
        { id: "riskMap", label: "互動風險圖譜 (Risk Map)" }
      ];

      let html = '<div class="nav-section-title">專案總覽</div>';
      for (const item of projLinks) {
        const active = state.view.kind === "project" && state.view.doc === item.id ? " active" : "";
        html += '<div class="nav-item' + active + '" data-proj-doc="' + item.id + '"><span class="nav-item-main">' + esc(item.label) + '</span></div>';
      }

      const activeReqs = (p.requirements || []).filter(matchFilter);
      html += '<div class="nav-section-title">現行需求與草稿 (' + activeReqs.length + ')</div>';
      if (activeReqs.length === 0) {
        html += '<div style="padding:4px 10px;font-size:12px;color:#94a3b8">無符合項目</div>';
      }
      for (const r of activeReqs) {
        const active = state.view.kind === "req" && !state.view.deprecated && state.view.dir === r.dir ? " active" : "";
        html += '<div class="nav-item' + active + '" data-req-dir="' + esc(r.dir) + '" data-dep="0">';
        html += '<span class="nav-item-main" title="' + esc(r.title) + '">' + esc(r.dir) + '</span>';
        html += '<span class="pill ' + statusClass(r.status) + '">' + esc(r.status) + '</span>';
        html += '</div>';
      }

      const depReqs = (p.deprecatedRequirements || []).filter(matchFilter);
      if (depReqs.length > 0) {
        html += '<div class="nav-section-title">已棄用 (_deprecated / ' + depReqs.length + ')</div>';
        for (const r of depReqs) {
          const active = state.view.kind === "req" && state.view.deprecated && state.view.dir === r.dir ? " active" : "";
          html += '<div class="nav-item' + active + '" data-req-dir="' + esc(r.dir) + '" data-dep="1">';
          html += '<span class="nav-item-main">' + esc(r.dir) + '</span>';
          html += '<span class="pill err">Deprecated</span>';
          html += '</div>';
        }
      }

      const listEl = $("sidebarList");
      listEl.innerHTML = html;
      listEl.querySelectorAll("[data-proj-doc]").forEach((el) => {
        el.addEventListener("click", () => selectProjectDoc(el.getAttribute("data-proj-doc")));
      });
      listEl.querySelectorAll("[data-req-dir]").forEach((el) => {
        el.addEventListener("click", () => selectReq(el.getAttribute("data-req-dir"), el.getAttribute("data-dep") === "1", "srs"));
      });
    }

    function pushNavHistory(nextView) {
      if (!state.project || !state.view) return;
      const cur = state.view;
      if (
        cur.kind === nextView.kind &&
        cur.doc === nextView.doc &&
        cur.dir === nextView.dir &&
        Boolean(cur.deprecated) === Boolean(nextView.deprecated) &&
        cur.tab === nextView.tab
      ) {
        return;
      }
      state.navHistory.push({ ...cur });
      if (state.navHistory.length > 30) state.navHistory.shift();
    }

    function backButtonHtml() {
      return state.navHistory.length > 0
        ? '<button id="btnNavBack" type="button" class="btn-back-inline" title="返回上一頁">← 返回</button>'
        : "";
    }

    function wireBackButton() {
      const btn = $("btnNavBack");
      if (btn) btn.addEventListener("click", goBackView);
    }

    function goBackView() {
      if (state.navHistory.length === 0) return;
      const prev = state.navHistory.pop();
      if (prev.kind === "req" && prev.dir) {
        selectReq(prev.dir, Boolean(prev.deprecated), prev.tab || "srs", { skipHistory: true });
      } else {
        selectProjectDoc(prev.doc || "systemSpec", { skipHistory: true });
      }
    }

    function selectProjectDoc(docKey, opts = {}) {
      if (!opts.skipHistory) pushNavHistory({ kind: "project", doc: docKey });
      state.loadSeq += 1;
      state.view = { kind: "project", doc: docKey };
      state.reqDetail = null;
      $("btnPdf").disabled = true;
      syncUrlState();
      renderSidebar();
      renderMainProjectDoc();
      $("contentArea").scrollTop = 0;
    }

    async function selectReq(dir, isDeprecated, tab = "srs", opts = {}) {
      if (!opts.skipHistory) pushNavHistory({ kind: "req", dir, deprecated: isDeprecated, tab });
      const seq = ++state.loadSeq;
      state.view = { kind: "req", dir, deprecated: isDeprecated, tab };
      $("btnPdf").disabled = isDeprecated;
      syncUrlState();
      renderSidebar();

      const cacheKey = state.currentWs + "::" + (isDeprecated ? "1" : "0") + "::" + dir;
      if (state.reqCache[cacheKey]) {
        state.reqDetail = state.reqCache[cacheKey];
        renderMainReq();
        $("contentArea").scrollTop = 0;
        return;
      }

      state.reqDetail = null;
      renderLoadingState(dir, "正在讀取需求規格與渲染 UML 圖表...");
      beginGlobalLoading();
      try {
        const reqUrl = STATIC_MODE
          ? (isDeprecated ? "./data/reqs/deprecated/" : "./data/reqs/") + encodeURIComponent(dir) + ".json"
          : "/api/req?ws=" + encodeURIComponent(state.currentWs) + "&dir=" + encodeURIComponent(dir) + "&deprecated=" + (isDeprecated ? "1" : "0");
        const detail = await api(reqUrl);
        if (seq !== state.loadSeq) return;
        state.reqCache[cacheKey] = detail;
        state.reqDetail = detail;
        renderMainReq();
        $("contentArea").scrollTop = 0;
      } catch (err) {
        if (seq !== state.loadSeq) return;
        renderLoadError(dir, err.message);
      } finally {
        endGlobalLoading();
      }
    }

    function renderMainProjectDoc() {
      const p = state.project;
      if (!p) return;
      const docKey = state.view.doc;
      const titles = {
        dashboard: "專案總覽首頁 (" + p.projectName + ")",
        systemSpec: "系統概覽 (project/system-spec.md)",
        index: "需求索引 (project/index.md)",
        refs: "Table / API 關聯對照表 (project/refs.md)",
        masterSchema: "現行系統 DB Schema 快照 (project/master-schema.md)",
        riskMap: "互動式關聯與風險心智圖 (Risk Map)"
      };
      $("docHeader").innerHTML =
        '<div class="doc-title-row"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
        backButtonHtml() +
        '<h1 class="doc-title">' + esc(titles[docKey] || p.projectName) + '</h1></div>' +
        '<div class="doc-meta"><span class="pill">' + esc(p.langLabel) + '</span>' +
        '<span class="pill">Spec v' + esc(p.specVersion) + '</span>' +
        '<span class="pill ' + statusClass(p.systemStatus) + '">' + esc(p.systemStatus) + '</span></div></div>';
      wireBackButton();

      if (docKey === "riskMap") {
        const topBtn = $("backToTopBtn");
        if (topBtn) topBtn.classList.remove("visible");
        const mapSrc = STATIC_MODE ? "./risk-map.html" : "/api/risk-map-html?ws=" + encodeURIComponent(state.currentWs);
        $("contentArea").innerHTML =
          '<div class="card full"><iframe class="risk-frame" src="' + mapSrc + '"></iframe></div>';
        return;
      }

      if (docKey === "dashboard") {
        renderDashboardView(p);
        return;
      }

      const s = p.summary;
      let statsHtml = "";
      if (docKey === "systemSpec") {
        statsHtml =
          '<div class="stats-grid">' +
          '<div class="stat-box"><div class="stat-label">已歸檔需求</div><div class="stat-val">' + s.activeCount + '</div></div>' +
          '<div class="stat-box"><div class="stat-label">草稿</div><div class="stat-val">' + s.draftCount + '</div></div>' +
          '<div class="stat-box"><div class="stat-label">已棄用</div><div class="stat-val">' + s.deprecatedCount + '</div></div>' +
          '<div class="stat-box"><div class="stat-label">高／中風險</div><div class="stat-val">' + s.highRiskCount + ' / ' + s.mediumRiskCount + '</div></div>' +
          '</div>';
      }
      const docObj = p.docs[docKey] || { exists: false, html: "" };
      const body = docObj.exists
        ? '<div class="card md-body">' + docObj.html + '</div>'
        : '<div class="card" style="color:#64748b">尚未產生此文件。</div>';
      $("contentArea").innerHTML = statsHtml + body;
      const mdBody = $("contentArea").querySelector(".md-body");
      linkifyReqIds(mdBody);
      if (docKey === "masterSchema") {
        enhanceMasterSchemaNavigation(mdBody);
      }
      appendPageFooter();
    }

    function riskPillHtml(level) {
      const lv = String(level || "").toUpperCase();
      if (lv === "HIGH") return '<span class="pill high">HIGH</span>';
      if (lv === "MEDIUM") return '<span class="pill medium">MEDIUM</span>';
      if (lv === "LOW") return '<span class="pill low">LOW</span>';
      return '<span class="pill">-</span>';
    }

    function renderDashboardView(p) {
      const s = p.summary || {};
      const statsHtml =
        '<div class="stats-grid">' +
        '<div class="stat-box"><div class="stat-label">已歸檔需求</div><div class="stat-val">' + (s.activeCount || 0) + '</div></div>' +
        '<div class="stat-box"><div class="stat-label">草稿</div><div class="stat-val">' + (s.draftCount || 0) + '</div></div>' +
        '<div class="stat-box"><div class="stat-label">已棄用</div><div class="stat-val">' + (s.deprecatedCount || 0) + '</div></div>' +
        '<div class="stat-box"><div class="stat-label">高／中／低風險</div><div class="stat-val">' + (s.highRiskCount || 0) + ' / ' + (s.mediumRiskCount || 0) + ' / ' + (s.lowRiskCount || 0) + '</div></div>' +
        '</div>';

      const quickBar =
        '<div class="dash-quick-bar">' +
        '<button type="button" class="dash-nav-btn" data-dash-doc="systemSpec">📄 系統概覽 (system-spec)</button>' +
        '<button type="button" class="dash-nav-btn" data-dash-doc="index">📑 需求索引 (index.md)</button>' +
        '<button type="button" class="dash-nav-btn" data-dash-doc="refs">🔗 關聯對照表 (refs.md)</button>' +
        '<button type="button" class="dash-nav-btn" data-dash-doc="masterSchema">🗄️ DB 快照 (master-schema)</button>' +
        '<button type="button" class="dash-nav-btn" data-dash-doc="riskMap">🧭 互動風險圖譜 (Risk Map)</button>' +
        '</div>';

      const reqs = p.requirements || [];
      let reqTableHtml = '<div class="card"><h2 style="margin-top:0;font-size:16px">現行需求與草稿總覽 (' + reqs.length + ')</h2>';
      if (reqs.length === 0) {
        reqTableHtml += '<p style="color:#64748b;font-size:13px;margin:0">目前尚無需求或草稿。</p>';
      } else {
        reqTableHtml +=
          '<div style="overflow-x:auto"><table class="dash-table"><thead><tr>' +
          '<th>編號</th><th>標題／目錄</th><th>狀態</th><th>風險</th><th>UML</th><th>快速開啟分頁</th>' +
          '</tr></thead><tbody>' +
          reqs.map((r) => {
            const renderedExt = renderExternalRefHtml(r.externalRef, true);
            const extLink = renderedExt ? ' <span style="font-size:11px">' + renderedExt + '</span>' : '';
            const tabs = [
              { id: "srs", label: "SRS" },
              { id: "uml", label: "UML" },
              { id: "openapi", label: "OpenAPI" },
              { id: "dbSchema", label: "DB" },
              { id: "handoff", label: "Handoff" },
              { id: "history", label: "History" }
            ].map((t) =>
              '<button type="button" class="dash-tab-btn" data-dash-dir="' + esc(r.dir) + '" data-dash-dep="0" data-dash-tab="' + t.id + '">' + t.label + '</button>'
            ).join("");
            return '<tr>' +
              '<td style="white-space:nowrap"><a href="' + esc(buildReqHref(r.dir, false, "srs")) + '" class="tbl-jump-link" data-dash-dir="' + esc(r.dir) + '" data-dash-dep="0" data-dash-tab="srs">' + esc(r.id) + '</a></td>' +
              '<td><strong>' + esc(r.title || r.dir) + '</strong><div style="font-size:11.5px;color:#64748b"><code>' + esc(r.dir) + '</code>' + extLink + '</div></td>' +
              '<td style="white-space:nowrap"><span class="pill ' + statusClass(r.status) + '">' + esc(r.status) + '</span></td>' +
              '<td style="white-space:nowrap">' + riskPillHtml(r.riskLevel) + '</td>' +
              '<td style="white-space:nowrap">' + (r.umlCount || 0) + '</td>' +
              '<td><div class="dash-req-links">' + tabs + '</div></td>' +
              '</tr>';
          }).join("") +
          '</tbody></table></div>';
      }
      reqTableHtml += '</div>';

      const depReqs = p.deprecatedRequirements || [];
      let depHtml = "";
      if (depReqs.length > 0) {
        depHtml = '<div class="card" style="margin-top:16px"><h2 style="margin-top:0;font-size:15px;color:#991b1b">已棄用需求 (_deprecated / ' + depReqs.length + ')</h2>' +
          '<div style="overflow-x:auto"><table class="dash-table"><thead><tr><th>編號</th><th>目錄</th><th>棄用日期</th><th>原因</th></tr></thead><tbody>' +
          depReqs.map((r) =>
            '<tr><td><a href="' + esc(buildReqHref(r.dir, true, "srs")) + '" class="tbl-jump-link" data-dash-dir="' + esc(r.dir) + '" data-dash-dep="1" data-dash-tab="srs">' + esc(r.id) + '</a></td>' +
            '<td><code>' + esc(r.dir) + '</code></td>' +
            '<td style="white-space:nowrap">' + esc(r.deprecatedDate || "-") + '</td>' +
            '<td>' + esc(r.deprecatedReason || "-") + '</td></tr>'
          ).join("") +
          '</tbody></table></div></div>';
      }

      $("contentArea").innerHTML = statsHtml + quickBar + reqTableHtml + depHtml;
      $("contentArea").querySelectorAll("[data-dash-doc]").forEach((btn) => {
        btn.addEventListener("click", () => selectProjectDoc(btn.getAttribute("data-dash-doc")));
      });
      $("contentArea").querySelectorAll("[data-dash-dir]").forEach((el) => {
        el.addEventListener("click", (e) => {
          if (el.tagName === "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
          e.preventDefault();
          selectReq(el.getAttribute("data-dash-dir"), el.getAttribute("data-dash-dep") === "1", el.getAttribute("data-dash-tab") || "srs");
        });
      });
      appendPageFooter();
    }

    function scrollContentToTop() {
      $("contentArea").scrollTo({ top: 0, behavior: "smooth" });
    }

    function scrollToElementInContent(el) {
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      el.classList.remove("flash-highlight");
      void el.offsetWidth;
      el.classList.add("flash-highlight");
      setTimeout(() => el.classList.remove("flash-highlight"), 1450);
    }

    function appendPageFooter() {
      const area = $("contentArea");
      if (!area) return;
      const footer = document.createElement("div");
      footer.className = "page-footer";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-top-footer";
      btn.textContent = "↑ 回到頂部 (TOP)";
      btn.addEventListener("click", scrollContentToTop);
      footer.appendChild(btn);
      area.appendChild(footer);
    }

    function enhanceMasterSchemaNavigation(container) {
      if (!container) return;
      const headings = Array.from(container.querySelectorAll("h3"));
      const headingByTable = new Map();
      const orderedTables = [];
      const usedIds = new Set();
      let idxCounter = 0;
      for (const h3 of headings) {
        const codeEl = h3.querySelector("code");
        const rawName = (codeEl ? codeEl.textContent : h3.textContent || "").trim();
        if (!rawName) continue;
        idxCounter += 1;
        const baseSlug = rawName.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
        let safeId = "tbl-" + (baseSlug || ("table-" + idxCounter));
        if (usedIds.has(safeId)) safeId = safeId + "-" + idxCounter;
        usedIds.add(safeId);
        h3.id = safeId;
        const key = rawName.toLowerCase();
        if (!headingByTable.has(key)) {
          headingByTable.set(key, { name: rawName, id: safeId, el: h3 });
          orderedTables.push({ name: rawName, id: safeId, el: h3 });
        }
      }
      if (orderedTables.length === 0) return;

      const jumpBar = document.createElement("div");
      jumpBar.className = "schema-jump-bar";
      const label = document.createElement("span");
      label.className = "schema-jump-label";
      label.textContent = "快速跳轉資料表：";
      jumpBar.appendChild(label);
      for (const t of orderedTables) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "schema-jump-chip";
        chip.textContent = t.name;
        chip.addEventListener("click", () => scrollToElementInContent(t.el));
        jumpBar.appendChild(chip);
      }
      container.insertBefore(jumpBar, container.firstChild);

      const summaryTable = container.querySelector("table");
      if (summaryTable) {
        summaryTable.querySelectorAll("tbody tr").forEach((tr) => {
          const firstTd = tr.querySelector("td");
          if (!firstTd) return;
          const codeEl = firstTd.querySelector("code");
          const tblName = (codeEl ? codeEl.textContent : firstTd.textContent || "").trim();
          const target = headingByTable.get(tblName.toLowerCase());
          if (!target) return;
          const a = document.createElement("a");
          a.href = "#" + target.id;
          a.className = "tbl-jump-link";
          a.title = "跳轉至 " + target.name + " 欄位明細";
          while (firstTd.firstChild) a.appendChild(firstTd.firstChild);
          firstTd.appendChild(a);
        });
      }
    }

    function linkifyReqIds(container) {
      if (!container || !state.project) return;
      const allReqs = [...(state.project.requirements || []), ...(state.project.deprecatedRequirements || [])];
      if (allReqs.length === 0) return;
      const reqById = new Map();
      for (const r of allReqs) {
        if (r.id && r.id !== "DRAFT") reqById.set(r.id.toUpperCase(), r);
      }
      // Rewrite relative req links so Cmd/Ctrl+Click opens a working new Studio tab
      container.querySelectorAll("a[href]").forEach((a) => {
        const href = a.getAttribute("href") || "";
        if (!href || href.startsWith("#") || href.startsWith("?") || /^[a-z][a-z0-9+.-]*:/i.test(href)) return;
        let cleaned = href.split(/[?#]/)[0].replace(/^(?:\\.\\.?\\/)+/, "");
        try { cleaned = decodeURIComponent(cleaned); } catch (_) {}
        const isDep = cleaned.includes("_deprecated/");
        const segs = cleaned.split("/").filter(Boolean);
        const matched = allReqs.find((r) => Boolean(r.isDeprecated) === isDep && (segs.includes(r.dir) || cleaned === r.dir)) ||
          allReqs.find((r) => segs.includes(r.dir) || cleaned === r.dir);
        if (matched) {
          a.setAttribute("href", buildReqHref(matched.dir, Boolean(matched.isDeprecated), resolveTabFromPath(cleaned)));
        }
      });

      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue || !/REQ-\\d+/i.test(node.nodeValue)) continue;
        if (node.parentElement && node.parentElement.closest("a, pre")) continue;
        // Avoid slicing path-like code spans such as project/REQ-001-login/handoff.md
        if (node.parentElement && node.parentElement.tagName === "CODE" && /[\\/]/.test(node.nodeValue)) continue;
        textNodes.push(node);
      }
      for (const tn of textNodes) {
        const text = tn.nodeValue;
        const frag = document.createDocumentFragment();
        let lastIdx = 0;
        const re = /(^|[^A-Za-z0-9_/-])(REQ-\\d+)(?![A-Za-z0-9_-])/gi;
        let m;
        while ((m = re.exec(text)) !== null) {
          const prefix = m[1] || "";
          const token = m[2];
          const tokenStart = m.index + prefix.length;
          if (tokenStart > lastIdx) frag.appendChild(document.createTextNode(text.slice(lastIdx, tokenStart)));
          const matched = reqById.get(token.toUpperCase());
          if (matched) {
            const a = document.createElement("a");
            a.href = buildReqHref(matched.dir, Boolean(matched.isDeprecated), "srs");
            a.textContent = token;
            a.title = "開啟 " + matched.dir + " SRS";
            a.style.fontWeight = "600";
            a.style.color = "#2563eb";
            frag.appendChild(a);
          } else {
            frag.appendChild(document.createTextNode(token));
          }
          lastIdx = tokenStart + token.length;
        }
        if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
        tn.parentNode.replaceChild(frag, tn);
      }
    }

    function renderMainReq() {
      const d = state.reqDetail;
      if (!d) return;
      const tabs = [
        { id: "srs", label: "SRS 規格" },
        { id: "uml", label: "UML (" + d.files.uml.length + ")" },
        { id: "openapi", label: "OpenAPI (" + d.files.openapi.endpoints.length + ")" },
        { id: "dbSchema", label: "DB Schema" },
        { id: "handoff", label: "Handoff" },
        { id: "history", label: "History" }
      ];

      let tabsHtml = '<div class="tabs">';
      for (const t of tabs) {
        const cls = state.view.tab === t.id ? " active" : "";
        tabsHtml += '<div class="tab' + cls + '" data-tab="' + t.id + '">' + esc(t.label) + '</div>';
      }
      tabsHtml += '</div>';

      const renderedExt = renderExternalRefHtml(d.externalRef, false);
      const extHtml = renderedExt ? '<span>外部單號：' + renderedExt + '</span>' : "";
      $("docHeader").innerHTML =
        '<div class="doc-title-row"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
        backButtonHtml() +
        '<h1 class="doc-title">' + esc(d.dir) + '</h1></div>' +
        '<div class="doc-meta"><span class="pill ' + statusClass(d.status) + '">' + esc(d.status) + '</span>' + extHtml + '</div></div>' +
        tabsHtml;
      wireBackButton();

      $("docHeader").querySelectorAll("[data-tab]").forEach((el) => {
        el.addEventListener("click", () => {
          state.view.tab = normalizeReqTab(el.getAttribute("data-tab"));
          syncUrlState();
          renderMainReq();
          $("contentArea").scrollTop = 0;
          const topBtn = $("backToTopBtn");
          if (topBtn) topBtn.classList.remove("visible");
        });
      });

      const tab = normalizeReqTab(state.view.tab);
      state.view.tab = tab;
      if (tab === "srs" || tab === "dbSchema" || tab === "handoff" || tab === "history") {
        const f = d.files[tab];
        $("contentArea").innerHTML = f && f.exists
          ? '<div class="card md-body">' + f.html + '</div>'
          : '<div class="card" style="color:#64748b">尚未建立檔案。</div>';
        linkifyReqIds($("contentArea").querySelector(".md-body"));
        appendPageFooter();
        return;
      }

      if (tab === "uml") {
        if (d.files.uml.length === 0) {
          $("contentArea").innerHTML = '<div class="card" style="color:#64748b">uml/ 目錄下無 .puml 檔案。</div>';
          appendPageFooter();
          return;
        }
        const noSvgMsg = STATIC_MODE
          ? "匯出靜態網站時未渲染 PlantUML SVG，顯示原始碼："
          : "本機未安裝 PlantUML CLI，顯示原始碼：";
        $("contentArea").innerHTML = d.files.uml
          .map((u) => {
            const inner = u.svg
              ? '<div class="uml-svg-wrap">' + u.svg + '</div>'
              : '<div style="padding:12px"><div style="font-size:12px;color:#64748b;margin-bottom:8px">' + noSvgMsg + '</div><pre class="raw-code">' + esc(u.raw) + '</pre></div>';
            return '<div class="uml-card"><div class="uml-card-head"><span>uml/' + esc(u.name) + '</span></div>' + inner + '</div>';
          })
          .join("");
        appendPageFooter();
        return;
      }

      if (tab === "openapi") {
        const oa = d.files.openapi;
        if (!oa.exists) {
          $("contentArea").innerHTML = '<div class="card" style="color:#64748b">無 openapi.yaml 檔案。</div>';
          appendPageFooter();
          return;
        }
        const det = oa.details || { info: {}, endpoints: oa.endpoints || [], schemas: [] };
        let html = '<div class="card">';
        if (det.info && (det.info.title || det.info.version || det.info.description)) {
          html +=
            '<div style="border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:16px">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<h2 style="margin:0;font-size:18px">' + esc(det.info.title || "OpenAPI Specification") + '</h2>' +
            (det.info.version ? '<span class="pill">v' + esc(det.info.version) + '</span>' : '') +
            '</div>' +
            (det.info.description ? '<p style="margin:6px 0 0;color:#475569;font-size:13px">' + esc(det.info.description) + '</p>' : '') +
            '</div>';
        }

        html += '<h3 style="margin-top:0">API 端點契約 (' + (det.endpoints ? det.endpoints.length : 0) + ')</h3>';
        if (!det.endpoints || det.endpoints.length === 0) {
          html += '<p style="color:#64748b;font-size:13px">未定義 API 端點（純資料／非 API 需求）。</p>';
        } else {
          for (const ep of det.endpoints) {
            const mLower = String(ep.method || "get").toLowerCase();
            const resps = Array.isArray(ep.responses) ? ep.responses : [];
            const respHtml = resps.length
              ? '<div class="oa-resp-list">' +
                resps.map((r) => {
                  const sc = String(r.code || "");
                  const cls = sc.startsWith("2") ? "s2" : sc.startsWith("4") ? "s4" : sc.startsWith("5") ? "s5" : "";
                  return '<span class="oa-resp-pill ' + cls + '"><strong>' + esc(sc) + '</strong>' + (r.description ? ' ' + esc(r.description) : '') + '</span>';
                }).join("") +
                '</div>'
              : "";
            html +=
              '<div class="oa-ep-card">' +
              '<div class="oa-ep-head"><span class="method-badge ' + esc(mLower) + '">' + esc(ep.method) + '</span><code>' + esc(ep.path) + '</code>' +
              (ep.summary ? '<span style="color:#475569;font-size:13px">' + esc(ep.summary) + '</span>' : '') +
              '</div>' + respHtml + '</div>';
          }
        }

        if (det.schemas && det.schemas.length > 0) {
          html += '<h3 style="margin-top:20px">資料模型 (Schemas)</h3>';
          for (const sc of det.schemas) {
            html += '<div style="margin-bottom:16px"><div style="font-weight:700;font-size:13.5px;margin-bottom:6px"><code>' + esc(sc.name) + '</code> <span class="pill">' + esc(sc.type || "object") + '</span></div>';
            if (sc.properties && sc.properties.length > 0) {
              html +=
                '<table style="width:100%;border-collapse:collapse;font-size:12.5px">' +
                '<thead><tr><th style="text-align:left;border:1px solid #e2e8f0;padding:6px 9px;background:#f8fafc">欄位</th><th style="text-align:left;border:1px solid #e2e8f0;padding:6px 9px;background:#f8fafc">型別</th><th style="text-align:left;border:1px solid #e2e8f0;padding:6px 9px;background:#f8fafc">必填</th><th style="text-align:left;border:1px solid #e2e8f0;padding:6px 9px;background:#f8fafc">說明</th><th style="text-align:left;border:1px solid #e2e8f0;padding:6px 9px;background:#f8fafc">範例</th></tr></thead><tbody>' +
                sc.properties.map((p) =>
                  '<tr><td style="border:1px solid #e2e8f0;padding:6px 9px"><code>' + esc(p.name) + '</code></td>' +
                  '<td style="border:1px solid #e2e8f0;padding:6px 9px"><code>' + esc(p.type || "-") + '</code></td>' +
                  '<td style="border:1px solid #e2e8f0;padding:6px 9px">' + (p.required ? '<span class="pill warn">必填</span>' : '-') + '</td>' +
                  '<td style="border:1px solid #e2e8f0;padding:6px 9px">' + esc(p.description || "-") + '</td>' +
                  '<td style="border:1px solid #e2e8f0;padding:6px 9px">' + (p.example ? '<code>' + esc(p.example) + '</code>' : '-') + '</td></tr>'
                ).join("") +
                '</tbody></table>';
            }
            html += '</div>';
          }
        }

        html += '<details style="margin-top:14px"><summary style="cursor:pointer;font-size:13px;font-weight:600;color:#475569">檢視原始 openapi.yaml</summary><pre class="raw-code" style="margin-top:8px">' + esc(oa.raw) + '</pre></details></div>';
        $("contentArea").innerHTML = html;
        appendPageFooter();
      }
    }

    function showBanner(ok, title, detailHtml) {
      const el = $("actionBanner");
      el.className = "action-banner visible " + (ok ? "ok" : "err");
      el.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><strong>' + esc(title) + '</strong><button onclick="document.getElementById(\\'actionBanner\\').classList.remove(\\'visible\\')" style="border:0;background:none;cursor:pointer;font-weight:700">×</button></div>' + (detailHtml || "");
    }

    async function runAction(action) {
      const target = action === "pdf" && state.view.kind === "req" ? state.view.dir : undefined;
      const btnMap = { check: $("btnCheck"), reindex: $("btnReindex"), pdf: $("btnPdf") };
      const activeBtn = btnMap[action];
      const origText = activeBtn ? activeBtn.textContent : "";
      if (activeBtn) {
        activeBtn.disabled = true;
        activeBtn.textContent = "執行中...";
      }
      beginGlobalLoading();
      try {
        const res = await api("/api/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ws: state.currentWs, action, target })
        });
        if (action === "check") {
          const j = res.json;
          if (j) {
            const items = [...(j.issues || []), ...(j.warnings || [])];
            const list = items.length
              ? '<ul style="margin:6px 0 0;padding-left:18px">' + items.map((it) => '<li><code>' + esc(it.rule) + '</code> ' + esc(it.file || it.reqDir || "") + ': ' + esc(it.message) + '</li>').join("") + '</ul>'
              : '<div style="margin-top:4px">所有必要檔案、索引、版號與規格一致。</div>';
            showBanner(Boolean(j.ok), j.ok ? "check --strict 通過" : "check --strict 發現問題", list);
          } else {
            const combined = [res.stdout, res.stderr].filter(Boolean).join("\\n");
            showBanner(res.status === 0, "check 完成", '<pre style="margin:6px 0 0;white-space:pre-wrap">' + esc(combined) + '</pre>');
          }
        } else {
          const combined = [res.stdout, res.stderr].filter(Boolean).join("\\n");
          showBanner(res.status === 0, action + (res.status === 0 ? " 完成" : " 失敗"), '<pre style="margin:6px 0 0;white-space:pre-wrap">' + esc(combined) + '</pre>');
          if (action === "reindex") {
            await loadProject();
          }
        }
      } catch (err) {
        showBanner(false, "執行失敗", esc(err.message));
      } finally {
        if (activeBtn) {
          activeBtn.textContent = origText;
          activeBtn.disabled = action === "pdf" ? (state.view.kind !== "req" || state.view.deprecated) : false;
        }
        endGlobalLoading();
      }
    }

    $("wsSelect").addEventListener("change", async (e) => {
      state.currentWs = e.target.value;
      state.navHistory = [];
      state.view = { kind: "project", doc: "dashboard" };
      await loadProject();
    });
    $("reqFilter").addEventListener("input", (e) => {
      state.filter = e.target.value;
      renderSidebar();
    });
    $("btnCheck").addEventListener("click", () => runAction("check"));
    $("btnReindex").addEventListener("click", () => runAction("reindex"));
    $("btnPdf").addEventListener("click", () => runAction("pdf"));
    $("btnRefresh").addEventListener("click", () => loadProject());
    $("addWsBtn").addEventListener("click", () => {
      $("wsModalErr").textContent = "";
      $("wsPathInput").value = "";
      $("addWsModal").showModal();
    });
    $("browseWsBtn").addEventListener("click", async () => {
      const btn = $("browseWsBtn");
      $("wsModalErr").textContent = "";
      btn.disabled = true;
      btn.textContent = "開啟中...";
      try {
        const res = await api("/api/pick-folder", { method: "POST" });
        if (res.path) {
          $("wsPathInput").value = res.path;
        } else if (!res.cancelled && res.error) {
          $("wsModalErr").textContent = res.error;
        }
      } catch (err) {
        $("wsModalErr").textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = "選擇資料夾...";
      }
    });
    $("cancelWsBtn").addEventListener("click", () => $("addWsModal").close());
    $("confirmWsBtn").addEventListener("click", async () => {
      const p = $("wsPathInput").value.trim();
      if (!p) return;
      const btn = $("confirmWsBtn");
      btn.disabled = true;
      btn.textContent = "加入中...";
      beginGlobalLoading();
      try {
        await api("/api/workspaces", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: p })
        });
        $("addWsModal").close();
        await loadWorkspaces(p);
      } catch (err) {
        $("wsModalErr").textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = "加入並切換";
        endGlobalLoading();
      }
    });

    function resolveTabFromPath(pathStr) {
      const lower = String(pathStr || "").toLowerCase();
      if (lower.includes("uml/") || lower.endsWith(".puml")) return "uml";
      if (lower.endsWith("openapi.yaml") || lower.endsWith("openapi.yml")) return "openapi";
      if (lower.endsWith("db-schema.md")) return "dbSchema";
      if (lower.endsWith("handoff.md")) return "handoff";
      if (lower.endsWith("history.md")) return "history";
      return "srs";
    }

    $("backToTopBtn").addEventListener("click", scrollContentToTop);
    $("contentArea").addEventListener("scroll", () => {
      const btn = $("backToTopBtn");
      if (btn) btn.classList.toggle("visible", $("contentArea").scrollTop > 120);
    });

    $("contentArea").addEventListener("click", (e) => {
      const anchor = e.target && e.target.closest ? e.target.closest("a") : null;
      if (!anchor || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const href = anchor.getAttribute("href") || "";
      if (!href) return;
      if (href.startsWith("#")) {
        const targetId = href.slice(1);
        if (!targetId) return;
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          e.preventDefault();
          scrollToElementInContent(targetEl);
        }
        return;
      }
      if (href.startsWith("?")) {
        e.preventDefault();
        const sp = new URLSearchParams(href.slice(1));
        if (sp.get("kind") === "req" && sp.get("dir")) {
          selectReq(sp.get("dir"), sp.get("dep") === "1", normalizeReqTab(sp.get("tab")));
        } else if (sp.get("kind") === "project" && sp.get("doc")) {
          selectProjectDoc(sp.get("doc"));
        }
        return;
      }
      if (/^https?:\\/\\//i.test(href)) {
        e.preventDefault();
        window.open(href, "_blank", "noopener,noreferrer");
        return;
      }
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        return;
      }
      e.preventDefault();
      let cleaned = href.split(/[?#]/)[0].replace(/^(?:\\.\\.?\\/)+/, "");
      try {
        cleaned = decodeURIComponent(cleaned);
      } catch (_) {}
      const p = state.project;
      if (!p) return;

      const isDepLink = cleaned.includes("_deprecated/");
      const segments = cleaned.split("/").filter(Boolean);
      const reqList = isDepLink ? (p.deprecatedRequirements || []) : [...(p.requirements || []), ...(p.deprecatedRequirements || [])];
      const matchedReq = reqList.find((r) => segments.includes(r.dir) || cleaned === r.dir);
      if (matchedReq) {
        selectReq(matchedReq.dir, Boolean(matchedReq.isDeprecated), resolveTabFromPath(cleaned));
        return;
      }

      if (state.view.kind === "req") {
        const lower = cleaned.toLowerCase();
        if (lower.startsWith("uml/") || lower.endsWith(".puml") || ["srs.md", "openapi.yaml", "openapi.yml", "db-schema.md", "handoff.md", "history.md"].includes(pathBasename(lower))) {
          state.view.tab = resolveTabFromPath(cleaned);
          syncUrlState();
          renderMainReq();
          return;
        }
      }

      const base = pathBasename(cleaned.toLowerCase());
      if (!isDepLink) {
        if (base === "system-spec.md") selectProjectDoc("systemSpec");
        else if (base === "index.md") selectProjectDoc("index");
        else if (base === "refs.md") selectProjectDoc("refs");
        else if (base === "master-schema.md") selectProjectDoc("masterSchema");
        else if (base === "risk-map.html" || base === "mindmap.puml") selectProjectDoc("riskMap");
      }
    });

    function pathBasename(p) {
      const parts = String(p || "").split("/");
      return parts[parts.length - 1] || "";
    }

    initViewFromUrl();
    loadWorkspaces();
  </script>
</body>
</html>`;
}

function spawnAsync(cmd, args, options = {}) {
  return new Promise((resolve) => {
    const { timeout = 30000, cwd } = options;
    let settled = false;
    let timedOut = false;
    let timer = null;
    const isPosix = process.platform !== "win32";
    const child = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"], detached: isPosix });
    const outChunks = [];
    const errChunks = [];
    child.stdout.on("data", (d) => outChunks.push(d));
    child.stderr.on("data", (d) => errChunks.push(d));
    const finish = (status, error = null) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve({
        status,
        stdout: Buffer.concat(outChunks).toString("utf8"),
        stderr: Buffer.concat(errChunks).toString("utf8"),
        timedOut,
        error
      });
    };
    if (timeout > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        try {
          if (isPosix && child.pid) {
            process.kill(-child.pid, "SIGKILL");
          } else if (process.platform === "win32" && child.pid) {
            spawnSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { stdio: "ignore" });
          } else {
            child.kill("SIGKILL");
          }
        } catch (_) {
          try {
            child.kill("SIGKILL");
          } catch (__) {}
        }
        try { child.stdout.destroy(); } catch (_) {}
        try { child.stderr.destroy(); } catch (_) {}
        finish(null);
      }, timeout);
    }
    child.on("error", (err) => finish(null, err));
    child.on("close", (code) => finish(code));
  });
}

async function pickLocalFolder() {
  if (process.platform === "darwin") {
    const res = await spawnAsync(
      "osascript",
      ["-e", 'POSIX path of (choose folder with prompt "選擇 sa-spec 專案目錄")'],
      { timeout: 60000 }
    );
    if (res.status === 0 && res.stdout && res.stdout.trim()) {
      return { ok: true, cancelled: false, path: path.resolve(res.stdout.trim()) };
    }
    if (/-128|User canceled/i.test(res.stderr || "")) {
      return { ok: true, cancelled: true, path: "" };
    }
    return { ok: false, supported: false, error: res.timedOut ? "資料夾選擇逾時。" : "無法開啟 macOS 資料夾選擇視窗，請手動輸入路徑。" };
  }
  if (process.platform === "win32") {
    const psScript = [
      "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
      "Add-Type -AssemblyName System.Windows.Forms",
      "$f = New-Object System.Windows.Forms.Form",
      "$f.TopMost = $true",
      "$d = New-Object System.Windows.Forms.FolderBrowserDialog",
      "$d.Description = 'Select sa-spec project folder'",
      "if ($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.SelectedPath }",
      "$f.Dispose()"
    ].join("; ");
    const res = await spawnAsync("powershell", ["-NoProfile", "-STA", "-Command", psScript], { timeout: 60000 });
    if (res.timedOut) {
      return { ok: false, supported: false, error: "資料夾選擇逾時，請手動輸入路徑。" };
    }
    if (res.status === 0) {
      const picked = (res.stdout || "").trim();
      return picked
        ? { ok: true, cancelled: false, path: path.resolve(picked) }
        : { ok: true, cancelled: true, path: "" };
    }
    return { ok: false, supported: false, error: "無法開啟 Windows 資料夾選擇視窗，請手動輸入路徑。" };
  }
  if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    return { ok: false, supported: false, error: "目前環境無桌面顯示（未設定 DISPLAY/WAYLAND_DISPLAY），請直接輸入路徑。" };
  }
  for (const [cmd, cmdArgs] of [
    ["zenity", ["--file-selection", "--directory", "--title=選擇 sa-spec 專案目錄"]],
    ["kdialog", ["--getexistingdirectory", os.homedir()]]
  ]) {
    const which = spawnSync("which", [cmd], { encoding: "utf8" });
    if (which.status === 0 && which.stdout.trim()) {
      const res = await spawnAsync(cmd, cmdArgs, { timeout: 60000 });
      if (res.timedOut) {
        return { ok: false, supported: false, error: "資料夾選擇逾時，請手動輸入路徑。" };
      }
      if (res.status === 0 && res.stdout && res.stdout.trim()) {
        return { ok: true, cancelled: false, path: path.resolve(res.stdout.trim()) };
      }
      if (/cannot open display|unable to init server|cannot connect to x server/i.test(res.stderr || "")) {
        return { ok: false, supported: false, error: "無法開啟圖形資料夾視窗，請直接輸入路徑。" };
      }
      return { ok: true, cancelled: true, path: "" };
    }
  }
  return { ok: false, supported: false, error: "目前環境不支援原生資料夾選擇視窗，請直接輸入路徑。" };
}

function createUiRequestHandler({ initialCwd, rootDir, packageVersion, onlineUml = false, pickFolder = null, getExpectedPort = null }) {
  const cliPath = path.join(rootDir, "bin", "sa-spec.js");

  return async (req, res) => {
    try {
      if (!isAllowedLocalRequest(req, getExpectedPort)) {
        sendJson(res, 403, { error: "Forbidden origin or host" });
        return;
      }
      const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
      const pathname = reqUrl.pathname;

      if (req.method === "GET" && pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(buildStudioHtml(packageVersion));
        return;
      }

      if (req.method === "GET" && pathname === "/api/workspaces") {
        const list = loadRegisteredWorkspaces(initialCwd).map(summarizeWorkspace);
        const resolvedInit = path.resolve(initialCwd);
        const current = list.some((w) => w.path === resolvedInit)
          ? resolvedInit
          : (list[0] ? list[0].path : "");
        sendJson(res, 200, { current, workspaces: list });
        return;
      }

      if (req.method === "POST" && pathname === "/api/pick-folder") {
        const picker = typeof pickFolder === "function" ? pickFolder : pickLocalFolder;
        const picked = await picker();
        sendJson(res, 200, picked);
        return;
      }

      if (req.method === "POST" && pathname === "/api/workspaces") {
        const body = await readJsonBody(req);
        const target = body && body.path ? path.resolve(String(body.path)) : "";
        if (!isValidSaSpecWorkspace(target)) {
          sendJson(res, 400, { error: "目錄不存在或未初始化 sa-spec（缺少 project/）" });
          return;
        }
        const current = loadRegisteredWorkspaces(initialCwd);
        if (!current.includes(target)) current.push(target);
        saveRegisteredWorkspaces(current);
        sendJson(res, 200, { ok: true, workspaces: current.map(summarizeWorkspace) });
        return;
      }

      if (req.method === "DELETE" && pathname === "/api/workspaces") {
        const body = await readJsonBody(req);
        const target = body && body.path ? path.resolve(String(body.path)) : "";
        const next = loadRegisteredWorkspaces(initialCwd).filter((w) => w !== target);
        saveRegisteredWorkspaces(next);
        sendJson(res, 200, { ok: true, workspaces: next.map(summarizeWorkspace) });
        return;
      }

      if (req.method === "GET" && pathname === "/api/project") {
        const ws = resolveAllowedWorkspace(reqUrl.searchParams.get("ws"), initialCwd);
        if (!ws) {
          sendJson(res, 400, { error: "無效或未註冊的工作區目錄" });
          return;
        }
        sendJson(res, 200, getProjectPayload(ws));
        return;
      }

      if (req.method === "GET" && pathname === "/api/req") {
        const ws = resolveAllowedWorkspace(reqUrl.searchParams.get("ws"), initialCwd);
        const dir = reqUrl.searchParams.get("dir") || "";
        const isDeprecated = reqUrl.searchParams.get("deprecated") === "1";
        if (!ws) {
          sendJson(res, 400, { error: "無效或未註冊的工作區目錄" });
          return;
        }
        const detail = getRequirementDetailPayload(ws, dir, isDeprecated, { onlineUml });
        if (!detail) {
          sendJson(res, 404, { error: "找不到指定需求目錄" });
          return;
        }
        sendJson(res, 200, detail);
        return;
      }

      if (req.method === "GET" && pathname === "/api/risk-map-html") {
        const ws = resolveAllowedWorkspace(reqUrl.searchParams.get("ws"), initialCwd);
        if (!ws) {
          sendJson(res, 400, { error: "無效或未註冊的工作區目錄" });
          return;
        }
        const html = buildInteractiveRiskMapHtml(buildRiskMap(ws));
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(html);
        return;
      }

      if (req.method === "POST" && pathname === "/api/action") {
        const body = await readJsonBody(req);
        const ws = resolveAllowedWorkspace(body && body.ws, initialCwd);
        if (!ws) {
          sendJson(res, 400, { error: "無效或未註冊的工作區目錄" });
          return;
        }
        const action = String((body && body.action) || "");
        let cliArgs = null;
        if (action === "check") {
          cliArgs = ["check", "--strict", "--json"];
        } else if (action === "reindex") {
          cliArgs = ["reindex"];
        } else if (action === "pdf") {
          const target = String((body && body.target) || "").trim();
          if (!isSafeChildDirName(target)) {
            sendJson(res, 400, { error: "pdf 目標需求無效" });
            return;
          }
          cliArgs = ["pdf", target];
        } else {
          sendJson(res, 400, { error: `不支援的操作: ${action}` });
          return;
        }
        const timeoutMs = action === "pdf" ? 90000 : 30000;
        const run = await spawnAsync(process.execPath, [cliPath, ...cliArgs], {
          cwd: ws,
          timeout: timeoutMs
        });
        let parsedJson = null;
        if (action === "check" && run.stdout) {
          try {
            parsedJson = JSON.parse(run.stdout);
          } catch (_) {}
        }
        const errMsg = run.timedOut
          ? `執行逾時（超過 ${Math.round(timeoutMs / 1000)} 秒）。`
          : run.error
            ? run.error.message
            : run.stderr || "";
        sendJson(res, 200, {
          ok: run.status === 0,
          status: run.status,
          stdout: run.stdout || "",
          stderr: errMsg,
          json: parsedJson
        });
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (!res.writableEnded && !res.destroyed) {
        const status = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
        sendJson(res, status, { error: err && err.message ? err.message : "Internal error" });
      }
    }
  };
}

function createUiServer(options) {
  let server = null;
  const handler = createUiRequestHandler({
    ...options,
    getExpectedPort: () => {
      const addr = server && server.address();
      return addr && typeof addr === "object" ? addr.port : null;
    }
  });
  server = http.createServer(handler);
  return server;
}

function openBrowserUrl(url) {
  try {
    if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch (_) {}
}

function exportStaticUi(wsPath, outDir, options = {}) {
  const { packageVersion = "0.0.0", onlineUml = false } = options;
  if (!isValidSaSpecWorkspace(wsPath)) {
    throw new Error(`找不到有效的 project/ 目錄：${wsPath}`);
  }
  const absWs = path.resolve(wsPath);
  const absProj = path.join(absWs, "project");
  const absOut = path.resolve(absWs, outDir || "dist");
  const relToProj = path.relative(absProj, absOut);
  if (absOut === absWs || relToProj === "" || (!relToProj.startsWith("..") && !path.isAbsolute(relToProj))) {
    throw new Error(`不允許將靜態網站匯出至專案根目錄或 project/ 內部：${absOut}`);
  }
  const dataDir = path.join(absOut, "data");
  const reqsDir = path.join(dataDir, "reqs");
  const depReqsDir = path.join(reqsDir, "deprecated");
  if (fs.existsSync(dataDir)) {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  fs.mkdirSync(depReqsDir, { recursive: true });

  const projectPayload = getProjectPayload(wsPath);
  fs.writeFileSync(path.join(absOut, "index.html"), buildStudioHtml(packageVersion, { staticMode: true }), "utf8");
  fs.writeFileSync(path.join(absOut, "risk-map.html"), buildInteractiveRiskMapHtml(buildRiskMap(wsPath)), "utf8");
  fs.writeFileSync(path.join(absOut, ".nojekyll"), "", "utf8");
  fs.writeFileSync(path.join(dataDir, "project.json"), JSON.stringify(projectPayload), "utf8");

  let exportedCount = 0;
  for (const r of projectPayload.requirements || []) {
    const detail = getRequirementDetailPayload(wsPath, r.dir, false, { onlineUml });
    if (detail) {
      fs.writeFileSync(path.join(reqsDir, `${r.dir}.json`), JSON.stringify(detail), "utf8");
      exportedCount += 1;
    }
  }
  for (const r of projectPayload.deprecatedRequirements || []) {
    const detail = getRequirementDetailPayload(wsPath, r.dir, true, { onlineUml });
    if (detail) {
      fs.writeFileSync(path.join(depReqsDir, `${r.dir}.json`), JSON.stringify(detail), "utf8");
      exportedCount += 1;
    }
  }
  return { outDir: absOut, reqCount: exportedCount };
}

function runUi(args = [], context = {}) {
  const { cwd = process.cwd(), rootDir = path.resolve(__dirname, ".."), packageVersion = "0.0.0", fail } = context;
  const onlineUml = args.includes("--online-uml");
  const exportIdx = args.findIndex((a) => a === "--export" || a.startsWith("--export="));
  if (exportIdx !== -1) {
    const exportArg = args[exportIdx];
    let targetDir = null;
    if (exportArg.startsWith("--export=")) {
      targetDir = exportArg.slice("--export=".length).trim() || null;
    } else if (args[exportIdx + 1] && !args[exportIdx + 1].startsWith("-")) {
      targetDir = args[exportIdx + 1];
    }
    if (!targetDir) {
      targetDir = getOption(args, "--output") || "dist";
    }
    try {
      const res = exportStaticUi(cwd, targetDir, { packageVersion, onlineUml });
      console.log(`sa-spec ui: 已匯出靜態網站至 ${res.outDir}（共 ${res.reqCount} 個需求與 Risk Map）`);
      return res;
    } catch (err) {
      if (fail) fail(err.message);
      return null;
    }
  }

  const rawPort = getOption(args, "--port");
  const port = rawPort !== null ? parseInt(rawPort, 10) : 4310;
  if (!Number.isFinite(port) || port < 0 || port > 65535) {
    if (fail) fail(`無效的連接埠: "${rawPort}"`);
    return null;
  }
  const noOpen = args.includes("--no-open") || process.env.NODE_ENV === "test" || Boolean(process.env.CI);
  const server = createUiServer({ initialCwd: cwd, rootDir, packageVersion, onlineUml });

  server.on("error", (err) => {
    const msg =
      err && err.code === "EADDRINUSE"
        ? `連接埠 ${port} 已被佔用，請改用其他連接埠啟動（例如：sa-spec ui --port ${port + 1}）。`
        : err && err.code === "EACCES"
          ? `無權限綁定連接埠 ${port}，請改用 1024 以上之連接埠（例如：sa-spec ui --port 4310）。`
          : `啟動 sa-spec Studio 失敗: ${err && err.message ? err.message : String(err)}`;
    if (fail) fail(msg);
    else {
      console.error(msg);
      process.exitCode = 1;
    }
  });

  server.listen(port, "127.0.0.1", () => {
    const addr = server.address();
    const actualPort = addr && typeof addr === "object" ? addr.port : port;
    const url = `http://127.0.0.1:${actualPort}`;
    console.log(`sa-spec Studio 已啟動於: ${url}`);
    console.log("按 Ctrl+C 停止伺服器。");
    if (!noOpen) {
      openBrowserUrl(url);
    }
  });

  return server;
}

module.exports = {
  createUiRequestHandler,
  createUiServer,
  exportStaticUi,
  registerWorkspace,
  runUi
};
