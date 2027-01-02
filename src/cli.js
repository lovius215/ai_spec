const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const {
  buildHtmlDocument,
  convertMarkdownFileToPdf,
  buildMergedRequirementMarkdown,
  renderHtmlToPdf,
  renderHtmlToFile
} = require("./pdf");
const {
  SUPPORTED_LANGS,
  formatLocalDate,
  getLangStrings,
  detectProjectLanguage,
  extractStatusFromContent,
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
} = require("./i18n");
const {
  isGitWorkingTree,
  ensureGitRepository,
  hasHeadCommit,
  getDefaultRemote,
  fetchRemote,
  pushBranchToRemote,
  detectMainBranch,
  getCurrentBranch,
  getLatestMaxReqId,
  remoteBranchHasReqId,
  mainBranchHasSameReqDir,
  deleteFeatureBranch,
  getPreCommitHookStatus,
  installPreCommitHook,
  removePreCommitHook
} = require("./git");
const {
  DEPRECATED_DIR_NAME,
  runDoctor,
  runCheck,
  validateSingleRequirementDir,
  isDraftSpecDir,
  isExistingDir,
  isExistingFile,
  isReqDirName,
  buildImpactIndex,
  inspectOpenApiPathsAndRefs,
  extractDbTables,
  buildMasterSchemaData
} = require("./validator");
const {
  buildRiskMap,
  queryFocusBlastRadius,
  formatTerminalMap,
  buildMindmapPlantUml,
  buildInteractiveRiskMapHtml
} = require("./map");
const { runInstructions, runRules, runTemplatesList, getOption, getPositionalArgs } = require("./instructions");
const { runUi, registerWorkspace } = require("./ui");

const cwd = process.cwd();
const rootDir = path.resolve(__dirname, "..");
const templatesDir = path.join(rootDir, "templates");

function getPackageVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  return pkg.version;
}

function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  try {
    switch (command) {
      case "init":
        initProject(args.slice(1));
        return;
      case "new":
        createReqTemplate(args.slice(1));
        return;
      case "revise":
        reviseReq(args.slice(1));
        return;
      case "finalize":
        finalizeReq(args.slice(1));
        return;
      case "deprecate":
        deprecateReq(args.slice(1));
        return;
      case "restore":
        restoreReq(args.slice(1));
        return;
      case "reindex":
        reindexProject();
        return;
      case "check":
        runCheck(cwd, isSourceRepo(), getPackageVersion(), showStatus, args.slice(1));
        return;
      case "upgrade":
      case "update":
        upgradeProject(args.slice(1));
        return;
      case "doctor":
        runDoctor(cwd, getPackageVersion());
        return;
      case "status":
        showStatus();
        return;
      case "template":
        runTemplate(args.slice(1));
        return;
      case "templates":
        runTemplatesList({ cwd, templatesDir, args: args.slice(1), fail });
        return;
      case "instructions":
        runInstructions({
          cwd,
          templatesDir,
          isSourceRepoFlag: isSourceRepo(),
          packageVersion: getPackageVersion(),
          args: args.slice(1),
          fail
        });
        return;
      case "rules":
        runRules({ cwd, templatesDir, args: args.slice(1), fail });
        return;
      case "pdf":
        runPdf(args.slice(1));
        return;
      case "hooks":
        runHooks(args.slice(1));
        return;
      case "impact":
        runImpact(args.slice(1));
        return;
      case "map":
        runMap(args.slice(1));
        return;
      case "ui":
        runUi(args.slice(1), { cwd, rootDir, packageVersion: getPackageVersion(), fail });
        return;
      case "pages":
        runPagesCommand(args.slice(1));
        return;
      case "version":
      case "--version":
      case "-v":
        showVersion();
        return;
      case "help":
      case "--help":
      case "-h":
      case undefined:
        showHelp();
        return;
      default:
        fail(`Unknown command: ${command}`);
    }
  } catch (err) {
    fail(err && err.message ? err.message : String(err));
  }
}

function isSourceRepo() {
  if (path.resolve(cwd) === path.resolve(rootDir)) {
    return true;
  }
  const pkgPath = path.join(cwd, "package.json");
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      return pkg && pkg.name === "@loviusc/sa-spec";
    } catch (_) {
      return false;
    }
  }
  return false;
}

function initProject(args = []) {
  const includeRules = args.includes("--full");
  const installHooks = args.includes("--hooks");
  const langArg = getOption(args, "--lang");
  let langConfig = SUPPORTED_LANGS["zh-tw"];
  if (langArg) {
    const key = langArg.toLowerCase().trim().replace(/_/g, "-");
    if (SUPPORTED_LANGS[key]) {
      langConfig = SUPPORTED_LANGS[key];
    } else {
      fail(`不支援的語言代碼 "${langArg}"，支援語系: zh-TW, en, zh-CN, ja, ko。`);
      return;
    }
  }

  const version = getPackageVersion();
  const gitRes = ensureGitRepository(cwd);
  const projDirRes = ensureDir("project");
  if (projDirRes.action === "warn") {
    return;
  }

  const results = [
    gitRes,
    projDirRes,
    writeGeneratedFileIfMissing("AGENTS.md", buildLocalizedAgentsMarkdown(langConfig.code, templatesDir)),
    writeGeneratedFileIfMissing("readme.md", buildWorkspaceReadmeMarkdown(langConfig.code)),
    writeGeneratedFileIfMissing(path.join("project", "index.md"), buildIndexMarkdown(langConfig.code)),
    writeGeneratedFileIfMissing(path.join("project", "refs.md"), buildRefsMarkdown(langConfig.code)),
    writeGeneratedFileIfMissing(path.join("project", "master-schema.md"), buildMasterSchemaMarkdown(langConfig.code, [])),
    writeGeneratedFileIfMissing(
      path.join("project", "system-spec.md"),
      buildSystemSpecMarkdown(langConfig, version)
    )
  ];

  if (installHooks) {
    results.push(installPreCommitHook(cwd, { force: args.includes("--force") }));
  }
  if (!isSourceRepo()) {
    registerWorkspace(cwd);
  }

  const actualLang = detectProjectLanguage(cwd);
  printResultList("init", results);
  console.log(`專案規格主要語言已設定為: ${actualLang.label}`);
  if (includeRules) {
    console.log(
      "提示: 完整分析規範與補充規則已內建於 sa-spec CLI（透過 sa-spec instructions / sa-spec rules 讀取），專案目錄不額外建立 skills/ 與 rules/。"
    );
  }
}

function showStatus(showHeading = true) {
  if (showHeading) {
    console.log("sa-spec status");
  }

  const systemSpecPath = path.join(cwd, "project", "system-spec.md");
  const indexPath = path.join(cwd, "project", "index.md");

  if (isExistingFile(systemSpecPath)) {
    const content = fs.readFileSync(systemSpecPath, "utf8");
    const status = extractStatusFromContent(content);
    console.log(`系統規格書狀態: ${status || "未標示"}`);
  } else {
    console.log("系統規格書狀態: 缺少 project/system-spec.md");
    process.exitCode = 1;
  }

  if (!isExistingFile(indexPath)) {
    console.log("需求索引: 缺少 project/index.md");
    process.exitCode = 1;
    return;
  }

  const rows = parseIndexRows(fs.readFileSync(indexPath, "utf8"));
  console.log(`需求總數: ${rows.length}`);

  const projectDir = path.join(cwd, "project");
  const drafts = isExistingDir(projectDir)
    ? fs
        .readdirSync(projectDir, { withFileTypes: true })
        .filter((e) => e.isDirectory() && isDraftSpecDir(path.join(projectDir, e.name), e.name))
        .map((e) => e.name)
        .sort()
    : [];
  if (drafts.length > 0) {
    console.log(`進行中草稿: ${drafts.length} (${drafts.join(", ")})`);
  }

  const deprecatedDir = path.join(projectDir, DEPRECATED_DIR_NAME);
  const deprecatedIds = isExistingDir(deprecatedDir)
    ? fs
        .readdirSync(deprecatedDir, { withFileTypes: true })
        .filter((e) => e.isDirectory() && isReqDirName(e.name))
        .map((e) => (e.name.match(/^(REQ-\d+)/i) || ["", e.name])[1].toUpperCase())
        .sort()
    : [];
  if (deprecatedIds.length > 0) {
    console.log(`已棄用備份: ${deprecatedIds.length} (${deprecatedIds.join(", ")})`);
  }

  if (rows.length === 0) {
    console.log("目前尚無需求。");
    return;
  }

  for (const row of rows.slice(-5)) {
    console.log(`- ${row.id} ${row.title} [${row.status}]`);
  }
}

function runTemplate(args) {
  const type = args[0];

  if (type === "system-spec") {
    const content = buildSystemSpecMarkdown(detectProjectLanguage(cwd), getPackageVersion());
    outputTemplateContent(content, path.join("project", "system-spec.md"), args.slice(1));
    return;
  }

  if (type === "req") {
    createReqTemplate(args.slice(1), "template req");
    return;
  }

  fail("Usage: sa-spec template <system-spec|req> [options]");
}

function outputTemplateContent(content, defaultOutputName, args) {
  const output = getOption(args, "--output");

  if (args.includes("--stdout") || !output) {
    process.stdout.write(content.endsWith("\n") ? content : `${content}\n`);
    return;
  }

  const targetRel = output || defaultOutputName;
  const targetAbs = path.resolve(cwd, targetRel);
  if (isExistingDir(targetAbs)) {
    fail(`路徑已存在但為目錄而非檔案: ${targetRel}`);
    return;
  }
  if (isExistingFile(targetAbs)) {
    console.log(`SKIPPED ${targetRel}`);
    return;
  }

  writeFileIfMissing(targetAbs, content);
  console.log(`Created ${targetRel}`);
}

function resolveSlugOrFail(name, explicitSlug) {
  if (explicitSlug) {
    const cleaned = slugify(explicitSlug);
    if (!cleaned) {
      fail(`錯誤: --slug "${explicitSlug}" 必須包含英數字（a-z, 0-9）。`);
      return null;
    }
    return cleaned;
  }
  const slug = slugify(name);
  if (!slug) {
    fail(
      `錯誤: 需求名稱 "${name}" 無法轉換為有效的 ASCII 目錄/分支代號。請改用英文名稱（例如 --name shopping-cart），或加上 --slug <ascii-slug>（例如 --name "${name}" --slug shopping-cart）。`
    );
    return null;
  }
  return slug;
}

function writeReqArtifact(langCode, relType, targetRelPath, replacements, options = {}) {
  const localized = buildLocalizedReqFileContent(langCode, relType, replacements, options);
  if (localized !== null) {
    return writeGeneratedFileIfMissing(targetRelPath, localized);
  }
  return ensureFileFromTemplate(path.join("project", "req", relType), targetRelPath, replacements);
}

function resolveReqIdOrFail(rawId) {
  const trimmed = String(rawId || "").trim();
  const match = trimmed.match(/^(?:REQ-)?(\d+)$/i);
  if (!match) {
    fail(`錯誤: 無效的需求編號 "${rawId}"。請使用 REQ-001 格式（例如 --id REQ-001）。`);
    return null;
  }
  const num = parseInt(match[1], 10);
  if (!Number.isFinite(num) || num <= 0) {
    fail(`錯誤: 需求編號 "${rawId}" 必須為大於 0 的數字（例如 --id REQ-001）。`);
    return null;
  }
  const width = Math.max(3, match[1].length);
  return `REQ-${String(num).padStart(width, "0")}`;
}

function createReqTemplate(args, label = "new") {
  if (args.some((a) => a === "--revise" || a.startsWith("--revise="))) {
    reviseReq(args);
    return;
  }

  const rawId = getOption(args, "--id");
  const name = getOption(args, "--name");
  const explicitSlug = getOption(args, "--slug");
  const noUi = args.includes("--no-ui");

  if (rawId && !name && args.includes("--branch")) {
    reviseReq(args);
    return;
  }

  if (!name) {
    fail("Usage: sa-spec new [--id REQ-001] --name login [--slug login] [--branch] [--no-ui]\n       sa-spec revise --id REQ-001 [--no-branch]");
    return;
  }

  const id = rawId ? resolveReqIdOrFail(rawId) : null;
  if (rawId && !id) return;

  const slug = resolveSlugOrFail(name, explicitSlug);
  if (!slug) return;

  const langConfig = detectProjectLanguage(cwd);

  // 草稿模式（Git-Flow 多人協作）：未指定 id 時建立草稿目錄，以 {{REQ_ID}} 佔位
  if (!id) {
    if (isReqDirName(slug) || slug === "req" || slug === DEPRECATED_DIR_NAME) {
      fail(`錯誤: 草稿名稱 "${slug}" 為保留名稱或 REQ-* 格式，請改用一般英文語意短名（例如 --slug user-auth）。`);
      return;
    }
    if (args.includes("--branch") && isGitWorkingTree(cwd)) {
      const targetBranch = `feat/${slug}`;
      if (!hasHeadCommit(cwd)) {
        const initFiles = [
          "AGENTS.md",
          "readme.md",
          "project/index.md",
          "project/system-spec.md",
          "project/refs.md",
          "project/master-schema.md"
        ].filter((f) => isExistingFile(path.join(cwd, f)));
        if (initFiles.length > 0) {
          spawnSync("git", ["add", "-A", "--", ...initFiles], { cwd, encoding: "utf8" });
        }
        const baseCommit = spawnSync(
          "git",
          ["commit", "--allow-empty", "--no-verify", "-m", "chore: initialize sa-spec workspace"],
          { cwd, encoding: "utf8" }
        );
        if (baseCommit.status === 0) {
          console.log(`[Git] 已於主分支建立初始化基準 commit（${getCurrentBranch(cwd) || "main"}）。`);
        }
      }
      const mainBranch = detectMainBranch(cwd);
      const remote = getDefaultRemote(cwd);
      if (remote) {
        fetchRemote(cwd, remote);
      }
      let activeBranch = getCurrentBranch(cwd);

      if (activeBranch === targetBranch) {
        console.log(`已在目標分支: ${targetBranch}`);
      } else {
        const localExists =
          spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${targetBranch}`], {
            cwd,
            encoding: "utf8"
          }).status === 0;
        const remoteExists =
          Boolean(remote) &&
          spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/remotes/${remote}/${targetBranch}`], {
            cwd,
            encoding: "utf8"
          }).status === 0;

        if (localExists) {
          const switchRes = spawnSync("git", ["checkout", targetBranch], { cwd, encoding: "utf8" });
          if (switchRes.status !== 0) {
            fail(
              `切換至既有分支 ${targetBranch} 失敗，已中止以避免將草稿寫入錯誤分支: ${(switchRes.stderr || switchRes.stdout || "").trim()}`
            );
            return;
          }
          console.log(`已切換至既有分支: ${targetBranch}`);
        } else if (remoteExists) {
          const trackRes = spawnSync("git", ["checkout", "-b", targetBranch, "--track", `${remote}/${targetBranch}`], {
            cwd,
            encoding: "utf8"
          });
          if (trackRes.status !== 0) {
            fail(
              `檢出遠端分支 ${remote}/${targetBranch} 失敗，已中止以避免將草稿寫入錯誤分支: ${(trackRes.stderr || trackRes.stdout || "").trim()}`
            );
            return;
          }
          console.log(`已檢出遠端既有分支: ${targetBranch}`);
        } else {
          // Anchor new requirement branch from main/master (or remote/main if ahead) so unrelated feature commits never leak
          let baseRef = mainBranch || null;
          if (mainBranch && remote) {
            const remoteMainRef = `${remote}/${mainBranch}`;
            const hasRemoteMain =
              spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/remotes/${remoteMainRef}`], {
                cwd,
                encoding: "utf8"
              }).status === 0;
            if (hasRemoteMain) {
              const isAncestor =
                spawnSync("git", ["merge-base", "--is-ancestor", mainBranch, remoteMainRef], {
                  cwd,
                  encoding: "utf8"
                }).status === 0;
              if (isAncestor) {
                baseRef = remoteMainRef;
              }
            }
          }
          const checkoutArgs = baseRef ? ["checkout", "-b", targetBranch, "--no-track", baseRef] : ["checkout", "-b", targetBranch];
          const branchRes = spawnSync("git", checkoutArgs, { cwd, encoding: "utf8" });
          if (branchRes.status !== 0) {
            fail(
              `建立分支 ${targetBranch} 失敗，已中止以避免將草稿寫入錯誤分支: ${(branchRes.stderr || branchRes.stdout || "").trim()}`
            );
            return;
          }
          console.log(`已從 ${baseRef || "HEAD"} 建立並切換至分支: ${targetBranch}`);
        }
        activeBranch = getCurrentBranch(cwd);
      }

      if (remote && activeBranch === targetBranch && activeBranch !== mainBranch) {
        pushBranchToRemote(cwd, remote, activeBranch);
      }
    } else if (args.includes("--branch")) {
      console.log("提示: 分支切換略過 (未在 git 目錄)");
    }

    const reqDir = path.join("project", slug);
    const umlDir = path.join(reqDir, "uml");
    const reqDirRes = ensureDir(reqDir);
    if (reqDirRes.action === "warn") return;
    const umlDirRes = ensureDir(umlDir);
    if (umlDirRes.action === "warn") return;
    const replacements = { REQ_ID: "{{REQ_ID}}", REQ_NAME: name };
    const artifactOpts = { noUi };
    const results = [
      reqDirRes,
      umlDirRes,
      writeReqArtifact(langConfig.code, "srs.md", path.join(reqDir, "srs.md"), replacements, artifactOpts),
      writeReqArtifact(langConfig.code, "uml/sequence.puml", path.join(umlDir, "sequence.puml"), replacements, artifactOpts),
      ...(!noUi
        ? [writeReqArtifact(langConfig.code, "uml/wireframe.puml", path.join(umlDir, "wireframe.puml"), replacements, artifactOpts)]
        : []),
      writeReqArtifact(langConfig.code, "openapi.yaml", path.join(reqDir, "openapi.yaml"), replacements, artifactOpts),
      writeReqArtifact(langConfig.code, "db-schema.md", path.join(reqDir, "db-schema.md"), replacements, artifactOpts),
      writeReqArtifact(langConfig.code, "handoff.md", path.join(reqDir, "handoff.md"), replacements, artifactOpts),
      writeReqArtifact(langConfig.code, "history.md", path.join(reqDir, "history.md"), replacements, artifactOpts)
    ];

    printResultList(label, results);
    console.log(`\n已建立草稿需求：${reqDir}（內部使用 {{REQ_ID}} 佔位符${noUi ? "，純後端無 UI 模式" : ""}）`);
    printNewRequirementRiskHint(name, slug);
    console.log(`分析確認後，可使用 sa-spec finalize --name ${slug} 定號歸檔。`);
    return;
  }

  // 傳統模式：指定序號（檢查是否與已棄用永久保留編號衝突）
  const targetNum = parseReqIdNum(id);
  const deprecatedRoot = path.join(cwd, "project", DEPRECATED_DIR_NAME);
  if (targetNum !== null && isExistingDir(deprecatedRoot)) {
    const reservedMatch = fs
      .readdirSync(deprecatedRoot, { withFileTypes: true })
      .find((e) => e.isDirectory() && parseReqIdNum(e.name) === targetNum);
    if (reservedMatch) {
      fail(
        `錯誤: 編號 ${id} 已被棄用需求 (project/${DEPRECATED_DIR_NAME}/${reservedMatch.name}) 永久保留，不可重複使用。`
      );
      return;
    }
  }
  if (args.includes("--branch")) {
    if (isGitWorkingTree(cwd)) {
      const gitInfo = checkoutAnchoredFeatureBranch(`feat/${id}-${slug}`, { pushOnCreate: true });
      if (!gitInfo) return;
    } else {
      console.log("提示: 分支切換略過 (未在 git 目錄)");
    }
  }
  const reqDir = path.join("project", `${id}-${slug}`);
  const umlDir = path.join(reqDir, "uml");
  const reqDirRes = ensureDir(reqDir);
  if (reqDirRes.action === "warn") return;
  const umlDirRes = ensureDir(umlDir);
  if (umlDirRes.action === "warn") return;
  const replacements = { REQ_ID: id, REQ_NAME: name };
  const artifactOpts = { noUi };
  const results = [
    reqDirRes,
    umlDirRes,
    writeReqArtifact(langConfig.code, "srs.md", path.join(reqDir, "srs.md"), replacements, artifactOpts),
    writeReqArtifact(langConfig.code, "uml/sequence.puml", path.join(umlDir, "sequence.puml"), replacements, artifactOpts),
    ...(!noUi
      ? [writeReqArtifact(langConfig.code, "uml/wireframe.puml", path.join(umlDir, "wireframe.puml"), replacements, artifactOpts)]
      : []),
    writeReqArtifact(langConfig.code, "openapi.yaml", path.join(reqDir, "openapi.yaml"), replacements, artifactOpts),
    writeReqArtifact(langConfig.code, "db-schema.md", path.join(reqDir, "db-schema.md"), replacements, artifactOpts),
    writeReqArtifact(langConfig.code, "handoff.md", path.join(reqDir, "handoff.md"), replacements, artifactOpts),
    writeReqArtifact(langConfig.code, "history.md", path.join(reqDir, "history.md"), replacements, artifactOpts),
    ensureIndexRow(id, name, langConfig.code)
  ];

  printResultList(label, results);
  printNewRequirementRiskHint(name, slug);
}

function printNewRequirementRiskHint(name, slug) {
  try {
    const riskMap = buildRiskMap(cwd);
    const existingReqs = riskMap.requirements.filter((r) => r.dir !== slug && !r.dir.endsWith(`-${slug}`));
    if (existingReqs.length === 0) return;

    const terms = Array.from(
      new Set(
        `${name} ${slug}`
          .toLowerCase()
          .split(/[^a-z0-9\u4e00-\u9fff]+/)
          .filter((t) => t.length >= 2)
      )
    );
    const related = existingReqs.filter((r) => {
      const hay = `${r.dir} ${r.title} ${r.apis.join(" ")} ${r.tables.join(" ")}`.toLowerCase();
      return terms.some((t) => hay.includes(t));
    });

    console.log("\n[關聯與風險預檢]");
    if (related.length > 0) {
      console.log(`- 偵測到可能相關的既有需求 (${related.length}): ${related.map((r) => `${r.dir} [${r.riskLevel}]`).join(", ")}`);
    }
    if (riskMap.sharedTables.length > 0 || riskMap.sharedApis.length > 0) {
      const hotTables = riskMap.sharedTables.slice(0, 3).map((t) => `${t.table}(${t.dirs.length})`).join(", ");
      const hotApis = riskMap.sharedApis.slice(0, 3).map((a) => `${a.endpoint}(${a.dirs.length})`).join(", ");
      console.log(`- 專案核心共享熱點: ${[hotTables ? `DB[${hotTables}]` : "", hotApis ? `API[${hotApis}]` : ""].filter(Boolean).join(" | ")}`);
    }
    console.log(`- 起草完 API / DB 後，建議執行 sa-spec map --focus ${slug} 檢視完整爆炸半徑與風險。`);
  } catch (_) {}
}

function parseReqIdNum(name) {
  const match = String(name || "").trim().match(/^REQ-(\d+)(?:-|$)/i);
  return match ? Number(match[1]) : null;
}

function reviseReq(args = []) {
  const hasReviseValue = (() => {
    if (args.some((a) => a.startsWith("--revise="))) return true;
    const idx = args.indexOf("--revise");
    return idx >= 0 && Boolean(args[idx + 1]) && !args[idx + 1].startsWith("-");
  })();
  const rawTarget =
    getOption(args, "--id") ||
    (hasReviseValue ? getOption(args, "--revise") : null) ||
    getOption(args, "--name") ||
    getPositionalArgs(args, ["--id", ...(hasReviseValue ? ["--revise"] : []), "--name", "--slug"])[0];

  if (!rawTarget) {
    fail("Usage: sa-spec revise --id REQ-001 [--no-branch]");
    return;
  }

  const projectDir = path.join(cwd, "project");
  if (!isExistingDir(projectDir)) {
    fail("project/ 目錄不存在。");
    return;
  }

  const useGitBranch = !args.includes("--no-branch") && isGitWorkingTree(cwd);
  let gitMainBranch = null;
  let gitRemote = null;
  let gitAnchorRef = null;
  if (useGitBranch) {
    gitMainBranch = detectMainBranch(cwd);
    gitRemote = getDefaultRemote(cwd);
    if (gitRemote) {
      fetchRemote(cwd, gitRemote);
    }
    gitAnchorRef = gitMainBranch || null;
    if (gitMainBranch && gitRemote) {
      const remoteMainRef = `${gitRemote}/${gitMainBranch}`;
      const hasRemoteMain =
        spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/remotes/${remoteMainRef}`], {
          cwd,
          encoding: "utf8"
        }).status === 0;
      if (hasRemoteMain) {
        const isAncestor =
          spawnSync("git", ["merge-base", "--is-ancestor", gitMainBranch, remoteMainRef], {
            cwd,
            encoding: "utf8"
          }).status === 0;
        if (isAncestor) {
          gitAnchorRef = remoteMainRef;
        }
      }
    }
  }

  const localEntries = fs
    .readdirSync(projectDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && isReqDirName(e.name));
  const entryNamesMap = new Map(localEntries.map((e) => [e.name, { name: e.name }]));
  if (gitAnchorRef) {
    const lsActive = spawnSync("git", ["ls-tree", "-d", "--name-only", gitAnchorRef, "project/"], {
      cwd,
      encoding: "utf8"
    });
    if (lsActive.status === 0 && lsActive.stdout) {
      for (const line of lsActive.stdout.split("\n")) {
        const base = path.basename(line.trim());
        if (base && isReqDirName(base) && !entryNamesMap.has(base)) {
          entryNamesMap.set(base, { name: base });
        }
      }
    }
  }
  const entries = Array.from(entryNamesMap.values());
  const trimmed = String(rawTarget).trim();
  const idMatch = trimmed.match(/^(?:REQ-(\d+)(?:-|$)|(\d+)$)/i);
  const targetNum = idMatch ? parseInt(idMatch[1] || idMatch[2], 10) : null;
  const targetSlug = slugify(trimmed);

  let matched = entries.find((e) => e.name.toUpperCase() === trimmed.toUpperCase());
  if (!matched && targetNum !== null) {
    const numMatches = entries.filter((e) => parseReqIdNum(e.name) === targetNum);
    if (numMatches.length > 1) {
      fail(`找到多個相同編號的需求目錄，請指定完整目錄名稱: ${numMatches.map((e) => e.name).join(", ")}`);
      return;
    }
    matched = numMatches[0] || null;
  }
  if (!matched && targetSlug) {
    const slugMatches = entries
      .filter((e) => e.name.replace(/^REQ-\d+-?/i, "").toLowerCase() === targetSlug)
      .sort((a, b) => (parseReqIdNum(b.name) || 0) - (parseReqIdNum(a.name) || 0));
    matched = slugMatches[0] || null;
  }

  if (!matched) {
    const depRoot = path.join(projectDir, DEPRECATED_DIR_NAME);
    if (isExistingDir(depRoot)) {
      const { matched: depMatched } = findReqDirInParent(depRoot, rawTarget);
      if (depMatched) {
        const depId = (depMatched.name.match(/^(REQ-\d+)/i) || ["", rawTarget])[1].toUpperCase();
        fail(
          `錯誤: 需求 "${rawTarget}" 目前位於已棄用備份區 (project/${DEPRECATED_DIR_NAME}/${depMatched.name})，不可直接修訂；若需重新啟用，請先執行 sa-spec restore --id ${depId}（或於 AI Chat 輸入 scr ${depId}）。`
        );
        return;
      }
    }
    if (gitAnchorRef) {
      const lsDep = spawnSync(
        "git",
        ["ls-tree", "-d", "--name-only", gitAnchorRef, `project/${DEPRECATED_DIR_NAME}/`],
        { cwd, encoding: "utf8" }
      );
      if (lsDep.status === 0 && lsDep.stdout) {
        const depBase = lsDep.stdout
          .split("\n")
          .map((l) => path.basename(l.trim()))
          .find(
            (name) =>
              name &&
              isReqDirName(name) &&
              (name.toUpperCase() === trimmed.toUpperCase() ||
                (targetNum !== null && parseReqIdNum(name) === targetNum))
          );
        if (depBase) {
          const depId = (depBase.match(/^(REQ-\d+)/i) || ["", rawTarget])[1].toUpperCase();
          fail(
            `錯誤: 需求 "${rawTarget}" 目前位於已棄用備份區 (project/${DEPRECATED_DIR_NAME}/${depBase})，不可直接修訂；若需重新啟用，請先執行 sa-spec restore --id ${depId}（或於 AI Chat 輸入 scr ${depId}）。`
          );
          return;
        }
      }
    }
    fail(`找不到可修訂的已歸檔需求目錄: "${rawTarget}"（請確認 project/REQ-* 是否存在）。`);
    return;
  }

  const reqDirName = matched.name;
  const reqId = (reqDirName.match(/^(REQ-\d+)/i) || ["", reqDirName])[1].toUpperCase();
  const slugPart = reqDirName.replace(/^REQ-\d+-?/i, "");
  const targetBranch = slugPart ? `feat/${reqId}-${slugPart}` : `feat/${reqId}`;

  if (useGitBranch) {
    const mainBranch = gitMainBranch;
    const remote = gitRemote;
    const prevBranch = getCurrentBranch(cwd);
    const prevShaRes = spawnSync("git", ["rev-parse", "--verify", "HEAD"], { cwd, encoding: "utf8" });
    const prevRef = prevBranch || (prevShaRes.status === 0 ? prevShaRes.stdout.trim() : null);
    let activeBranch = prevBranch;
    let createdLocal = false;

    if (activeBranch === targetBranch) {
      console.log(`已在修訂分支: ${targetBranch}`);
    } else {
      const localExists =
        spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${targetBranch}`], {
          cwd,
          encoding: "utf8"
        }).status === 0;
      const remoteExists =
        Boolean(remote) &&
        spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/remotes/${remote}/${targetBranch}`], {
          cwd,
          encoding: "utf8"
        }).status === 0;

      if (localExists) {
        const switchRes = spawnSync("git", ["checkout", targetBranch], { cwd, encoding: "utf8" });
        if (switchRes.status !== 0) {
          fail(`切換至既有修訂分支 ${targetBranch} 失敗，已中止以避免修改錯誤分支: ${(switchRes.stderr || switchRes.stdout || "").trim()}`);
          return;
        }
        console.log(`已切換至既有修訂分支: ${targetBranch}`);
      } else if (remoteExists) {
        const trackRes = spawnSync("git", ["checkout", "-b", targetBranch, "--track", `${remote}/${targetBranch}`], {
          cwd,
          encoding: "utf8"
        });
        if (trackRes.status !== 0) {
          fail(`檢出遠端既有修訂分支 ${remote}/${targetBranch} 失敗，已中止: ${(trackRes.stderr || trackRes.stdout || "").trim()}`);
          return;
        }
        createdLocal = true;
        console.log(`已檢出遠端既有修訂分支: ${targetBranch}`);
      } else {
        const baseRef = gitAnchorRef;
        const checkoutArgs = baseRef ? ["checkout", "-b", targetBranch, "--no-track", baseRef] : ["checkout", "-b", targetBranch];
        const branchRes = spawnSync("git", checkoutArgs, { cwd, encoding: "utf8" });
        if (branchRes.status !== 0) {
          fail(`建立修訂分支 ${targetBranch} 失敗，已中止以避免修改錯誤分支: ${(branchRes.stderr || branchRes.stdout || "").trim()}`);
          return;
        }
        createdLocal = true;
        console.log(`已從 ${baseRef || "HEAD"} 建立並切換至修訂分支: ${targetBranch}`);
      }
      activeBranch = getCurrentBranch(cwd);
    }

    if (!isExistingDir(path.join(projectDir, reqDirName))) {
      rollbackEmptyLifecycleBranch({ prevBranch, prevRef, activeBranch, createdLocal });
      fail(`找不到可修訂的已歸檔需求目錄: project/${reqDirName}（可能僅存在於未合併分支）`);
      return;
    }

    if (remote && activeBranch === targetBranch && activeBranch !== mainBranch) {
      pushBranchToRemote(cwd, remote, activeBranch);
    }
  }

  const langConfig = detectProjectLanguage(cwd);
  const t = getLangStrings(langConfig.code);
  const reqAbsDir = path.join(projectDir, reqDirName);
  const results = [];
  const approvedStatusRe =
    /^([-*]\s*\*{0,2}(?:狀態|状态|ステータス|상태|Status)\*{0,2}[：:]\*{0,2}\s*`?)(?:已審核|已核准|已確認|Approved|Confirmed|已审核|已确认|承認済み|승인됨)(`?\*{0,2})\s*$/im;

  for (const fileName of ["srs.md", "handoff.md", "db-schema.md"]) {
    const fileAbs = path.join(reqAbsDir, fileName);
    const fileRel = path.join("project", reqDirName, fileName);
    if (!isExistingFile(fileAbs)) continue;
    const raw = fs.readFileSync(fileAbs, "utf8");
    const next = raw.replace(approvedStatusRe, (_, prefix, suffix) => `${prefix}${t.pending}${suffix}`);
    if (next !== raw) {
      fs.writeFileSync(fileAbs, next, "utf8");
      results.push({ action: "update", target: fileRel, message: `狀態重設為「${t.pending}」供修訂審核` });
    } else {
      results.push({ action: "skip", target: fileRel });
    }
  }
  if (results.some((r) => r.action === "update")) {
    const reviseVersion = appendLifecycleHistoryRow(path.join(reqAbsDir, "history.md"), {
      changeType: "Revise",
      summary: `Reopen ${reqId} for revision`,
      status: t.pending
    });
    if (reviseVersion) {
      syncSrsHeaderVersion(path.join(reqAbsDir, "srs.md"), reviseVersion);
    }
  }

  printResultList("revise", results);
  console.log(`\n已開啟既有需求修訂：project/${reqDirName}（保留編號 ${reqId}，分支 ${targetBranch}）`);
  try {
    const riskMap = buildRiskMap(cwd);
    const blast = queryFocusBlastRadius(riskMap, reqDirName);
    if (blast) {
      console.log("\n[修訂關聯與風險檢查]");
      console.log(formatTerminalMap(riskMap, blast));
    }
  } catch (_) {}
  console.log(`\n修訂確認後，請執行 sa-spec finalize --name ${reqId} 合併回主分支並自動清理分支。`);
}

function finalizeReq(args) {
  const rawName = getOption(args, "--name");
  const explicitSlug = getOption(args, "--slug");
  if (!rawName) {
    fail("Usage: sa-spec finalize --name <name-or-REQ-xxx> [--slug <ascii-slug>] [--auto-merge | --pr | --no-merge] [--keep-branch]");
    return;
  }

  const slug = resolveSlugOrFail(rawName, explicitSlug);
  if (!slug) return;

  const rawPagesArg = getOption(args, "--pages");
  const normalizedPagesProvider = rawPagesArg !== null ? String(rawPagesArg).trim().toLowerCase() : null;
  if (normalizedPagesProvider !== null && !["github", "gitlab", "bitbucket", "none"].includes(normalizedPagesProvider)) {
    fail(`不支援的 --pages 值: "${rawPagesArg}"（僅支援 github、gitlab、bitbucket、none）`);
    return;
  }

  const projectDir = path.join(cwd, "project");
  if (!isExistingDir(projectDir)) {
    fail("project/ 目錄不存在。");
    return;
  }

  let sourceDir = null;
  let cleanSlug = slug;

  const entries = fs.readdirSync(projectDir, { withFileTypes: true });
  const isReqNameQuery = parseReqIdNum(rawName) !== null;
  const isReservedProjDir = (name) => {
    const lower = String(name || "").toLowerCase();
    return lower === DEPRECATED_DIR_NAME || lower === "req";
  };
  const findDraftEntry = (draftName) =>
    entries.find(
      (e) =>
        e.isDirectory() &&
        !isReservedProjDir(e.name) &&
        parseReqIdNum(e.name) === null &&
        e.name.toLowerCase() === draftName
    );

  // 1. 優先尋找草稿目錄 (project/<slug> 或 project/draft-<slug>)，避免大小寫不敏感檔案系統誤判 REQ-xxx
  const draftMatch = !isReqNameQuery ? findDraftEntry(slug) || findDraftEntry(`draft-${slug}`) : null;
  if (draftMatch) {
    sourceDir = path.join(projectDir, draftMatch.name);
  } else {
    // 2. 支援對既有 REQ-xxx-<slug> 或 REQ-xxx 重新定號（若有多筆取最新編號）
    const reqNumQuery = rawName.trim().match(/^REQ-(\d+)$/i);
    const targetReqNum = reqNumQuery ? Number(reqNumQuery[1]) : null;
    const exactReqDir = entries.find(
      (e) =>
        e.isDirectory() &&
        !isReservedProjDir(e.name) &&
        parseReqIdNum(e.name) !== null &&
        e.name.toUpperCase() === rawName.trim().toUpperCase()
    );
    const reqMatches = exactReqDir
      ? [exactReqDir]
      : entries
          .filter(
            (e) =>
              e.isDirectory() &&
              !isReservedProjDir(e.name) &&
              (e.name.toUpperCase() === rawName.trim().toUpperCase() ||
                (targetReqNum !== null && parseReqIdNum(e.name) === targetReqNum) ||
                (/^REQ-\d+/i.test(e.name) &&
                  Boolean(slug) &&
                  e.name.replace(/^REQ-\d+-?/i, "").toLowerCase() === slug))
          )
          .sort((a, b) => {
            const na = parseInt((a.name.match(/^REQ-(\d+)/i) || [])[1] || "0", 10);
            const nb = parseInt((b.name.match(/^REQ-(\d+)/i) || [])[1] || "0", 10);
            return nb - na;
          });
    if (reqMatches.length > 1) {
      const topNum = parseInt((reqMatches[0].name.match(/^REQ-(\d+)/i) || [])[1] || "0", 10);
      const tiedMatches = reqMatches.filter(
        (e) => parseInt((e.name.match(/^REQ-(\d+)/i) || [])[1] || "0", 10) === topNum
      );
      if (tiedMatches.length > 1) {
        fail(
          `找到多個相同優先序號的需求目錄，請改用完整目錄名稱或 --slug 指定: ${tiedMatches.map((e) => e.name).join(", ")}`
        );
        return;
      }
    }
    const reqMatch = reqMatches[0];
    if (reqMatch) {
      sourceDir = path.join(projectDir, reqMatch.name);
      const stripped = reqMatch.name.replace(/^REQ-\d+-?/i, "");
      if (stripped) {
        cleanSlug = explicitSlug ? slug : stripped;
      } else if (!explicitSlug && /^REQ-\d+$/i.test(reqMatch.name)) {
        cleanSlug = "";
      }
    }
  }

  if (!sourceDir) {
    const depRoot = path.join(projectDir, DEPRECATED_DIR_NAME);
    if (isExistingDir(depRoot)) {
      const { matched: depMatched } = findReqDirInParent(depRoot, rawName);
      if (depMatched) {
        const depId = (depMatched.name.match(/^(REQ-\d+)/i) || ["", rawName])[1].toUpperCase();
        fail(
          `錯誤: 需求 "${rawName}" 目前位於已棄用備份區 (project/${DEPRECATED_DIR_NAME}/${depMatched.name})，不可直接歸檔；若需重新啟用，請先執行 sa-spec restore --id ${depId}。`
        );
        return;
      }
    }
    fail(`找不到草稿或需求目錄: project/${slug} 或 project/REQ-*-${slug}`);
    return;
  }

  if (!args.includes("--skip-check")) {
    const preIssues = validateSingleRequirementDir(sourceDir, path.basename(sourceDir), { isDraft: true });
    if (preIssues.length > 0) {
      fail(
        `歸檔前規格檢查未通過（共 ${preIssues.length} 項），已中止定號與合併（請修正後重試，或加上 --skip-check 強制略過）：\n${preIssues
          .map((it) => `  - ${it.msg}`)
          .join("\n")}`
      );
      return;
    }
  }

  // 先判斷合併策略；若有遠端，僅對 feature 分支預先推送，主分支只 fetch 不主動推
  const mainBranch = detectMainBranch(cwd);
  const currentBranch = getCurrentBranch(cwd);
  const remote = getDefaultRemote(cwd);
  const systemSpecPath = path.join(cwd, "project", "system-spec.md");
  const configMergeStrategy = isExistingFile(systemSpecPath)
    ? extractMergeStrategy(fs.readFileSync(systemSpecPath, "utf8"))
    : "auto-merge";
  const shouldAutoMerge =
    !args.includes("--no-merge") &&
    !args.includes("--pr") &&
    (args.includes("--auto-merge") || configMergeStrategy === "auto-merge");
  const keepBranch = args.includes("--keep-branch");

  if (remote) {
    if (currentBranch && currentBranch !== mainBranch) {
      pushBranchToRemote(cwd, remote, currentBranch);
    }
    const fetchOk = fetchRemote(cwd, remote);
    if (fetchOk && currentBranch === mainBranch && shouldAutoMerge && hasHeadCommit(cwd)) {
      const pullRes = spawnSync("git", ["pull", "--ff-only", remote, mainBranch], { cwd, encoding: "utf8" });
      if (pullRes.status !== 0) {
        fail(
          `[Git 同步中止] 無法快轉同步 ${remote}/${mainBranch}（可能本機與遠端分歧或有未提交變更衝突），已中止歸檔以避免覆蓋索引：${(pullRes.stderr || pullRes.stdout || "").trim()}`
        );
        return;
      }
    }
  }

  const oldDirName = path.basename(sourceDir);
  const oldIdMatch = oldDirName.match(/^(REQ-\d+)/i);
  const oldReqId = oldIdMatch ? oldIdMatch[1].toUpperCase() : null;
  const isExistingOnMain = Boolean(
    oldReqId && mainBranch && mainBranchHasSameReqDir(cwd, mainBranch, remote, oldDirName)
  );

  const maxId = getLatestMaxReqId(cwd, projectDir, mainBranch, remote, oldReqId ? oldDirName : null);
  const nextNum = maxId + 1;
  const nextId = isExistingOnMain ? oldReqId : `REQ-${String(nextNum).padStart(3, "0")}`;

  if (oldReqId) {
    if (isExistingOnMain) {
      console.log(`偵測到主分支既有需求修訂，保留原編號 ${oldReqId} (${oldDirName})`);
    } else if (nextId === oldReqId) {
      console.log(`序號無衝突，沿用既有編號 ${oldReqId}`);
    } else {
      console.log(`偵測到既有目錄 ${oldDirName}，重新定號 (Re-number): ${oldReqId} -> ${nextId}`);
    }
  }

  const finalDirName =
    oldReqId && nextId === oldReqId
      ? oldDirName
      : cleanSlug
        ? `${nextId}-${cleanSlug}`
        : nextId;
  const finalDir = path.join(projectDir, finalDirName);

  if (fs.existsSync(finalDir) && sourceDir !== finalDir) {
    fail(`目標目錄已存在，無法重命名: project/${finalDirName}`);
    return;
  }

  if (sourceDir !== finalDir) {
    fs.renameSync(sourceDir, finalDir);
  }

  const TEXT_REPLACE_EXTS = /\.(?:md|markdown|yaml|yml|puml|plantuml|txt|json|csv|sql)$/i;
  for (const filePath of listFilesRecursive(finalDir)) {
    if (!TEXT_REPLACE_EXTS.test(filePath)) continue;
    try {
      const content = fs.readFileSync(filePath, "utf8");
      let updated = content.split("{{REQ_ID}}").join(nextId);
      if (oldReqId && oldReqId !== nextId) {
        const oldIdRegex = new RegExp(`\\b${oldReqId}(?!\\d)`, "gi");
        updated = updated.replace(oldIdRegex, nextId);
      }
      if (updated !== content) {
        fs.writeFileSync(filePath, updated, "utf8");
      }
    } catch (_) {}
  }

  reindexProject();
  const mindmapPumlAbs = path.join(cwd, "project", "mindmap.puml");
  if (isExistingFile(mindmapPumlAbs)) {
    fs.writeFileSync(mindmapPumlAbs, buildMindmapPlantUml(buildRiskMap(cwd)), "utf8");
    console.log("已同步更新關聯與風險心智圖: project/mindmap.puml");
  }
  console.log(`\n 需求已成功定號歸檔為: ${nextId} (${finalDirName})`);

  const finalRel = path.posix.join("project", finalDirName);
  const oldRel = sourceDir !== finalDir ? path.posix.join("project", oldDirName) : null;
  const extraFinalizePaths = normalizedPagesProvider !== null
    ? applyPagesDeployConfig(normalizedPagesProvider, mainBranch || "main")
    : [];
  const stageFinalizePaths = () => {
    const pathsToAdd = [finalRel, "project/index.md", ...extraFinalizePaths];
    if (isExistingFile(path.join(cwd, "project", "refs.md"))) {
      pathsToAdd.push("project/refs.md");
    }
    if (isExistingFile(path.join(cwd, "project", "master-schema.md"))) {
      pathsToAdd.push("project/master-schema.md");
    }
    if (isExistingFile(path.join(cwd, "project", DEPRECATED_DIR_NAME, "index.md"))) {
      pathsToAdd.push(`project/${DEPRECATED_DIR_NAME}/index.md`);
    }
    if (isExistingFile(path.join(cwd, "project", DEPRECATED_DIR_NAME, "refs.md"))) {
      pathsToAdd.push(`project/${DEPRECATED_DIR_NAME}/refs.md`);
    }
    if (isExistingFile(path.join(cwd, "project", "system-spec.md"))) {
      pathsToAdd.push("project/system-spec.md");
    }
    if (isExistingFile(mindmapPumlAbs)) {
      pathsToAdd.push("project/mindmap.puml");
    }
    const sysSpecForPages = path.join(cwd, "project", "system-spec.md");
    const activePagesProvider = isExistingFile(sysSpecForPages)
      ? extractPagesDeploy(fs.readFileSync(sysSpecForPages, "utf8"))
      : "unset";
    if (activePagesProvider === "github" && isExistingFile(path.join(cwd, ".github", "workflows", "sa-spec-pages.yml"))) {
      pathsToAdd.push(".github/workflows/sa-spec-pages.yml");
    } else if (activePagesProvider === "gitlab" && isExistingFile(path.join(cwd, ".gitlab-ci.yml"))) {
      pathsToAdd.push(".gitlab-ci.yml");
    } else if (activePagesProvider === "bitbucket" && isExistingFile(path.join(cwd, "bitbucket-pipelines.yml"))) {
      pathsToAdd.push("bitbucket-pipelines.yml");
    }
    spawnSync("git", ["add", "-A", "--", ...pathsToAdd], { cwd, encoding: "utf8" });
    if (oldRel) {
      const trackedOld = spawnSync("git", ["ls-files", "--", oldRel], { cwd, encoding: "utf8" });
      if (trackedOld.status === 0 && (trackedOld.stdout || "").trim()) {
        spawnSync("git", ["add", "-u", "--", oldRel], { cwd, encoding: "utf8" });
      }
    }
  };

  const commitSubjectName = /^REQ-\d+$/i.test(rawName.trim()) ? cleanSlug || nextId : rawName;
  if (currentBranch && mainBranch && currentBranch !== mainBranch) {
    console.log(`[Git] 正在為分支 ${currentBranch} 建立歸檔 commit...`);
    stageFinalizePaths();
    const featCommitArgs = ["commit", ...(args.includes("--skip-check") ? ["--no-verify"] : []), "-m", `docs(${nextId}): ${commitSubjectName} - 規格確認歸檔`];
    const commitRes = spawnSync("git", featCommitArgs, {
      cwd,
      encoding: "utf8"
    });
    if (commitRes.status === 0) {
      console.log(`[Git] 分支 ${currentBranch} 提交完成: docs(${nextId}): ${commitSubjectName} - 規格確認歸檔`);
    } else {
      const stagedCheck = spawnSync("git", ["diff", "--cached", "--name-only"], { cwd, encoding: "utf8" });
      if ((stagedCheck.stdout || "").trim()) {
        const errMsg = (commitRes.stderr || commitRes.stdout || "").trim();
        console.warn(
          `[Git 警告] 分支 ${currentBranch} 提交未建立（可能尚未設定 Git user.name / user.email 或被 hook 阻擋）${errMsg ? `: ${errMsg}` : "。"}`
        );
        process.exitCode = 1;
        return;
      }
      console.log(`[Git] 分支 ${currentBranch} 無新變更需要提交，繼續後續流程。`);
    }
    let featPushOk = true;
    if (remote) {
      featPushOk = pushBranchToRemote(cwd, remote, currentBranch);
    }

    if (shouldAutoMerge) {
      // Pre-merge collision guard against remote main branch (skip for revisions of an already-archived REQ on main)
      if (!isExistingOnMain && remote && remoteBranchHasReqId(cwd, remote, mainBranch, nextId)) {
        console.error(
          `[Git 衝突防護] 遠端 ${remote}/${mainBranch} 在定號期間已新增 ${nextId}！已停止自動合併，請先更新主分支後重新執行 sa-spec finalize --name ${cleanSlug || nextId} 重新領號。`
        );
        process.exitCode = 1;
        return;
      }

      const dirtyStatus = spawnSync("git", ["status", "--porcelain"], { cwd, encoding: "utf8" });
      const dirtyOutput = dirtyStatus.status === 0 ? (dirtyStatus.stdout || "").trim() : "";
      if (dirtyOutput) {
        console.warn(
          `[Git 警告] 工作區仍有未提交的變更，為避免污染或切換失敗，已略過自動合併至 ${mainBranch}：\n${dirtyOutput}\n請處理剩餘變更後手動執行：git checkout ${mainBranch} && git merge ${currentBranch}`
        );
      } else {
        console.log(`[Git] 自動切換至主分支 ${mainBranch} 並合併 ${currentBranch}...`);
        const checkoutRes = spawnSync("git", ["checkout", mainBranch], { cwd, encoding: "utf8" });
        if (checkoutRes.status !== 0) {
          console.error(`[Git 警告] 切換至主分支 ${mainBranch} 失敗: ${(checkoutRes.stderr || "").trim()}`);
          process.exitCode = 1;
          return;
        }

        if (remote) {
          const pullRes = spawnSync("git", ["pull", "--ff-only", remote, mainBranch], { cwd, encoding: "utf8" });
          if (pullRes.status !== 0) {
            console.warn(`[Git 警告] 同步 ${remote}/${mainBranch} 略過: ${(pullRes.stderr || "").trim()}`);
          }
        }

        const preMergeShaRes = spawnSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" });
        const preMergeMainSha = preMergeShaRes.status === 0 ? (preMergeShaRes.stdout || "").trim() : null;

        const mergeRes = spawnSync("git", ["merge", currentBranch, "--no-edit"], { cwd, encoding: "utf8" });
        let mergedCleanly = mergeRes.status === 0;
        let autoResolvedIndex = false;
        if (!mergedCleanly) {
          const conflictedRes = spawnSync("git", ["diff", "--name-only", "--diff-filter=U"], {
            cwd,
            encoding: "utf8"
          });
          const conflictedFiles =
            conflictedRes.status === 0
              ? (conflictedRes.stdout || "")
                  .split(/\r?\n/)
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [];
          const derivedFiles = new Set([
            "project/index.md",
            "project/refs.md",
            "project/master-schema.md",
            "project/_deprecated/index.md",
            "project/_deprecated/refs.md",
            "project/mindmap.puml"
          ]);
          if (conflictedFiles.length > 0 && conflictedFiles.every((f) => derivedFiles.has(f))) {
            reindexProject();
            spawnSync("git", ["add", "project/index.md"], { cwd, encoding: "utf8" });
            if (isExistingFile(path.join(cwd, "project", "refs.md"))) {
              spawnSync("git", ["add", "project/refs.md"], { cwd, encoding: "utf8" });
            }
            if (isExistingFile(path.join(cwd, "project", "master-schema.md"))) {
              spawnSync("git", ["add", "project/master-schema.md"], { cwd, encoding: "utf8" });
            }
            const depIdxRel = `project/${DEPRECATED_DIR_NAME}/index.md`;
            if (conflictedFiles.includes(depIdxRel) || isExistingFile(path.join(cwd, depIdxRel))) {
              spawnSync("git", ["add", depIdxRel], { cwd, encoding: "utf8" });
            }
            const depRefsRel = `project/${DEPRECATED_DIR_NAME}/refs.md`;
            if (conflictedFiles.includes(depRefsRel) || isExistingFile(path.join(cwd, depRefsRel))) {
              spawnSync("git", ["add", depRefsRel], { cwd, encoding: "utf8" });
            }
            if (conflictedFiles.includes("project/mindmap.puml") || isExistingFile(mindmapPumlAbs)) {
              fs.writeFileSync(mindmapPumlAbs, buildMindmapPlantUml(buildRiskMap(cwd)), "utf8");
              spawnSync("git", ["add", "project/mindmap.puml"], { cwd, encoding: "utf8" });
            }
            const resolvedCommit = spawnSync("git", ["commit", "--no-edit"], { cwd, encoding: "utf8" });
            if (resolvedCommit.status === 0) {
              mergedCleanly = true;
              autoResolvedIndex = true;
            }
          }
        }

        if (mergedCleanly) {
          console.log(
            autoResolvedIndex
              ? `[Git] 已成功將 ${currentBranch} 合併至 ${mainBranch}（並自動重建索引／心智圖）！`
              : `[Git] 已成功將 ${currentBranch} 合併至 ${mainBranch}！`
          );
          if (!autoResolvedIndex) {
            reindexProject();
            const derivedToCheck = ["project/index.md"];
            if (isExistingFile(path.join(cwd, "project", "refs.md"))) {
              derivedToCheck.push("project/refs.md");
            }
            if (isExistingFile(path.join(cwd, "project", "master-schema.md"))) {
              derivedToCheck.push("project/master-schema.md");
            }
            const depIdxRel = `project/${DEPRECATED_DIR_NAME}/index.md`;
            if (isExistingFile(path.join(cwd, depIdxRel))) {
              derivedToCheck.push(depIdxRel);
            }
            const depRefsRel = `project/${DEPRECATED_DIR_NAME}/refs.md`;
            if (isExistingFile(path.join(cwd, depRefsRel))) {
              derivedToCheck.push(depRefsRel);
            }
            if (isExistingFile(mindmapPumlAbs)) {
              fs.writeFileSync(mindmapPumlAbs, buildMindmapPlantUml(buildRiskMap(cwd)), "utf8");
              derivedToCheck.push("project/mindmap.puml");
            }
            const statusRes = spawnSync("git", ["status", "--porcelain", ...derivedToCheck], {
              cwd,
              encoding: "utf8"
            });
            if (statusRes.stdout && statusRes.stdout.trim()) {
              spawnSync("git", ["add", ...derivedToCheck], { cwd, encoding: "utf8" });
              const indexCommitRes = spawnSync("git", ["commit", "-m", `chore: update project/index.md for ${nextId}`], {
                cwd,
                encoding: "utf8"
              });
              if (indexCommitRes.status !== 0) {
                const errMsg = (indexCommitRes.stderr || indexCommitRes.stdout || "").trim();
                console.error(
                  `[Git 錯誤] 主分支 ${mainBranch} 更新 project/index.md 提交失敗（可能被 pre-commit hook 阻擋或尚未設定 Git user）${errMsg ? `: ${errMsg}` : "。"}已自動退回本機 ${mainBranch} 並保留分支 ${currentBranch}。`
                );
                if (preMergeMainSha) {
                  spawnSync("git", ["reset", "--hard", preMergeMainSha], { cwd, encoding: "utf8" });
                }
                spawnSync("git", ["checkout", currentBranch], { cwd, encoding: "utf8" });
                process.exitCode = 1;
                return;
              }
            }
          }
          let mainPushOk = true;
          if (remote) {
            mainPushOk = pushBranchToRemote(cwd, remote, mainBranch);
          }
          if (remote && !mainPushOk) {
            if (preMergeMainSha) {
              spawnSync("git", ["reset", "--hard", preMergeMainSha], { cwd, encoding: "utf8" });
            }
            spawnSync("git", ["checkout", currentBranch], { cwd, encoding: "utf8" });
            if (featPushOk) {
              console.warn(
                `[Git 保護退回] 推送主分支 ${mainBranch} 至 ${remote} 失敗（遠端主分支可能受保護或無權限）。已自動退回本機 ${mainBranch} 並保留分支 ${currentBranch}（已推送至 ${remote}/${currentBranch}），請改以 PR 方式合併！`
              );
            } else {
              console.warn(
                `[Git 網路/權限退回] 推送分支 ${currentBranch} 與主分支 ${mainBranch} 至 ${remote} 皆失敗（可能離線或 Git 認證失效）。已退回本機 ${mainBranch} 並保留已歸檔的本機分支 ${currentBranch}，請待連線恢復後再執行 sa-spec finalize 或手動推送。`
              );
            }
          } else {
            if (!keepBranch) {
              deleteFeatureBranch(cwd, currentBranch, remote);
            }
            console.log(
              ` 全部歸檔流程完成！已領取/歸檔 ${nextId} 並自動合併回主分支 ${mainBranch}${remote ? ` 且推送至 ${remote}` : ""}${!keepBranch ? `（已清理分支 ${currentBranch}）` : ""}。`
            );
          }
        } else {
          spawnSync("git", ["merge", "--abort"], { cwd, encoding: "utf8" });
          spawnSync("git", ["checkout", currentBranch], { cwd, encoding: "utf8" });
          console.error(
            `[Git 警告] 合併至 ${mainBranch} 發生衝突，已中止合併並切回 ${currentBranch}，請手動確認衝突狀況：\n${(mergeRes.stderr || mergeRes.stdout || "").trim()}`
          );
          process.exitCode = 1;
        }
      }
    } else {
      console.log(
        `提示：已略過自動合併（${args.includes("--no-merge") || args.includes("--pr") ? "指定 --no-merge / --pr" : "預設/設定合併策略為 pr；若需自動合併請加 --auto-merge"}）。請透過 PR 審核合併，或手動執行：`
      );
      console.log(`  git checkout ${mainBranch} && git merge ${currentBranch}`);
    }
  } else if (currentBranch && (currentBranch === mainBranch || (!mainBranch && !hasHeadCommit(cwd)))) {
    const effectiveMainBranch = mainBranch || currentBranch;
    if (!shouldAutoMerge) {
      console.log(
        `[Git 保護] 目前位於主分支 ${effectiveMainBranch}，因合併策略為 pr（或指定 --pr / --no-merge），已略過直接提交與推送至 ${effectiveMainBranch}。`
      );
      console.log("建議切換至 feature 分支後再提交（或加上 --auto-merge 明確允許直接提交主分支）：");
      console.log(`  git checkout -b feat/${cleanSlug || nextId.toLowerCase()}`);
      console.log(`  git add -A -- ${finalRel} project/index.md project/system-spec.md project/refs.md project/master-schema.md`);
      console.log(`  git commit -m "docs(${nextId}): ${commitSubjectName} - 規格確認歸檔"`);
    } else {
      if (!isExistingOnMain && remote && remoteBranchHasReqId(cwd, remote, effectiveMainBranch, nextId)) {
        console.error(
          `[Git 衝突防護] 遠端 ${remote}/${effectiveMainBranch} 在定號期間已新增 ${nextId}！已停止提交主分支，請先同步遠端後重新執行 sa-spec finalize --name ${cleanSlug || nextId} 重新領號。`
        );
        process.exitCode = 1;
        return;
      }
      stageFinalizePaths();
      if (!hasHeadCommit(cwd)) {
        for (const extraInit of ["AGENTS.md", "readme.md"]) {
          if (isExistingFile(path.join(cwd, extraInit))) {
            spawnSync("git", ["add", "-A", "--", extraInit], { cwd, encoding: "utf8" });
          }
        }
      }
      const commitArgs = ["commit", ...(args.includes("--skip-check") ? ["--no-verify"] : []), "-m", `docs(${nextId}): ${commitSubjectName} - 規格確認歸檔`];
      const commitRes = spawnSync("git", commitArgs, {
        cwd,
        encoding: "utf8"
      });
      if (commitRes.status === 0) {
        console.log(`[Git] 已直接於主分支 ${effectiveMainBranch} 建立提交完成。`);
        if (remote) {
          const mainPushOk = pushBranchToRemote(cwd, remote, effectiveMainBranch);
          if (!mainPushOk) {
            process.exitCode = 1;
          }
        }
      } else {
        const errMsg = (commitRes.stderr || commitRes.stdout || "").trim();
        const isUnbornMissingIdentity =
          !mainBranch &&
          !hasHeadCommit(cwd) &&
          /Author identity unknown|Please tell me who you are|unable to auto-detect email/i.test(errMsg);
        console.warn(
          `[Git 警告] 主分支 ${effectiveMainBranch} 提交未建立（可能無變更或尚未設定 Git user.name / user.email）${errMsg ? `: ${errMsg}` : "。"}`
        );
        if (!isUnbornMissingIdentity) {
          process.exitCode = 1;
        }
      }
    }
  } else {
    const manualPaths = [finalRel, "project/index.md", "project/system-spec.md", "project/refs.md", "project/master-schema.md", ...extraFinalizePaths];
    console.log("建議接下來執行：");
    console.log(`  git add -A -- ${Array.from(new Set(manualPaths)).join(" ")}`);
    console.log(`  git commit -m "docs(${nextId}): ${commitSubjectName} - 規格確認歸檔"`);
  }
}

function buildIndexRowsForDir(parentDir, existingMap, t) {
  const entries = fs.readdirSync(parentDir, { withFileTypes: true });
  const reqDirs = entries.filter((e) => e.isDirectory() && isReqDirName(e.name));
  const rows = [];

  for (const entry of reqDirs) {
    const dirName = entry.name;
    const match = dirName.match(/^(REQ-\d+)(?:-(.*))?$/i);
    if (!match) continue;
    const id = match[1].toUpperCase();
    const fallbackTitle = match[2] || dirName;

    const reqDirPath = path.join(parentDir, dirName);
    const srsPath = path.join(reqDirPath, "srs.md");

    let latestMtimeMs = 0;
    for (const filePath of listFilesRecursive(reqDirPath)) {
      try {
        const mtimeMs = fs.statSync(filePath).mtimeMs;
        if (mtimeMs > latestMtimeMs) latestMtimeMs = mtimeMs;
      } catch (_) {}
    }
    const latestMtimeStr = formatLocalDateTime(latestMtimeMs > 0 ? new Date(latestMtimeMs) : new Date());

    let title = fallbackTitle;
    let description = t.tbd;
    let status = t.pending;
    let createdAt = latestMtimeStr;
    let updatedAt = latestMtimeStr;
    let prev = null;

    if (existingMap.has(id)) {
      prev = existingMap.get(id);
      title = prev.title || title;
      description = prev.description || description;
      status = prev.status || status;
      createdAt = prev.createdAt || createdAt;
      updatedAt = prev.updatedAt || updatedAt;
    }

    if (isExistingFile(srsPath)) {
      const srsContent = fs.readFileSync(srsPath, "utf8");
      const meta = extractSrsMetadata(srsContent);
      if (meta.title) title = meta.title;
      if (meta.description) {
        description = meta.description;
      } else {
        const strippedPrev = String(description || "")
          .replace(
            /^(?:\[[^\]]+\]\(https?:\/\/(?:[^()\s]|\([^()\s]*\))+\)|https?:\/\/\S+)(?:,\s*(?:\[[^\]]+\]\(https?:\/\/(?:[^()\s]|\([^()\s]*\))+\)|https?:\/\/\S+))*\s*/i,
            ""
          )
          .trim();
        description = strippedPrev || t.tbd;
      }
      if (meta.externalRef && !description.includes(meta.externalRef)) {
        description = description && description !== t.tbd ? `${meta.externalRef} ${description}` : meta.externalRef;
      }
      if (meta.status) status = meta.status;
    }

    if (prev) {
      if (latestMtimeStr > (prev.updatedAt || "")) {
        updatedAt = latestMtimeStr;
      } else if (title !== prev.title || description !== prev.description || status !== prev.status) {
        const nowStr = formatLocalDateTime(new Date());
        updatedAt = nowStr > (prev.updatedAt || "") ? nowStr : latestMtimeStr;
      }
    }

    const numMatch = id.match(/\d+/);
    const num = numMatch ? parseInt(numMatch[0], 10) : 0;
    rows.push({ num, id, title, description, status, createdAt, updatedAt });
  }

  rows.sort((a, b) => a.num - b.num);
  return rows;
}

function reindexProject(options = {}) {
  const { quiet = false } = options;
  const projectDir = path.join(cwd, "project");
  const indexPath = path.join(projectDir, "index.md");
  if (!isExistingDir(projectDir)) {
    fail("project/ directory not found.");
    return { count: 0, changed: false };
  }

  const langConfig = detectProjectLanguage(cwd);
  const t = getLangStrings(langConfig.code);

  const existingMap = new Map();
  if (isExistingFile(indexPath)) {
    for (const row of parseIndexRows(fs.readFileSync(indexPath, "utf8"))) {
      existingMap.set(row.id, row);
    }
  }

  const rows = buildIndexRowsForDir(projectDir, existingMap, t);

  const idCountMap = new Map();
  for (const r of rows) {
    idCountMap.set(r.id, (idCountMap.get(r.id) || 0) + 1);
  }
  const duplicateIds = Array.from(idCountMap.entries()).filter(([, count]) => count > 1);
  if (duplicateIds.length > 0) {
    console.warn("\n[警告] 發現重複需求編號衝突：");
    for (const [dupId, count] of duplicateIds) {
      console.warn(`  - ${dupId}: 共有 ${count} 個需求目錄共用此編號！`);
    }
    console.warn("  修復建議：請將衝突目錄之一改回草稿名稱後，重新執行 sa-spec finalize 或 scc 重新領號。\n");
  }

  const prevContent = isExistingFile(indexPath) ? fs.readFileSync(indexPath, "utf8") : "";
  const nextContent = buildIndexMarkdown(langConfig.code, rows);
  fs.writeFileSync(indexPath, nextContent, "utf8");

  let deprecatedChanged = false;
  const deprecatedDir = path.join(projectDir, DEPRECATED_DIR_NAME);
  if (isExistingDir(deprecatedDir)) {
    const depIndexPath = path.join(deprecatedDir, "index.md");
    const depExistingMap = new Map();
    if (isExistingFile(depIndexPath)) {
      for (const row of parseIndexRows(fs.readFileSync(depIndexPath, "utf8"))) {
        depExistingMap.set(row.id, row);
      }
    }
    const depRows = buildIndexRowsForDir(deprecatedDir, depExistingMap, t);
    const prevDep = isExistingFile(depIndexPath) ? fs.readFileSync(depIndexPath, "utf8") : "";
    const nextDep = buildIndexMarkdown(langConfig.code, depRows, t.deprecatedIndexTitle);
    fs.writeFileSync(depIndexPath, nextDep, "utf8");
    deprecatedChanged = prevDep !== nextDep;
  }

  const refsChanged = rebuildRefsFiles(langConfig.code, projectDir, deprecatedDir);

  if (!quiet) {
    console.log(`sa-spec reindex: 已重新索引 ${rows.length} 個需求至 project/index.md、project/refs.md 與 project/master-schema.md`);
  }
  return { count: rows.length, changed: prevContent !== nextContent || deprecatedChanged || refsChanged };
}

function rebuildRefsFiles(langCode, projectDir, deprecatedDir) {
  let changed = false;
  const riskMap = buildRiskMap(cwd);
  const refsPath = path.join(projectDir, "refs.md");
  const prevRefs = isExistingFile(refsPath) ? fs.readFileSync(refsPath, "utf8") : "";
  const nextRefs = buildRefsMarkdown(langCode, riskMap);
  fs.writeFileSync(refsPath, nextRefs, "utf8");
  if (prevRefs !== nextRefs) changed = true;

  const masterTables = buildMasterSchemaData(cwd);
  const masterPath = path.join(projectDir, "master-schema.md");
  const prevMaster = isExistingFile(masterPath) ? fs.readFileSync(masterPath, "utf8") : "";
  const nextMaster = buildMasterSchemaMarkdown(langCode, masterTables);
  fs.writeFileSync(masterPath, nextMaster, "utf8");
  if (prevMaster !== nextMaster) changed = true;

  if (isExistingDir(deprecatedDir)) {
    const depItems = [];
    for (const entry of fs.readdirSync(deprecatedDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !isReqDirName(entry.name)) continue;
      const m = entry.name.match(/^(REQ-\d+)(?:-(.*))?$/i);
      if (!m) continue;
      const id = m[1].toUpperCase();
      const num = parseInt(id.replace(/\D+/g, ""), 10) || 0;
      const dirAbs = path.join(deprecatedDir, entry.name);
      const readIf = (rel) => {
        const p = path.join(dirAbs, rel);
        return isExistingFile(p) ? fs.readFileSync(p, "utf8") : "";
      };
      const srsText = readIf("srs.md");
      const handoffText = readIf("handoff.md");
      const historyText = readIf("history.md");
      const openapiText = readIf("openapi.yaml");
      const dbText = readIf("db-schema.md");
      const srsMeta = extractSrsMetadata(srsText);
      const depMeta = extractDeprecationMeta(handoffText, historyText);
      depItems.push({
        id,
        num,
        dir: entry.name,
        title: srsMeta.title || m[2] || entry.name,
        date: depMeta.date,
        reason: depMeta.reason,
        supersededBy: depMeta.supersededBy,
        tables: dbText ? extractDbTables(dbText) : [],
        apis: openapiText ? inspectOpenApiPathsAndRefs(openapiText).endpoints : []
      });
    }
    const depRefsPath = path.join(deprecatedDir, "refs.md");
    const prevDepRefs = isExistingFile(depRefsPath) ? fs.readFileSync(depRefsPath, "utf8") : "";
    const nextDepRefs = buildDeprecatedRefsMarkdown(langCode, depItems);
    fs.writeFileSync(depRefsPath, nextDepRefs, "utf8");
    if (prevDepRefs !== nextDepRefs) changed = true;
  }
  return changed;
}

function ensureIndexRow(id, name, langCode = "zh-TW") {
  const indexRel = path.join("project", "index.md");
  const indexPath = path.join(cwd, indexRel);
  if (!isExistingFile(indexPath)) {
    return { action: "skip", target: indexRel };
  }

  const content = fs.readFileSync(indexPath, "utf8");
  const rows = parseIndexRows(content);
  const upperId = String(id).toUpperCase();
  if (rows.some((r) => String(r.id || "").trim().toUpperCase() === upperId)) {
    return { action: "skip", target: indexRel };
  }

  const t = getLangStrings(langCode);
  const now = formatLocalDateTime(new Date());
  rows.push({
    id: upperId,
    title: name,
    description: t.tbd,
    status: t.pending,
    createdAt: now,
    updatedAt: now
  });
  rows.sort((a, b) => {
    const na = parseInt((String(a.id).match(/\d+/) || ["0"])[0], 10);
    const nb = parseInt((String(b.id).match(/\d+/) || ["0"])[0], 10);
    return na - nb;
  });
  fs.writeFileSync(indexPath, buildIndexMarkdown(langCode, rows), "utf8");
  return { action: "update", target: indexRel };
}

function formatLocalDateTime(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${formatLocalDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function ensureDir(relativeDir) {
  const targetDir = path.join(cwd, relativeDir);
  if (isExistingDir(targetDir)) {
    return { action: "skip", target: relativeDir };
  }
  if (fs.existsSync(targetDir)) {
    fail(`路徑已存在但為檔案而非目錄: ${relativeDir}`);
    return { action: "warn", target: relativeDir, message: "路徑已存在但為檔案而非目錄" };
  }
  fs.mkdirSync(targetDir, { recursive: true });
  return { action: "create", target: relativeDir };
}

function shouldSkipExistingTargetFile(targetPath, targetRelativePath) {
  if (isExistingFile(targetPath)) {
    return true;
  }
  if (fs.existsSync(targetPath)) {
    fail(`路徑已存在但為目錄而非檔案: ${targetRelativePath}`);
    return true;
  }
  return false;
}

function ensureFileFromTemplate(templateRelativePath, targetRelativePath, replacements = {}) {
  const targetPath = path.join(cwd, targetRelativePath);
  if (shouldSkipExistingTargetFile(targetPath, targetRelativePath)) {
    return { action: "skip", target: targetRelativePath };
  }
  const content = applyReplacements(readTemplate(templateRelativePath), replacements);
  writeFileIfMissing(targetPath, content);
  return { action: "create", target: targetRelativePath };
}

function writeGeneratedFileIfMissing(targetRelativePath, content) {
  const targetPath = path.join(cwd, targetRelativePath);
  if (shouldSkipExistingTargetFile(targetPath, targetRelativePath)) {
    return { action: "skip", target: targetRelativePath };
  }
  writeFileIfMissing(targetPath, content);
  return { action: "create", target: targetRelativePath };
}

function writeFileIfMissing(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function readTemplate(relativePath) {
  return fs.readFileSync(path.join(templatesDir, relativePath), "utf8");
}

function listFilesRecursive(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(dir, entry.name);
    return entry.isDirectory() ? listFilesRecursive(absolutePath) : [absolutePath];
  });
}

function applyReplacements(content, replacements) {
  return Object.entries(replacements).reduce(
    (result, [key, value]) => result.split(`{{${key}}}`).join(value),
    content
  );
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toPosixPath(p) {
  return String(p || "").replace(/\\/g, "/");
}

function getManagedLegacyRelativePaths() {
  const files = [];
  for (const dirName of ["skills", "rules"]) {
    const absDir = path.join(templatesDir, dirName);
    if (fs.existsSync(absDir)) {
      for (const file of listFilesRecursive(absDir)) {
        files.push(toPosixPath(path.relative(templatesDir, file)));
      }
    }
  }
  return files;
}

function pruneEmptyLegacyDirs(relDir, dryRun, managedSet, results) {
  const absDir = path.join(cwd, relDir);
  if (!fs.existsSync(absDir)) {
    return true;
  }

  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  let canRemove = true;

  for (const entry of entries) {
    const childRel = toPosixPath(path.join(relDir, entry.name));
    if (entry.isDirectory()) {
      if (!pruneEmptyLegacyDirs(childRel, dryRun, managedSet, results)) {
        canRemove = false;
      }
    } else if (entry.name !== ".DS_Store" && !(dryRun && managedSet.has(childRel))) {
      canRemove = false;
    }
  }

  if (canRemove) {
    if (!dryRun) {
      const dsStore = path.join(absDir, ".DS_Store");
      if (fs.existsSync(dsStore)) {
        fs.unlinkSync(dsStore);
      }
      fs.rmdirSync(absDir);
    }
    results.push({
      action: dryRun ? "would-remove" : "remove",
      target: toPosixPath(`${relDir}/`),
      message: "移除舊版目錄"
    });
  }

  return canRemove;
}

function removeLegacyManagedAssets(dryRun = false, keepLegacy = false) {
  const legacyRoots = ["skills", "rules"].filter((dirName) => isExistingDir(path.join(cwd, dirName)));
  if (legacyRoots.length === 0) {
    return [];
  }

  if (keepLegacy) {
    return [
      {
        action: "skip",
        target: legacyRoots.map((d) => `${d}/`).join(", "),
        message: "已指定 --keep-legacy，保留舊版專案檔案"
      }
    ];
  }

  const results = [];
  const managedPaths = getManagedLegacyRelativePaths();
  const managedSet = new Set(managedPaths);

  for (const relPath of managedPaths) {
    const absPath = path.join(cwd, relPath);
    if (isExistingFile(absPath)) {
      if (!dryRun) {
        fs.unlinkSync(absPath);
      }
      results.push({
        action: dryRun ? "would-remove" : "remove",
        target: relPath,
        message: "改由 sa-spec CLI 內建提供"
      });
    }
  }

  for (const rootName of legacyRoots) {
    const absRoot = path.join(cwd, rootName);
    if (!isExistingDir(absRoot)) continue;
    for (const fileAbs of listFilesRecursive(absRoot)) {
      const relPath = toPosixPath(path.relative(cwd, fileAbs));
      if (path.basename(fileAbs) === ".DS_Store" || managedSet.has(relPath)) {
        continue;
      }
      results.push({
        action: "warn",
        target: relPath,
        message: "偵測到非套件預設自訂檔案，已保留未刪除"
      });
    }
    pruneEmptyLegacyDirs(rootName, dryRun, managedSet, results);
  }

  return results;
}

function upgradeProject(args = []) {
  const dryRun = args.includes("--dry-run");
  const keepLegacy = args.includes("--keep-legacy");
  const langConfig = detectProjectLanguage(cwd);
  const t = getLangStrings(langConfig.code);
  const version = getPackageVersion();
  console.log(`專案目前語言: ${langConfig.label}（依現有語言升級，不變更設定）`);
  const results = [];

  if (isSourceRepo()) {
    results.push({
      action: "skip",
      target: "AGENTS.md & skills/ & rules/",
      message: "套件開發主目錄，保留原始開發設定與範本"
    });
  } else {
    results.push(updateFileWithContent("AGENTS.md", buildLocalizedAgentsMarkdown(langConfig.code, templatesDir), dryRun));
    results.push(...removeLegacyManagedAssets(dryRun, keepLegacy));

    const systemSpecRel = path.join("project", "system-spec.md");
    const systemSpecAbs = path.join(cwd, systemSpecRel);
    if (isExistingFile(systemSpecAbs)) {
      const currentSpec = fs.readFileSync(systemSpecAbs, "utf8");
      const stamped = stampSpecVersionInContent(currentSpec, version, langConfig.code);
      if (stamped !== currentSpec) {
        if (!dryRun) {
          fs.writeFileSync(systemSpecAbs, stamped, "utf8");
        }
        results.push({
          action: "update",
          target: systemSpecRel,
          message: `更新規範版本鎖定為 ${version}`
        });
      }
    }
  }

  const projectDir = path.join(cwd, "project");
  if (isExistingDir(projectDir)) {
    const entries = fs.readdirSync(projectDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && isReqDirName(entry.name)) {
        const reqRelDir = path.join("project", entry.name);
        const oldUmlRelPath = path.join(reqRelDir, "uml.puml");
        const oldUmlAbsPath = path.join(cwd, oldUmlRelPath);
        const newUmlRelDir = path.join(reqRelDir, "uml");
        const newUmlAbsDir = path.join(cwd, newUmlRelDir);
        const newMainUmlRelPath = path.join(newUmlRelDir, "sequence.puml");
        const newMainUmlAbsPath = path.join(cwd, newMainUmlRelPath);

        if (isExistingFile(oldUmlAbsPath)) {
          if (fs.existsSync(newUmlAbsDir) && !isExistingDir(newUmlAbsDir)) {
            results.push({
              action: "warn",
              target: newUmlRelDir,
              message: `目標目錄路徑 ${newUmlRelDir} 已存在但為檔案而非目錄，無法遷移 ${oldUmlRelPath}。`
            });
          } else if (!fs.existsSync(newMainUmlAbsPath)) {
            if (!dryRun) {
              if (!fs.existsSync(newUmlAbsDir)) {
                fs.mkdirSync(newUmlAbsDir, { recursive: true });
              }
              fs.renameSync(oldUmlAbsPath, newMainUmlAbsPath);
            }
            results.push({
              action: "migrate",
              target: `${oldUmlRelPath} -> ${newMainUmlRelPath}`
            });
          } else {
            results.push({
              action: "warn",
              target: oldUmlRelPath,
              message: `目標 ${newMainUmlRelPath} 已存在，請確認是否可手動移除舊檔。`
            });
          }
        }

        const handoffRelPath = path.join(reqRelDir, "handoff.md");
        const handoffAbsPath = path.join(cwd, handoffRelPath);
        if (isExistingFile(handoffAbsPath)) {
          let content = fs.readFileSync(handoffAbsPath, "utf8");
          let updatedHandoff = false;
          if (content.includes("uml.puml")) {
            content = content.replace(/uml\.puml/g, "uml/");
            updatedHandoff = true;
          }
          const hasUiSection =
            content.includes(`## ${t.handoffSections[7]}`) ||
            /^##\s+.*(?:UI|畫面|界面|画面|화면|Wireframe)/im.test(content);
          if (!hasUiSection) {
            const uiSection = `\n## ${t.handoffSections[7]}\n${t.handoffUiNote}\n`;
            const acHeading = `## ${t.handoffSections[8]}`;
            if (content.includes(acHeading)) {
              content = content.replace(acHeading, `${uiSection}\n${acHeading}`);
            } else if (content.includes("## 驗收條件")) {
              content = content.replace("## 驗收條件", `${uiSection}\n## 驗收條件`);
            } else {
              content = `${content.trimEnd()}\n${uiSection}`;
            }
            updatedHandoff = true;
          }
          if (updatedHandoff) {
            if (!dryRun) {
              fs.writeFileSync(handoffAbsPath, content, "utf8");
            }
            results.push({
              action: "update",
              target: handoffRelPath,
              message: "更新來源參照與補全 UI/畫面規格章節"
            });
          }
        }

        const wireframeRelPath = path.join(newUmlRelDir, "wireframe.puml");
        const wireframeAbsPath = path.join(cwd, wireframeRelPath);
        const srsRelPath = path.join(reqRelDir, "srs.md");
        const srsAbsPath = path.join(cwd, srsRelPath);

        let explicitNoUi = false;
        let likelyHasUi = false;

        const inspectUiText = (text) => {
          const templateUiHintRe =
            /^(?:[-*]\s*)?(?:若有前端|若涉及前端|If (?:this requirement includes )?frontend UI|UI がある場合は|フロントエンド UI がある場合は|UI 구현이 필요한 경우|프론트엔드 UI가 포함된 경우).*uml\/wireframe\.puml/i;
          const negatedWireframeRefRe =
            /(?:(?:不需(?:要)?|無需|无需|不要|不用|不適用|省略|略過|without|no\s+need(?:\s+for)?|not\s+required(?:\s+for)?|skip)[^\n。；;，,（(]{0,16}[`'"]?uml\/wireframe\.puml|uml\/wireframe\.puml[`'"]?\s*[（(]?\s*(?:不需|無需|无需|不需要|不適用|not\s+needed|not\s+required))/i;
          const nonTemplateLines = String(text || "")
            .split(/\r?\n/)
            .filter((line) => !templateUiHintRe.test(line.trim()));
          const hasAffirmativeWireframeRef = nonTemplateLines.some(
            (line) => /uml\/wireframe\.puml/i.test(line) && !negatedWireframeRefRe.test(line)
          );
          const filtered = nonTemplateLines.join("\n");
          if (
            !hasAffirmativeWireframeRef &&
            /無\s*UI|无\s*UI|純後端|纯后端|無介面|无界面|No UI|UI 要件なし|画面なし|バックエンド専用|UI 요구사항 없음|UI 없음|화면 없음|백엔드 전용/i.test(
              filtered
            )
          ) {
            explicitNoUi = true;
          }
          if (
            /畫面|画面|화면|介面|界面|UI|前端|按鈕|按钮|ボタン|버튼|表單|表单|フォーム|폼|點擊|点击|頁面|页面|ページ|페이지|Page|Screen|View|Modal/i.test(
              filtered
            )
          ) {
            likelyHasUi = true;
          }
        };

        if (isExistingFile(handoffAbsPath)) {
          inspectUiText(fs.readFileSync(handoffAbsPath, "utf8"));
        }
        if (isExistingFile(srsAbsPath)) {
          inspectUiText(fs.readFileSync(srsAbsPath, "utf8"));
        }

        if (!isExistingFile(wireframeAbsPath)) {
          if (explicitNoUi) {
            results.push({
              action: "skip",
              target: wireframeRelPath,
              message: "已標記為無 UI 需求，略過 wireframe"
            });
          } else if (likelyHasUi) {
            results.push({
              action: "warn",
              target: wireframeRelPath,
              message: "偵測到包含前端介面描述，建議透過 AI (sca) 補齊 PlantUML Salt 線框圖"
            });
          }
        }
      }
    }

    if (!isSourceRepo()) {
      const indexRelPath = path.join("project", "index.md");
      const indexAbsPath = path.join(cwd, indexRelPath);
      if (isExistingFile(indexAbsPath)) {
        if (dryRun) {
          const prevContent = fs.readFileSync(indexAbsPath, "utf8");
          const hasLegacyFiveCol = prevContent.split("\n").some((line) => {
            const trimmed = line.trim();
            if (!trimmed.startsWith("|")) return false;
            if (/^\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(trimmed)) return false;
            return splitIndexCells(trimmed).length === 5;
          });
          if (hasLegacyFiveCol) {
            results.push({
              action: "update",
              target: indexRelPath,
              message: "偵測到舊版 5 欄索引格式，將升級為 6 欄格式"
            });
          }
          for (const genRelPath of [path.join("project", "refs.md"), path.join("project", "master-schema.md")]) {
            if (!isExistingFile(path.join(cwd, genRelPath))) {
              results.push({
                action: "create",
                target: genRelPath,
                message: "將依現行需求自動產生關聯與 Schema 彙整檔"
              });
            }
          }
        } else {
          const { changed, count } = reindexProject({ quiet: true });
          if (changed) {
            results.push({
              action: "update",
              target: indexRelPath,
              message: `重新索引 ${count} 個需求並更新為最新索引格式`
            });
          }
        }
      }
    }
  }

  printResultList(dryRun ? "upgrade (dry-run)" : "upgrade", results);
  if (!isSourceRepo() && !dryRun) {
    const reg = registerWorkspace(cwd);
    if (reg.status === "added") {
      console.log("提示: 本專案已自動註冊至 sa-spec ui 工作區清單，可執行 sa-spec ui 開啟本機 Web 規格工作台。");
    } else if (reg.status === "exists") {
      console.log("提示: 可執行 sa-spec ui 開啟本機 Web 規格工作台（本專案已在工作區清單中）。");
    } else if (reg.status === "error") {
      console.log("提示: 無法寫入 ~/.sa-spec/workspaces.json，可在執行 sa-spec ui 時手動加入本專案目錄。");
    }
  }
}

function updateFileWithContent(targetRelativePath, nextContent, dryRun = false) {
  const targetAbsolutePath = path.join(cwd, targetRelativePath);
  let resolvedContent = nextContent;
  if (!fs.existsSync(targetAbsolutePath)) {
    if (!dryRun) {
      writeFileIfMissing(targetAbsolutePath, resolvedContent);
    }
    return { action: "create", target: targetRelativePath };
  }
  if (!isExistingFile(targetAbsolutePath)) {
    return { action: "warn", target: targetRelativePath, message: "目標路徑為目錄而非檔案，已略過覆寫" };
  }

  const currentContent = fs.readFileSync(targetAbsolutePath, "utf8");
  if (currentContent.includes("<claude-mem-context>")) {
    const memMatch = currentContent.match(/(<claude-mem-context>[\s\S]*?<\/claude-mem-context>)/);
    if (memMatch && !resolvedContent.includes("<claude-mem-context>")) {
      resolvedContent = `${resolvedContent.trimEnd()}\n\n\n${memMatch[1]}\n`;
    }
  }

  if (currentContent.trim() === resolvedContent.trim()) {
    return { action: "skip", target: targetRelativePath };
  }

  if (!dryRun) {
    fs.writeFileSync(targetAbsolutePath, resolvedContent, "utf8");
  }
  return { action: "update", target: targetRelativePath };
}

function printResultList(label, results) {
  console.log(`sa-spec ${label}`);
  for (const result of results) {
    const action =
      result.action === "create"
        ? "CREATED"
        : result.action === "update"
        ? "UPDATED"
        : result.action === "migrate"
        ? "MIGRATED"
        : result.action === "remove"
        ? "REMOVED"
        : result.action === "would-remove"
        ? "WOULD REMOVE"
        : result.action === "warn"
        ? "WARNING"
        : "SKIPPED";
    console.log(`${action} ${toPosixPath(result.target)}${result.message ? ` - ${result.message}` : ""}`);
  }
}

function resolveReqTargetDir(target) {
  const directAbs = path.resolve(cwd, target);
  if (isExistingDir(directAbs)) {
    return directAbs;
  }

  const projectDir = path.join(cwd, "project");
  if (!isExistingDir(projectDir)) return null;

  const projectSubAbs = path.join(projectDir, target);
  if (isExistingDir(projectSubAbs)) {
    return projectSubAbs;
  }

  const dirs = fs
    .readdirSync(projectDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
  const upper = target.toUpperCase();
  const slug = slugify(target);

  const exact = dirs.find(
    (name) => name.toUpperCase() === upper || (slug && name.toLowerCase() === slug)
  );
  if (exact) return path.join(projectDir, exact);

  const reqNumQuery = target.trim().match(/^REQ-(\d+)$/i);
  if (reqNumQuery) {
    const targetReqNum = Number(reqNumQuery[1]);
    const idMatches = dirs.filter((name) => parseReqIdNum(name) === targetReqNum);
    if (idMatches.length > 0) {
      const exactPrefixMatch = idMatches.find((name) => name.toUpperCase().startsWith(`${upper}-`));
      return path.join(projectDir, exactPrefixMatch || idMatches[0]);
    }
  }

  if (slug) {
    const reqSlugMatches = dirs
      .filter(
        (name) =>
          /^REQ-\d+-/i.test(name) &&
          name.replace(/^REQ-\d+-?/i, "").toLowerCase() === slug
      )
      .sort((a, b) => {
        const na = parseInt((a.match(/^REQ-(\d+)/i) || [])[1] || "0", 10);
        const nb = parseInt((b.match(/^REQ-(\d+)/i) || [])[1] || "0", 10);
        return nb - na;
      });
    if (reqSlugMatches.length > 0) {
      return path.join(projectDir, reqSlugMatches[0]);
    }
  }

  return null;
}

function exportReqDirToPdf(reqAbsDir, options = {}) {
  const { split = false, output = null, browser = null, pdfOptions = {} } = options;
  const dirName = path.basename(reqAbsDir);
  const results = [];
  const ext = pdfOptions.htmlOnly ? ".html" : ".pdf";

  if (!split) {
    const merged = buildMergedRequirementMarkdown(reqAbsDir, pdfOptions);
    if (!merged.markdown.trim()) {
      results.push({ action: "skip", target: dirName, message: "無可轉換的 Markdown 內容" });
      return results;
    }

    const defaultOut = path.join(reqAbsDir, `${dirName}${ext}`);
    const targetOut = output ? path.resolve(cwd, output) : defaultOut;
    const html = buildHtmlDocument(merged.title, merged.markdown, { baseDir: reqAbsDir, ...pdfOptions });
    const res = pdfOptions.htmlOnly
      ? renderHtmlToFile(html, targetOut)
      : renderHtmlToPdf(html, targetOut, browser);
    const relOut = path.relative(cwd, targetOut);

    if (res.ok) {
      results.push({ action: "create", target: relOut, message: `整包規格書匯出完成 (${res.engine})` });
    } else {
      results.push({ action: "warn", target: relOut, message: res.error });
    }
    return results;
  }

  const mdFiles = ["srs.md", "db-schema.md", "handoff.md", "history.md"];
  for (const fileName of mdFiles) {
    const mdAbs = path.join(reqAbsDir, fileName);
    if (!fs.existsSync(mdAbs)) continue;
    const outAbs = mdAbs.replace(/\.md$/i, ext);
    const res = convertMarkdownFileToPdf(mdAbs, outAbs, browser, pdfOptions);
    const relOut = path.relative(cwd, outAbs);
    if (res.ok) {
      results.push({ action: "create", target: relOut, message: `匯出完成 (${res.engine})` });
    } else {
      results.push({ action: "warn", target: relOut, message: res.error });
    }
  }
  return results;
}

function runPdf(args = []) {
  const split = args.includes("--split");
  const all = args.includes("--all");
  const htmlOnly = args.includes("--html");
  const noUmlRender = args.includes("--no-uml-render");
  const onlineUml = args.includes("--online-uml");
  const output = getOption(args, "--output");
  const browser = getOption(args, "--browser");
  const langConfig = detectProjectLanguage(cwd);
  const pdfOptions = { htmlOnly, noUmlRender, onlineUml, lang: langConfig.code };

  const positional = getPositionalArgs(args, ["--output", "--browser"]);
  const target = positional[0];
  if (split && output) {
    fail("錯誤: --split 與 --output 不能同時使用（--split 會為每個 Markdown 檔案分別產生對應的 PDF）。");
    return;
  }
  if (all && output) {
    fail("錯誤: --all 與 --output 不能同時使用（--all 會為每個需求目錄分別產生對應的 PDF）。");
    return;
  }
  if (!all && !target) {
    fail(
      "Usage: sa-spec pdf <file.md|REQ-001|name> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml | --no-uml-render]\n       sa-spec pdf --all [--split] [--html] [--online-uml | --no-uml-render]"
    );
    return;
  }

  const results = [];

  if (all) {
    const projectDir = path.join(cwd, "project");
    if (!isExistingDir(projectDir)) {
      fail("找不到 project/ 目錄。");
      return;
    }
    const entries = fs.readdirSync(projectDir, { withFileTypes: true });
    const reqDirs = entries
      .filter((e) => e.isDirectory() && isReqDirName(e.name))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (reqDirs.length === 0) {
      console.log("sa-spec pdf: 目前 project/ 內尚無已歸檔的需求 (REQ-*)。");
      return;
    }

    for (const entry of reqDirs) {
      const reqAbs = path.join(projectDir, entry.name);
      const subResults = exportReqDirToPdf(reqAbs, { split, browser, pdfOptions });
      results.push(...subResults);
      if (subResults.some((r) => r.action === "warn")) {
        process.exitCode = 1;
      }
    }
    printResultList("pdf", results);
    return;
  }

  const directFileAbs = path.resolve(cwd, target);
  if (fs.existsSync(directFileAbs) && fs.statSync(directFileAbs).isFile()) {
    const res = convertMarkdownFileToPdf(directFileAbs, output, browser, pdfOptions);
    const defaultOutExt = htmlOnly ? ".html" : ".pdf";
    const defaultOutAbs = path.join(
      path.dirname(directFileAbs),
      `${path.basename(directFileAbs, path.extname(directFileAbs))}${defaultOutExt}`
    );
    const targetOut = output
      ? path.relative(cwd, path.resolve(cwd, output))
      : path.relative(cwd, defaultOutAbs);
    if (res.ok) {
      results.push({ action: "create", target: targetOut, message: `單檔轉換完成 (${res.engine})` });
    } else {
      results.push({ action: "warn", target: targetOut, message: res.error });
      process.exitCode = 1;
    }
    printResultList("pdf", results);
    return;
  }

  const reqDirAbs = resolveReqTargetDir(target);
  if (reqDirAbs) {
    results.push(...exportReqDirToPdf(reqDirAbs, { split, output, browser, pdfOptions }));
    if (results.some((r) => r.action === "warn")) {
      process.exitCode = 1;
    }
    printResultList("pdf", results);
    return;
  }

  fail(`找不到指定的 Markdown 檔案或需求目錄: ${target}`);
}

function runHooks(args = []) {
  const positional = getPositionalArgs(args);
  const action = (positional[0] || "install").toLowerCase();
  const force = args.includes("--force");

  if (action === "status") {
    const info = getPreCommitHookStatus(cwd);
    const labelMap = {
      not_git: "未初始化 Git repository",
      missing: "尚未安裝 pre-commit hook",
      installed: "已安裝 sa-spec pre-commit hook (commit 前自動執行 sa-spec check --strict)",
      custom: "已存在自訂 pre-commit hook（非 sa-spec 管理）",
      conflict: "pre-commit 目標路徑為目錄而非檔案"
    };
    console.log(`sa-spec hooks status: ${labelMap[info.status] || info.status}`);
    return;
  }

  if (action === "install") {
    const res = installPreCommitHook(cwd, { force });
    printResultList("hooks", [res]);
    if (res.action === "warn") {
      process.exitCode = 1;
    }
    return;
  }

  if (action === "remove" || action === "uninstall") {
    const res = removePreCommitHook(cwd);
    printResultList("hooks", [res]);
    if (res.action === "warn") {
      process.exitCode = 1;
    }
    return;
  }

  fail(`不支援的 hooks 子指令 "${action}"。可用子指令: install, remove, status`);
}

function runImpact(args = []) {
  const asJson = args.includes("--json");
  const index = buildImpactIndex(cwd);
  if (asJson) {
    console.log(JSON.stringify(index, null, 2));
    return;
  }
  console.log("sa-spec impact");
  if (index.requirements.length === 0) {
    console.log("目前 project/ 內尚無需求或草稿目錄。");
    return;
  }
  for (const r of index.requirements) {
    const tag = r.isDraft ? `${r.dir} (草稿)` : r.dir;
    console.log(`- ${tag}${r.status ? ` [${r.status}]` : ""}`);
    console.log(`  API: ${r.apis.join(", ") || "無"}`);
    console.log(`  DB : ${r.tables.join(", ") || "無"}`);
  }
  if (index.apiCollisions.length > 0) {
    console.log("\n潛在 API 端點重疊:");
    for (const c of index.apiCollisions) {
      console.log(`  - ${c.endpoint}: ${c.dirs.join(", ")}`);
    }
  }
  if (index.tableCollisions.length > 0) {
    console.log("\n潛在 DB 資料表重疊:");
    for (const c of index.tableCollisions) {
      console.log(`  - ${c.table}: ${c.dirs.join(", ")}`);
    }
  }
}

function runMap(args = []) {
  const asJson = args.includes("--json");
  const asPuml = args.includes("--puml");
  const asHtml = args.includes("--html");
  const toStdout = args.includes("--stdout");
  const focusArg = getOption(args, "--focus");
  const outputArg = getOption(args, "--output");

  if (asPuml && asHtml && outputArg) {
    fail("錯誤: --puml 與 --html 同時使用時不可指定單一 --output 路徑。");
    return;
  }
  if (asPuml && asHtml && toStdout) {
    fail("錯誤: --puml 與 --html 同時使用時不可搭配 --stdout。");
    return;
  }

  const riskMap = buildRiskMap(cwd);
  let focusResult = null;
  if (focusArg) {
    focusResult = queryFocusBlastRadius(riskMap, focusArg);
    if (!focusResult) {
      fail(`找不到符合 "${focusArg}" 的需求、資料表或 API 端點。`);
      return;
    }
  }

  if (asJson) {
    console.log(JSON.stringify(focusResult ? { focus: focusResult, summary: riskMap.summary } : riskMap, null, 2));
    return;
  }

  if (asPuml || asHtml) {
    const results = [];
    if (asPuml) {
      const pumlContent = buildMindmapPlantUml(riskMap);
      if (toStdout) {
        process.stdout.write(pumlContent);
      } else {
        const defaultRel = path.join("project", "mindmap.puml");
        const targetAbs = path.resolve(cwd, outputArg && !asHtml ? outputArg : defaultRel);
        if (fs.existsSync(targetAbs) && fs.statSync(targetAbs).isDirectory()) {
          fail(`輸出路徑為目錄而非檔案: ${targetAbs}`);
          return;
        }
        fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
        fs.writeFileSync(targetAbs, pumlContent, "utf8");
        results.push({
          action: "create",
          target: path.relative(cwd, targetAbs),
          message: "PlantUML 關聯與風險心智圖 (@startmindmap)"
        });
      }
    }

    if (asHtml) {
      const htmlContent = buildInteractiveRiskMapHtml(riskMap);
      if (toStdout && !asPuml) {
        process.stdout.write(htmlContent);
      } else {
        const defaultRel = path.join("project", "risk-map.html");
        const targetAbs = path.resolve(cwd, outputArg && !asPuml ? outputArg : defaultRel);
        if (fs.existsSync(targetAbs) && fs.statSync(targetAbs).isDirectory()) {
          fail(`輸出路徑為目錄而非檔案: ${targetAbs}`);
          return;
        }
        fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
        fs.writeFileSync(targetAbs, htmlContent, "utf8");
        results.push({
          action: "create",
          target: path.relative(cwd, targetAbs),
          message: "互動式單檔 HTML 關聯與風險圖譜"
        });
      }
    }

    if (results.length > 0) {
      printResultList("map", results);
    }
    return;
  }

  console.log(formatTerminalMap(riskMap, focusResult));
}

function findReqDirInParent(parentDir, rawTarget) {
  const entries = fs
    .readdirSync(parentDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && isReqDirName(e.name));
  const trimmed = String(rawTarget || "").trim();
  const idMatch = trimmed.match(/^(?:REQ-)?(\d+)$/i);
  const targetNum = idMatch ? parseInt(idMatch[1], 10) : null;
  const targetSlug = slugify(trimmed);

  let matched = entries.find((e) => e.name.toUpperCase() === trimmed.toUpperCase());
  if (!matched && targetNum !== null) {
    const numMatches = entries.filter((e) => parseReqIdNum(e.name) === targetNum);
    if (numMatches.length > 1) {
      return { error: `找到多個相同編號的需求目錄，請指定完整目錄名稱: ${numMatches.map((e) => e.name).join(", ")}` };
    }
    matched = numMatches[0] || null;
  }
  if (!matched && targetSlug) {
    const slugMatches = entries
      .filter((e) => e.name.replace(/^REQ-\d+-?/i, "").toLowerCase() === targetSlug)
      .sort((a, b) => (parseReqIdNum(b.name) || 0) - (parseReqIdNum(a.name) || 0));
    matched = slugMatches[0] || null;
  }
  return { matched };
}

function checkoutAnchoredFeatureBranch(targetBranch, options = {}) {
  const { pushOnCreate = true } = options;
  const mainBranch = detectMainBranch(cwd);
  const remote = getDefaultRemote(cwd);
  if (remote) {
    fetchRemote(cwd, remote);
  }
  const prevBranch = getCurrentBranch(cwd);
  const prevShaRes = spawnSync("git", ["rev-parse", "--verify", "HEAD"], { cwd, encoding: "utf8" });
  const prevRef = prevBranch || (prevShaRes.status === 0 ? prevShaRes.stdout.trim() : null);
  let activeBranch = prevBranch;
  let createdLocal = false;

  if (activeBranch === targetBranch) {
    console.log(`已在目標分支: ${targetBranch}`);
  } else {
    const localExists =
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${targetBranch}`], {
        cwd,
        encoding: "utf8"
      }).status === 0;
    const remoteExists =
      Boolean(remote) &&
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/remotes/${remote}/${targetBranch}`], {
        cwd,
        encoding: "utf8"
      }).status === 0;

    if (localExists) {
      const switchRes = spawnSync("git", ["checkout", targetBranch], { cwd, encoding: "utf8" });
      if (switchRes.status !== 0) {
        fail(`切換至分支 ${targetBranch} 失敗，已中止: ${(switchRes.stderr || switchRes.stdout || "").trim()}`);
        return null;
      }
      console.log(`已切換至既有分支: ${targetBranch}`);
    } else if (remoteExists) {
      const trackRes = spawnSync("git", ["checkout", "-b", targetBranch, "--track", `${remote}/${targetBranch}`], {
        cwd,
        encoding: "utf8"
      });
      if (trackRes.status !== 0) {
        fail(`檢出遠端分支 ${remote}/${targetBranch} 失敗，已中止: ${(trackRes.stderr || trackRes.stdout || "").trim()}`);
        return null;
      }
      createdLocal = true;
      console.log(`已檢出遠端分支: ${targetBranch}`);
    } else {
      let baseRef = mainBranch || null;
      if (mainBranch && remote) {
        const remoteMainRef = `${remote}/${mainBranch}`;
        const hasRemoteMain =
          spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/remotes/${remoteMainRef}`], {
            cwd,
            encoding: "utf8"
          }).status === 0;
        if (hasRemoteMain) {
          const isAncestor =
            spawnSync("git", ["merge-base", "--is-ancestor", mainBranch, remoteMainRef], {
              cwd,
              encoding: "utf8"
            }).status === 0;
          if (isAncestor) {
            baseRef = remoteMainRef;
          }
        }
      }
      const checkoutArgs = baseRef ? ["checkout", "-b", targetBranch, "--no-track", baseRef] : ["checkout", "-b", targetBranch];
      const branchRes = spawnSync("git", checkoutArgs, { cwd, encoding: "utf8" });
      if (branchRes.status !== 0) {
        fail(`建立分支 ${targetBranch} 失敗，已中止: ${(branchRes.stderr || branchRes.stdout || "").trim()}`);
        return null;
      }
      createdLocal = true;
      console.log(`已從 ${baseRef || "HEAD"} 建立並切換至分支: ${targetBranch}`);
    }
    activeBranch = getCurrentBranch(cwd);
  }

  if (pushOnCreate && remote && activeBranch === targetBranch && activeBranch !== mainBranch) {
    pushBranchToRemote(cwd, remote, activeBranch);
  }
  return { mainBranch, remote, activeBranch, prevBranch, prevRef, createdLocal };
}

function rollbackEmptyLifecycleBranch(gitInfo) {
  if (!gitInfo || !gitInfo.activeBranch) return;
  const targetReturn = gitInfo.prevBranch || gitInfo.prevRef;
  if (!targetReturn || gitInfo.activeBranch === gitInfo.prevBranch) return;
  const sw = spawnSync("git", ["checkout", targetReturn], { cwd, encoding: "utf8" });
  if (sw.status === 0 && gitInfo.createdLocal) {
    spawnSync("git", ["branch", "-D", gitInfo.activeBranch], { cwd, encoding: "utf8" });
  }
}

function appendLifecycleHistoryRow(historyAbsPath, { changeType, summary, status }) {
  if (!isExistingFile(historyAbsPath)) return;
  const raw = fs.readFileSync(historyAbsPath, "utf8");
  const lines = raw.trimEnd().split(/\r?\n/);

  let colCount = 6;
  for (let i = 0; i < lines.length - 1; i++) {
    const cur = lines[i].trim();
    const next = lines[i + 1].trim();
    if (cur.startsWith("|") && /^\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(next)) {
      colCount = Math.max(4, splitIndexCells(cur).length);
      break;
    }
  }

  let best = null;
  for (const line of lines) {
    const m = line.match(/^\|\s*(v)?(\d+)\.(\d+)(?:\.(\d+))?\s*\|/i);
    if (!m) continue;
    const prefix = m[1] ? "v" : "";
    const major = parseInt(m[2], 10);
    const minor = parseInt(m[3], 10);
    const hasPatch = m[4] !== undefined;
    const patch = hasPatch ? parseInt(m[4], 10) : 0;
    if (
      !best ||
      major > best.major ||
      (major === best.major && minor > best.minor) ||
      (major === best.major && minor === best.minor && patch > best.patch)
    ) {
      best = { prefix, major, minor, patch, hasPatch };
    }
  }

  let version = "v0.1";
  if (best) {
    version = best.hasPatch
      ? `${best.prefix}${best.major}.${best.minor}.${best.patch + 1}`
      : `${best.prefix}${best.major}.${best.minor + 1}`;
  }

  const date = formatLocalDate();
  const safeSummary = String(summary || "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
  let row;
  if (colCount <= 4) {
    row = `| ${version} | ${date} | ${changeType} — ${safeSummary} | ${status} |`;
  } else if (colCount === 5) {
    row = `| ${version} | ${date} | ${changeType} | ${safeSummary} | ${status} |`;
  } else {
    row = `| ${version} | ${date} | ${changeType} | ${safeSummary} | SRS, UML, OpenAPI, DB, Handoff | ${status} |`;
  }

  let lastTableIdx = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].trim().startsWith("|")) {
      lastTableIdx = i;
      break;
    }
  }
  if (lastTableIdx >= 0) {
    lines.splice(lastTableIdx + 1, 0, row);
  } else {
    lines.push(row);
  }
  fs.writeFileSync(historyAbsPath, `${lines.join("\n")}\n`, "utf8");
  return version;
}

function syncSrsHeaderVersion(srsAbsPath, nextVersion) {
  if (!nextVersion || !isExistingFile(srsAbsPath)) return;
  const raw = fs.readFileSync(srsAbsPath, "utf8");
  const verRe =
    /^([-*]\s*\*{0,2}(?:最新版本|最新バージョン|최신 버전|Version)\*{0,2}[：:]\*{0,2}\s*`?)([^`\r\n*]+)(`?\*{0,2})\s*$/im;
  const next = raw.replace(verRe, (_, prefix, _oldVer, suffix) => `${prefix}${nextVersion}${suffix}`);
  if (next !== raw) {
    fs.writeFileSync(srsAbsPath, next, "utf8");
  }
}

function replaceStatusInFiles(reqAbsDir, files, statusRegex, nextStatus) {
  for (const fileName of files) {
    const fileAbs = path.join(reqAbsDir, fileName);
    if (!isExistingFile(fileAbs)) continue;
    const raw = fs.readFileSync(fileAbs, "utf8");
    const next = raw.replace(statusRegex, (_, prefix, suffix) => `${prefix}${nextStatus}${suffix}`);
    if (next !== raw) {
      fs.writeFileSync(fileAbs, next, "utf8");
    }
  }
}

function commitAndAutoMergeLifecycleBranch({ args, currentBranch, mainBranch, remote, commitMessage, stagePathsFn, summaryLabel }) {
  const systemSpecPath = path.join(cwd, "project", "system-spec.md");
  const configMergeStrategy = isExistingFile(systemSpecPath)
    ? extractMergeStrategy(fs.readFileSync(systemSpecPath, "utf8"))
    : "auto-merge";
  const shouldAutoMerge =
    !args.includes("--no-merge") &&
    !args.includes("--pr") &&
    (args.includes("--auto-merge") || configMergeStrategy === "auto-merge");
  const keepBranch = args.includes("--keep-branch");
  const mindmapPumlAbs = path.join(cwd, "project", "mindmap.puml");
  const derivedFiles = new Set([
    "project/index.md",
    "project/refs.md",
    "project/master-schema.md",
    `project/${DEPRECATED_DIR_NAME}/index.md`,
    `project/${DEPRECATED_DIR_NAME}/refs.md`,
    "project/mindmap.puml"
  ]);

  if (currentBranch && mainBranch && currentBranch !== mainBranch) {
    stagePathsFn();
    const commitRes = spawnSync("git", ["commit", "-m", commitMessage], { cwd, encoding: "utf8" });
    if (commitRes.status !== 0) {
      const stagedCheck = spawnSync("git", ["diff", "--cached", "--name-only"], { cwd, encoding: "utf8" });
      if ((stagedCheck.stdout || "").trim()) {
        console.warn(`[Git 警告] 分支 ${currentBranch} 提交未建立: ${(commitRes.stderr || commitRes.stdout || "").trim()}`);
        process.exitCode = 1;
        return;
      }
    }
    let featPushOk = true;
    if (remote) {
      featPushOk = pushBranchToRemote(cwd, remote, currentBranch);
    }
    if (!shouldAutoMerge) {
      console.log(`提示：已略過自動合併，請透過 PR 審核分支 ${currentBranch}。`);
      return;
    }
    const dirtyStatus = spawnSync("git", ["status", "--porcelain"], { cwd, encoding: "utf8" });
    const dirtyOutput = dirtyStatus.status === 0 ? (dirtyStatus.stdout || "").trim() : "";
    if (dirtyOutput) {
      console.warn(`[Git 警告] 工作區仍有未提交的變更，已略過自動合併至 ${mainBranch}：\n${dirtyOutput}`);
      return;
    }
    const checkoutRes = spawnSync("git", ["checkout", mainBranch], { cwd, encoding: "utf8" });
    if (checkoutRes.status !== 0) {
      console.error(`[Git 警告] 切換至主分支 ${mainBranch} 失敗: ${(checkoutRes.stderr || "").trim()}`);
      process.exitCode = 1;
      return;
    }
    if (remote) {
      spawnSync("git", ["pull", "--ff-only", remote, mainBranch], { cwd, encoding: "utf8" });
    }
    const preMergeShaRes = spawnSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" });
    const preMergeMainSha = preMergeShaRes.status === 0 ? (preMergeShaRes.stdout || "").trim() : null;
    const mergeRes = spawnSync("git", ["merge", currentBranch, "--no-edit"], { cwd, encoding: "utf8" });
    let mergedCleanly = mergeRes.status === 0;
    let autoResolvedIndex = false;
    if (!mergedCleanly) {
      const conflictedRes = spawnSync("git", ["diff", "--name-only", "--diff-filter=U"], { cwd, encoding: "utf8" });
      const conflictedFiles = conflictedRes.status === 0
        ? (conflictedRes.stdout || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
        : [];
      if (conflictedFiles.length > 0 && conflictedFiles.every((f) => derivedFiles.has(f))) {
        reindexProject({ quiet: true });
        spawnSync("git", ["add", "project/index.md"], { cwd, encoding: "utf8" });
        if (isExistingFile(path.join(cwd, "project", "refs.md"))) {
          spawnSync("git", ["add", "project/refs.md"], { cwd, encoding: "utf8" });
        }
        if (isExistingFile(path.join(cwd, "project", "master-schema.md"))) {
          spawnSync("git", ["add", "project/master-schema.md"], { cwd, encoding: "utf8" });
        }
        const depIdxRel = `project/${DEPRECATED_DIR_NAME}/index.md`;
        if (conflictedFiles.includes(depIdxRel) || isExistingFile(path.join(cwd, depIdxRel))) {
          spawnSync("git", ["add", "-A", "--", depIdxRel], { cwd, encoding: "utf8" });
        }
        const depRefsRel = `project/${DEPRECATED_DIR_NAME}/refs.md`;
        if (conflictedFiles.includes(depRefsRel) || isExistingFile(path.join(cwd, depRefsRel))) {
          spawnSync("git", ["add", "-A", "--", depRefsRel], { cwd, encoding: "utf8" });
        }
        if (conflictedFiles.includes("project/mindmap.puml") || isExistingFile(mindmapPumlAbs)) {
          if (isExistingFile(mindmapPumlAbs)) {
            fs.writeFileSync(mindmapPumlAbs, buildMindmapPlantUml(buildRiskMap(cwd)), "utf8");
          }
          spawnSync("git", ["add", "-A", "--", "project/mindmap.puml"], { cwd, encoding: "utf8" });
        }
        if (spawnSync("git", ["commit", "--no-edit"], { cwd, encoding: "utf8" }).status === 0) {
          mergedCleanly = true;
          autoResolvedIndex = true;
        }
      }
    }
    if (!mergedCleanly) {
      spawnSync("git", ["merge", "--abort"], { cwd, encoding: "utf8" });
      spawnSync("git", ["checkout", currentBranch], { cwd, encoding: "utf8" });
      console.error(`[Git 警告] 合併至 ${mainBranch} 發生衝突，已中止並切回 ${currentBranch}。`);
      process.exitCode = 1;
      return;
    }
    if (!autoResolvedIndex) {
      reindexProject({ quiet: true });
      const derivedToCheck = ["project/index.md"];
      if (isExistingFile(path.join(cwd, "project", "refs.md"))) {
        derivedToCheck.push("project/refs.md");
      }
      if (isExistingFile(path.join(cwd, "project", "master-schema.md"))) {
        derivedToCheck.push("project/master-schema.md");
      }
      const depIdxRel = `project/${DEPRECATED_DIR_NAME}/index.md`;
      if (isExistingFile(path.join(cwd, depIdxRel))) {
        derivedToCheck.push(depIdxRel);
      }
      const depRefsRel = `project/${DEPRECATED_DIR_NAME}/refs.md`;
      if (isExistingFile(path.join(cwd, depRefsRel))) {
        derivedToCheck.push(depRefsRel);
      }
      if (isExistingFile(mindmapPumlAbs)) {
        fs.writeFileSync(mindmapPumlAbs, buildMindmapPlantUml(buildRiskMap(cwd)), "utf8");
        derivedToCheck.push("project/mindmap.puml");
      }
      const statusRes = spawnSync("git", ["status", "--porcelain", ...derivedToCheck], { cwd, encoding: "utf8" });
      if (statusRes.stdout && statusRes.stdout.trim()) {
        spawnSync("git", ["add", ...derivedToCheck], { cwd, encoding: "utf8" });
        const indexCommitRes = spawnSync(
          "git",
          ["commit", "-m", "chore: refresh indexes after lifecycle change"],
          { cwd, encoding: "utf8" }
        );
        if (indexCommitRes.status !== 0) {
          const errMsg = (indexCommitRes.stderr || indexCommitRes.stdout || "").trim();
          console.error(
            `[Git 錯誤] 主分支 ${mainBranch} 更新索引提交失敗${errMsg ? `: ${errMsg}` : "。"}已退回並保留分支 ${currentBranch}。`
          );
          if (preMergeMainSha) {
            spawnSync("git", ["reset", "--hard", preMergeMainSha], { cwd, encoding: "utf8" });
          }
          spawnSync("git", ["checkout", currentBranch], { cwd, encoding: "utf8" });
          process.exitCode = 1;
          return;
        }
      }
    }
    let mainPushOk = true;
    if (remote) {
      mainPushOk = pushBranchToRemote(cwd, remote, mainBranch);
    }
    if (remote && !mainPushOk) {
      if (preMergeMainSha) {
        spawnSync("git", ["reset", "--hard", preMergeMainSha], { cwd, encoding: "utf8" });
      }
      spawnSync("git", ["checkout", currentBranch], { cwd, encoding: "utf8" });
      console.warn(
        featPushOk
          ? `[Git 保護退回] 推送主分支 ${mainBranch} 至 ${remote} 失敗，已退回本機 ${mainBranch} 並保留分支 ${currentBranch}。`
          : `[Git 網路/權限退回] 推送失敗，已退回並保留本機分支 ${currentBranch}。`
      );
      return;
    }
    if (!keepBranch) {
      deleteFeatureBranch(cwd, currentBranch, remote);
    }
    console.log(`${summaryLabel}（已合併回主分支 ${mainBranch}${remote ? ` 並推送至 ${remote}` : ""}）`);
  }
}

function deprecateReq(args = []) {
  const rawTargetInput =
    getOption(args, "--id") ||
    getOption(args, "--name") ||
    getPositionalArgs(args, ["--id", "--name", "--reason", "--superseded-by"])[0];
  const rawTarget = rawTargetInput
    ? String(rawTargetInput).trim().replace(/\\/g, "/").replace(/^project\/(?:_deprecated\/)?/i, "").replace(/\/+$/, "")
    : "";
  const reason = getOption(args, "--reason") || "";
  const rawSuperseded = getOption(args, "--superseded-by");
  const supersededBy = rawSuperseded ? resolveReqIdOrFail(rawSuperseded) : "";
  if (rawSuperseded && !supersededBy) return;

  if (!rawTarget) {
    fail("Usage: sa-spec deprecate --id REQ-001 [--reason \"...\"] [--superseded-by REQ-002] [--force] [--auto-merge | --pr | --no-merge] [--keep-branch]");
    return;
  }

  const projectDir = path.join(cwd, "project");
  if (!isExistingDir(projectDir)) {
    fail("project/ 目錄不存在。");
    return;
  }

  // Reject unfinalized local drafts immediately before touching Git branches
  const preSlug = slugify(rawTarget);
  const preDraftDir = preSlug ? path.join(projectDir, preSlug) : null;
  if (
    parseReqIdNum(rawTarget) === null &&
    preDraftDir &&
    isExistingDir(preDraftDir) &&
    isDraftSpecDir(preDraftDir, preSlug)
  ) {
    fail(
      `錯誤: 草稿需求 "project/${preSlug}" 尚未完成定號，不可移入 ${DEPRECATED_DIR_NAME}/；若確定放棄此草稿，請直接刪除草稿目錄與 feature 分支。`
    );
    return;
  }

  const branchTokenMatch = rawTarget.match(/^(?:REQ-(\d+)(?:-|$)|(\d+)$)/i);
  const branchTokenDigits = branchTokenMatch ? branchTokenMatch[1] || branchTokenMatch[2] : "";
  const branchToken = branchTokenDigits
    ? `REQ-${String(parseInt(branchTokenDigits, 10)).padStart(Math.max(3, branchTokenDigits.length), "0")}`
    : preSlug || "target";

  let gitInfo = null;
  if (!args.includes("--no-branch") && isGitWorkingTree(cwd)) {
    gitInfo = checkoutAnchoredFeatureBranch(`feat/deprecate-${branchToken}`, { pushOnCreate: false });
    if (!gitInfo) return;
  }

  const { matched, error } = findReqDirInParent(projectDir, rawTarget);
  if (error) {
    rollbackEmptyLifecycleBranch(gitInfo);
    fail(error);
    return;
  }
  if (!matched) {
    const slug = slugify(rawTarget);
    const draftDir = slug ? path.join(projectDir, slug) : null;
    rollbackEmptyLifecycleBranch(gitInfo);
    if (draftDir && isExistingDir(draftDir) && isDraftSpecDir(draftDir, slug)) {
      fail(
        `錯誤: 草稿需求 "project/${slug}" 尚未完成定號，不可移入 ${DEPRECATED_DIR_NAME}/；若確定放棄此草稿，請直接刪除草稿目錄與 feature 分支。`
      );
      return;
    }
    fail(`找不到可棄用的已定號需求目錄: "${rawTarget}"（僅支援已歸檔之 project/REQ-*）。`);
    return;
  }

  const reqDirName = matched.name;
  const reqId = (reqDirName.match(/^(REQ-\d+)/i) || ["", reqDirName])[1].toUpperCase();
  const slugPart = reqDirName.replace(/^REQ-\d+-?/i, "");
  const force = args.includes("--force");

  if (supersededBy && supersededBy === reqId) {
    rollbackEmptyLifecycleBranch(gitInfo);
    fail(`錯誤: ${reqId} 不可將自己設為替代需求 (--superseded-by)。`);
    return;
  }

  const riskMap = buildRiskMap(cwd);
  const blast = queryFocusBlastRadius(riskMap, reqDirName);
  if (blast && blast.directAffected.length > 0 && !force) {
    rollbackEmptyLifecycleBranch(gitInfo);
    fail(
      `無法棄用 ${reqDirName}：仍有 ${blast.directAffected.length} 個現行需求直接依賴此需求（${blast.directAffected.join(", ")}）。\n` +
        `請先修訂依賴方（例如轉移共用資料表定義或移除引用），或於確認一併下線後加上 --force 執行。`
    );
    return;
  }

  const reqAbsDir = path.join(projectDir, reqDirName);
  const deprecatedRoot = path.join(projectDir, DEPRECATED_DIR_NAME);
  if (fs.existsSync(deprecatedRoot) && !isExistingDir(deprecatedRoot)) {
    rollbackEmptyLifecycleBranch(gitInfo);
    fail(`備份目標路徑已存在且為檔案而非目錄: project/${DEPRECATED_DIR_NAME}`);
    return;
  }
  const targetAbsDir = path.join(deprecatedRoot, reqDirName);
  const targetReqNum = parseReqIdNum(reqDirName);
  const depNumericCollision =
    targetReqNum !== null && isExistingDir(deprecatedRoot)
      ? fs
          .readdirSync(deprecatedRoot, { withFileTypes: true })
          .find((e) => e.isDirectory() && parseReqIdNum(e.name) === targetReqNum)
      : null;
  if (fs.existsSync(targetAbsDir) || depNumericCollision) {
    rollbackEmptyLifecycleBranch(gitInfo);
    const conflictName = depNumericCollision ? depNumericCollision.name : reqDirName;
    fail(`備份目標目錄或相同編號已存在: project/${DEPRECATED_DIR_NAME}/${conflictName}`);
    return;
  }

  const langConfig = detectProjectLanguage(cwd);
  const t = getLangStrings(langConfig.code);
  const anyStatusRe =
    /^([-*]\s*\*{0,2}(?:狀態|状态|ステータス|상태|Status)\*{0,2}[：:]\*{0,2}\s*`?)([^`\r\n*]+?)(`?\*{0,2})\s*$/im;
  replaceStatusInFiles(reqAbsDir, ["srs.md", "handoff.md", "db-schema.md"], anyStatusRe, t.deprecated);

  const reqRiskInfo = blast && blast.requirement ? blast.requirement : { apis: [], tables: [] };
  const hasUi = isExistingFile(path.join(reqAbsDir, "uml", "wireframe.puml"));
  const handoffAbs = path.join(reqAbsDir, "handoff.md");
  if (isExistingFile(handoffAbs)) {
    const cleanedHandoff = stripDeprecatedHandoffSection(fs.readFileSync(handoffAbs, "utf8")).trimEnd();
    const depSection = buildDeprecatedHandoffSection(langConfig.code, {
      reqId,
      reqDirName,
      reason,
      supersededBy,
      apis: reqRiskInfo.apis || [],
      tables: reqRiskInfo.tables || [],
      hasUi,
      date: formatLocalDate()
    });
    fs.writeFileSync(handoffAbs, `${cleanedHandoff}\n\n${depSection}\n`, "utf8");
  }

  const histSummary = [reason || t.deprecateChangeType, supersededBy ? `Superseded by ${supersededBy}` : ""]
    .filter(Boolean)
    .join(" — ");
  const depVer = appendLifecycleHistoryRow(path.join(reqAbsDir, "history.md"), {
    changeType: t.deprecateChangeType,
    summary: histSummary,
    status: t.deprecated
  });
  if (depVer) {
    syncSrsHeaderVersion(path.join(reqAbsDir, "srs.md"), depVer);
  }

  fs.mkdirSync(deprecatedRoot, { recursive: true });
  fs.renameSync(reqAbsDir, targetAbsDir);

  reindexProject({ quiet: true });
  const mindmapPumlAbs = path.join(cwd, "project", "mindmap.puml");
  if (isExistingFile(mindmapPumlAbs)) {
    fs.writeFileSync(mindmapPumlAbs, buildMindmapPlantUml(buildRiskMap(cwd)), "utf8");
  }

  console.log(`\n已棄用並備份需求：project/${reqDirName} -> project/${DEPRECATED_DIR_NAME}/${reqDirName}（保留編號 ${reqId}）`);

  if (gitInfo && gitInfo.activeBranch && gitInfo.mainBranch) {
    commitAndAutoMergeLifecycleBranch({
      args,
      currentBranch: gitInfo.activeBranch,
      mainBranch: gitInfo.mainBranch,
      remote: gitInfo.remote,
      commitMessage: `docs(${reqId}): deprecate ${slugPart || reqId} - 棄用備份歸檔`,
      stagePathsFn: () => {
        const toAdd = [
          path.posix.join("project", DEPRECATED_DIR_NAME, reqDirName),
          path.posix.join("project", DEPRECATED_DIR_NAME, "index.md"),
          path.posix.join("project", DEPRECATED_DIR_NAME, "refs.md"),
          "project/index.md",
          "project/refs.md",
          "project/master-schema.md"
        ];
        if (isExistingFile(mindmapPumlAbs)) toAdd.push("project/mindmap.puml");
        spawnSync("git", ["add", "-A", "--", ...toAdd], { cwd, encoding: "utf8" });
        const trackedOld = spawnSync("git", ["ls-files", "--", path.posix.join("project", reqDirName)], {
          cwd,
          encoding: "utf8"
        });
        if (trackedOld.status === 0 && (trackedOld.stdout || "").trim()) {
          spawnSync("git", ["add", "-u", "--", path.posix.join("project", reqDirName)], { cwd, encoding: "utf8" });
        }
      },
      summaryLabel: `已完成 ${reqId} 棄用備份歸檔`
    });
  }
}

function restoreReq(args = []) {
  const rawTargetInput =
    getOption(args, "--id") ||
    getOption(args, "--name") ||
    getPositionalArgs(args, ["--id", "--name", "--reason"])[0];
  const rawTarget = rawTargetInput
    ? String(rawTargetInput).trim().replace(/\\/g, "/").replace(/^project\/(?:_deprecated\/)?/i, "").replace(/\/+$/, "")
    : "";
  const reason = getOption(args, "--reason") || "";
  if (!rawTarget) {
    fail("Usage: sa-spec restore --id REQ-001 [--reason \"...\"] [--auto-merge | --pr | --no-merge] [--keep-branch]");
    return;
  }

  const branchTokenMatch = rawTarget.match(/^(?:REQ-(\d+)(?:-|$)|(\d+)$)/i);
  const branchTokenDigits = branchTokenMatch ? branchTokenMatch[1] || branchTokenMatch[2] : "";
  const branchToken = branchTokenDigits
    ? `REQ-${String(parseInt(branchTokenDigits, 10)).padStart(Math.max(3, branchTokenDigits.length), "0")}`
    : slugify(rawTarget) || "target";

  let gitInfo = null;
  if (!args.includes("--no-branch") && isGitWorkingTree(cwd)) {
    gitInfo = checkoutAnchoredFeatureBranch(`feat/restore-${branchToken}`, { pushOnCreate: false });
    if (!gitInfo) return;
  }

  const projectDir = path.join(cwd, "project");
  const deprecatedRoot = path.join(projectDir, DEPRECATED_DIR_NAME);
  if (!isExistingDir(deprecatedRoot)) {
    rollbackEmptyLifecycleBranch(gitInfo);
    fail(`找不到備份目錄 project/${DEPRECATED_DIR_NAME}/。`);
    return;
  }

  const { matched, error } = findReqDirInParent(deprecatedRoot, rawTarget);
  if (error) {
    rollbackEmptyLifecycleBranch(gitInfo);
    fail(error);
    return;
  }
  if (!matched) {
    rollbackEmptyLifecycleBranch(gitInfo);
    fail(`在 project/${DEPRECATED_DIR_NAME}/ 中找不到可還原的需求: "${rawTarget}"。`);
    return;
  }

  const reqDirName = matched.name;
  const reqId = (reqDirName.match(/^(REQ-\d+)/i) || ["", reqDirName])[1].toUpperCase();
  const slugPart = reqDirName.replace(/^REQ-\d+-?/i, "");
  const activeTargetDir = path.join(projectDir, reqDirName);
  const activeReqNum = parseReqIdNum(reqDirName);
  const activeNumericCollision =
    activeReqNum !== null && isExistingDir(projectDir)
      ? fs
          .readdirSync(projectDir, { withFileTypes: true })
          .find((e) => e.isDirectory() && parseReqIdNum(e.name) === activeReqNum)
      : null;
  if (fs.existsSync(activeTargetDir) || activeNumericCollision) {
    rollbackEmptyLifecycleBranch(gitInfo);
    const conflictName = activeNumericCollision ? activeNumericCollision.name : reqDirName;
    fail(`現行目錄已存在同路徑或相同編號需求，無法還原: project/${conflictName}`);
    return;
  }

  const depAbsDir = path.join(deprecatedRoot, reqDirName);

  const langConfig = detectProjectLanguage(cwd);
  const t = getLangStrings(langConfig.code);
  const restoreStatusRe =
    /^([-*]\s*\*{0,2}(?:狀態|状态|ステータス|상태|Status)\*{0,2}[：:]\*{0,2}\s*`?)([^`\r\n*]+?)(`?\*{0,2})\s*$/im;
  replaceStatusInFiles(depAbsDir, ["srs.md", "handoff.md", "db-schema.md"], restoreStatusRe, t.pending);

  const handoffAbs = path.join(depAbsDir, "handoff.md");
  if (isExistingFile(handoffAbs)) {
    const restoredHandoff = stripDeprecatedHandoffSection(fs.readFileSync(handoffAbs, "utf8")).trimEnd();
    fs.writeFileSync(handoffAbs, `${restoredHandoff}\n`, "utf8");
  }

  const restoreVer = appendLifecycleHistoryRow(path.join(depAbsDir, "history.md"), {
    changeType: t.restoreChangeType,
    summary: reason || t.restoreChangeType,
    status: t.pending
  });
  if (restoreVer) {
    syncSrsHeaderVersion(path.join(depAbsDir, "srs.md"), restoreVer);
  }

  fs.renameSync(depAbsDir, activeTargetDir);
  reindexProject({ quiet: true });
  const mindmapPumlAbs = path.join(cwd, "project", "mindmap.puml");
  if (isExistingFile(mindmapPumlAbs)) {
    fs.writeFileSync(mindmapPumlAbs, buildMindmapPlantUml(buildRiskMap(cwd)), "utf8");
  }

  console.log(`\n已還原需求：project/${DEPRECATED_DIR_NAME}/${reqDirName} -> project/${reqDirName}（狀態重設為「${t.pending}」）`);

  if (gitInfo && gitInfo.activeBranch && gitInfo.mainBranch) {
    commitAndAutoMergeLifecycleBranch({
      args,
      currentBranch: gitInfo.activeBranch,
      mainBranch: gitInfo.mainBranch,
      remote: gitInfo.remote,
      commitMessage: `docs(${reqId}): restore ${slugPart || reqId} - 恢復啟用需求`,
      stagePathsFn: () => {
        const toAdd = [
          path.posix.join("project", reqDirName),
          path.posix.join("project", DEPRECATED_DIR_NAME, "index.md"),
          path.posix.join("project", DEPRECATED_DIR_NAME, "refs.md"),
          "project/index.md",
          "project/refs.md",
          "project/master-schema.md"
        ];
        if (isExistingFile(mindmapPumlAbs)) toAdd.push("project/mindmap.puml");
        spawnSync("git", ["add", "-A", "--", ...toAdd], { cwd, encoding: "utf8" });
        const trackedOld = spawnSync(
          "git",
          ["ls-files", "--", path.posix.join("project", DEPRECATED_DIR_NAME, reqDirName)],
          { cwd, encoding: "utf8" }
        );
        if (trackedOld.status === 0 && (trackedOld.stdout || "").trim()) {
          spawnSync("git", ["add", "-u", "--", path.posix.join("project", DEPRECATED_DIR_NAME, reqDirName)], {
            cwd,
            encoding: "utf8"
          });
        }
      },
      summaryLabel: `已完成 ${reqId} 還原並重設為 ${t.pending}`
    });
  }
}

function buildPagesWorkflowContent(provider, mainBranchName = "main") {
  const branch = mainBranchName || "main";
  const safeBranch = JSON.stringify(branch);
  if (provider === "github") {
    return [
      "name: Deploy sa-spec Pages",
      "",
      "on:",
      "  push:",
      `    branches: [${safeBranch}]`,
      "  workflow_dispatch:",
      "",
      "permissions:",
      "  contents: read",
      "  pages: write",
      "  id-token: write",
      "",
      "concurrency:",
      '  group: "pages"',
      "  cancel-in-progress: false",
      "",
      "jobs:",
      "  build:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - uses: actions/checkout@v4",
      "      - uses: actions/setup-node@v4",
      "        with:",
      "          node-version: 20",
      "      - name: Install PlantUML for offline SVG rendering",
      "        run: sudo apt-get update && sudo apt-get install -y plantuml graphviz fonts-noto-cjk",
      "      - name: Export static sa-spec Studio",
      "        run: npx --yes @loviusc/sa-spec ui --export _site",
      "      - uses: actions/configure-pages@v5",
      "      - uses: actions/upload-pages-artifact@v3",
      "        with:",
      "          path: _site",
      "  deploy:",
      "    environment:",
      "      name: github-pages",
      "      url: ${{ steps.deployment.outputs.page_url }}",
      "    runs-on: ubuntu-latest",
      "    needs: build",
      "    steps:",
      "      - name: Deploy to GitHub Pages",
      "        id: deployment",
      "        uses: actions/deploy-pages@v4",
      ""
    ].join("\n");
  }
  if (provider === "gitlab") {
    return [
      "pages:",
      "  image: node:20-alpine",
      "  before_script:",
      "    - apk add --no-cache plantuml graphviz font-noto-cjk",
      "  script:",
      "    - npx --yes @loviusc/sa-spec ui --export public",
      "  artifacts:",
      "    paths:",
      "      - public",
      "  rules:",
      `    - if: $CI_COMMIT_BRANCH == ${safeBranch}`,
      ""
    ].join("\n");
  }
  if (provider === "bitbucket") {
    return [
      "# Note: Bitbucket Cloud static hosting requires pushing dist/ to your <workspace>.bitbucket.io repository.",
      "pipelines:",
      "  branches:",
      `    ${safeBranch}:`,
      "      - step:",
      "          name: Build sa-spec Pages",
      "          image: node:20-alpine",
      "          script:",
      "            - apk add --no-cache plantuml graphviz font-noto-cjk",
      "            - npx --yes @loviusc/sa-spec ui --export dist",
      "          artifacts:",
      "            - dist/**",
      ""
    ].join("\n");
  }
  return "";
}

function applyPagesDeployConfig(provider, mainBranchName = "main") {
  const touched = [];
  const systemSpecAbs = path.join(cwd, "project", "system-spec.md");
  if (isExistingFile(systemSpecAbs)) {
    const langCode = detectProjectLanguage(cwd).code;
    const prev = fs.readFileSync(systemSpecAbs, "utf8");
    const next = stampPagesDeployInContent(prev, provider, langCode);
    if (next !== prev) {
      fs.writeFileSync(systemSpecAbs, next, "utf8");
      touched.push("project/system-spec.md");
    }
  }
  const ghRel = path.posix.join(".github", "workflows", "sa-spec-pages.yml");
  const ghAbs = path.join(cwd, ".github", "workflows", "sa-spec-pages.yml");
  if (provider === "github") {
    if (!fs.existsSync(ghAbs)) {
      fs.mkdirSync(path.dirname(ghAbs), { recursive: true });
      fs.writeFileSync(ghAbs, buildPagesWorkflowContent("github", mainBranchName), "utf8");
      touched.push(ghRel);
      console.log(`已建立 GitHub Pages 自動部署工作流: ${ghRel}`);
    } else {
      console.log(`提示: ${ghRel} 已存在，未覆寫。`);
    }
  } else if (provider === "gitlab") {
    const abs = path.join(cwd, ".gitlab-ci.yml");
    if (!fs.existsSync(abs)) {
      fs.writeFileSync(abs, buildPagesWorkflowContent("gitlab", mainBranchName), "utf8");
      touched.push(".gitlab-ci.yml");
      console.log("已建立 GitLab Pages CI 設定: .gitlab-ci.yml");
    } else {
      console.log("提示: .gitlab-ci.yml 已存在，未覆寫；請自行加入 pages job（npx --yes @loviusc/sa-spec ui --export public）。");
    }
  } else if (provider === "bitbucket") {
    const abs = path.join(cwd, "bitbucket-pipelines.yml");
    if (!fs.existsSync(abs)) {
      fs.writeFileSync(abs, buildPagesWorkflowContent("bitbucket", mainBranchName), "utf8");
      touched.push("bitbucket-pipelines.yml");
      console.log("已建立 Bitbucket Pipelines 設定: bitbucket-pipelines.yml（請依檔頭註解搭配 <workspace>.bitbucket.io 發布靜態頁）。");
    } else {
      console.log("提示: bitbucket-pipelines.yml 已存在，未覆寫；請自行加入 npx --yes @loviusc/sa-spec ui --export dist 步驟。");
    }
  } else if (provider === "none") {
    if (isExistingFile(ghAbs)) {
      const ghContent = fs.readFileSync(ghAbs, "utf8");
      if (ghContent.includes("Deploy sa-spec Pages")) {
        fs.unlinkSync(ghAbs);
        touched.push(ghRel);
        console.log(`已移除原自動建立的 GitHub Pages 工作流: ${ghRel}`);
      } else {
        console.log(`提醒: 偵測到自訂 ${ghRel}，請手動確認是否需要停用。`);
      }
    }
    for (const ciFile of [".gitlab-ci.yml", "bitbucket-pipelines.yml"]) {
      const ciAbs = path.join(cwd, ciFile);
      if (isExistingFile(ciAbs) && fs.readFileSync(ciAbs, "utf8").includes("sa-spec ui --export")) {
        console.log(`提醒: ${ciFile} 內仍包含 sa-spec ui --export 步驟，若要完全停止部署請手動移除。`);
      }
    }
  }
  return touched;
}

function runPagesCommand(args = []) {
  const provider = String(getOption(args, "--provider") || "").trim().toLowerCase();
  const systemSpecAbs = path.join(cwd, "project", "system-spec.md");
  if (!provider) {
    const current = isExistingFile(systemSpecAbs)
      ? extractPagesDeploy(fs.readFileSync(systemSpecAbs, "utf8"))
      : "unset";
    console.log(`目前 Pages 自動部署設定: ${current}`);
    console.log("用法: sa-spec pages --provider <github|gitlab|bitbucket|none>");
    return;
  }
  if (!["github", "gitlab", "bitbucket", "none"].includes(provider)) {
    fail(`不支援的 provider: "${provider}"（僅支援 github、gitlab、bitbucket、none）`);
    return;
  }
  if (!isExistingFile(systemSpecAbs)) {
    fail("找不到 project/system-spec.md，請先執行 sa-spec init 初始化專案後再設定 Pages 自動部署。");
    return;
  }
  const mainBranch = isGitWorkingTree(cwd) ? (detectMainBranch(cwd) || "main") : "main";
  const touched = applyPagesDeployConfig(provider, mainBranch);
  console.log(`已記錄 Pages 自動部署設定為: ${provider}${touched.length ? `（更新檔案: ${touched.join(", ")}）` : ""}`);
}

function showHelp() {
  console.log(`sa-spec

Usage:
  sa-spec init [--full] [--hooks] [--lang zh-TW|en|zh-CN|ja|ko]
  sa-spec new [--id REQ-001] --name login [--slug login] [--branch] [--no-ui]
  sa-spec revise --id REQ-001 [--no-branch]
  sa-spec finalize --name <login|REQ-001> [--slug login] [--auto-merge | --pr | --no-merge] [--keep-branch] [--skip-check] [--pages github|gitlab|bitbucket|none]
  sa-spec deprecate --id REQ-001 [--reason "..."] [--superseded-by REQ-002] [--force] [--auto-merge | --pr | --no-merge] [--keep-branch]
  sa-spec restore --id REQ-001 [--reason "..."] [--auto-merge | --pr | --no-merge] [--keep-branch]
  sa-spec instructions [init|propose|analyze|commit|deprecate|restore|pdf|map] [--with-rules] [--json]
  sa-spec rules [name|all] [--list] [--json]
  sa-spec templates [name] [--lang <code>] [--list] [--json]
  sa-spec template <system-spec|req> [options]
  sa-spec pdf <file.md|REQ-001|name> [--split] [--html] [--output out.pdf] [--browser <path>] [--online-uml | --no-uml-render]
  sa-spec pdf --all [--split] [--html] [--browser <path>] [--online-uml | --no-uml-render]
  sa-spec impact [--json]
  sa-spec map [--focus <REQ-001|table|api>] [--puml] [--html] [--output <path>] [--json]
  sa-spec ui [--port 4310] [--no-open] [--export [dir]] [--online-uml]
  sa-spec pages [--provider github|gitlab|bitbucket|none]
  sa-spec hooks [install|remove|status] [--force]
  sa-spec reindex
  sa-spec check [--strict] [--json] [--allow-multi-req]
  sa-spec doctor
  sa-spec status
  sa-spec upgrade [--dry-run] [--keep-legacy]
  sa-spec update [--dry-run] [--keep-legacy]
  sa-spec --version
`);
}

function showVersion() {
  console.log(getPackageVersion());
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

main();
