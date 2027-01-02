const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync, execFileSync } = require("child_process");
const { encodePlantUml, buildHtmlDocument, buildMergedRequirementMarkdown } = require("../src/pdf");
const {
  normalizeLangKey,
  parseIndexRows,
  formatLocalDate,
  detectProjectLanguage,
  extractStatusFromContent,
  extractSpecVersion,
  extractMergeStrategy,
  extractSrsMetadata
} = require("../src/i18n");
const { getPositionalArgs } = require("../src/instructions");

const ROOT_DIR = path.resolve(__dirname, "..");
const CLI_PATH = path.join(ROOT_DIR, "bin", "sa-spec.js");
const TEMPLATES_DIR = path.join(ROOT_DIR, "templates");
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8")).version;

function makeTempDir(prefix = "sa-spec-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runCli(cwd, args = [], extraEnv = {}) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, SA_SPEC_NO_UML_NET: "1", SA_SPEC_NO_UI_REGISTER: "1", ...extraEnv }
  });
}

test("#1 rejects pure CJK requirement name without --slug and succeeds with --slug", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  let res = runCli(dir, ["init"]);
  assert.equal(res.status, 0, res.stderr);

  const bad = runCli(dir, ["new", "--name", "購物車"]);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /--slug/);
  assert.equal(fs.existsSync(path.join(dir, "project", "srs.md")), false);

  const good = runCli(dir, ["new", "--name", "購物車", "--slug", "shopping-cart"]);
  assert.equal(good.status, 0, good.stderr);
  assert.equal(fs.existsSync(path.join(dir, "project", "shopping-cart", "srs.md")), true);

  const fin = runCli(dir, ["finalize", "--name", "購物車", "--slug", "shopping-cart"]);
  assert.equal(fin.status, 0, fin.stderr);
  assert.equal(fs.existsSync(path.join(dir, "project", "REQ-001-shopping-cart", "srs.md")), true);
});

test("#2 & #3 & #10 English init creates localized files, stamps version, uses concise readme, and parses English status/index", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const initRes = runCli(dir, ["init", "--lang", "en"]);
  assert.equal(initRes.status, 0, initRes.stderr);

  const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /Specification Loading/);

  const spec = fs.readFileSync(path.join(dir, "project", "system-spec.md"), "utf8");
  assert.match(spec, /Language:\s*English \(en\)/);
  assert.match(spec, new RegExp(`Spec Version:\\s*${PKG_VERSION.replace(/\./g, "\\.")}`));
  assert.doesNotMatch(spec, /：/, "English system-spec.md must not use full-width colons");

  const workspaceReadme = fs.readFileSync(path.join(dir, "readme.md"), "utf8");
  assert.ok(workspaceReadme.length < 2000, "workspace readme should be concise, not 37KB package README");
  assert.match(workspaceReadme, /System Analysis Specification Workspace/);

  const newRes = runCli(dir, ["new", "--id", "REQ-001", "--name", "auth"]);
  assert.equal(newRes.status, 0, newRes.stderr);

  const srs = fs.readFileSync(path.join(dir, "project", "REQ-001-auth", "srs.md"), "utf8");
  assert.match(srs, /- Status:\s*Pending/);

  const statusRes = runCli(dir, ["status"]);
  assert.equal(statusRes.status, 0, statusRes.stderr);
  assert.match(statusRes.stdout, /系統規格書狀態: Draft/);
  assert.match(statusRes.stdout, /需求總數: 1/);
  assert.doesNotMatch(statusRes.stdout, /ID Title/);

  const reindexRes = runCli(dir, ["reindex"]);
  assert.equal(reindexRes.status, 0, reindexRes.stderr);
  const indexAfter = fs.readFileSync(path.join(dir, "project", "index.md"), "utf8");
  assert.match(indexAfter, /\| ID \| Title \| Description \| Status \|/);
});

test("#3 & #7 check detects version mismatch, multi-diagram puml, leftover {{REQ_ID}}, and missing handoff sections", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runCli(dir, ["init", "--lang", "en"]).status, 0);
  assert.equal(runCli(dir, ["new", "--id", "REQ-001", "--name", "login"]).status, 0);

  // Clean project should pass without warnings
  const cleanCheck = runCli(dir, ["check"]);
  assert.equal(cleanCheck.status, 0);
  assert.match(cleanCheck.stdout, new RegExp(`規範版本: OK \\(${PKG_VERSION.replace(/\./g, "\\.")}\\)`));
  assert.match(cleanCheck.stdout, /需求內容檢查: OK \(1 個已歸檔需求\)/);

  // Introduce version mismatch alone first -> pass in normal mode, fail in --strict mode
  const specPath = path.join(dir, "project", "system-spec.md");
  fs.writeFileSync(specPath, fs.readFileSync(specPath, "utf8").replace(PKG_VERSION, "0.2.5"), "utf8");

  const mismatchCheck = runCli(dir, ["check"]);
  assert.equal(mismatchCheck.status, 0);
  assert.match(mismatchCheck.stdout, /規範版本: WARNING/);

  const strictCheck = runCli(dir, ["check", "--strict"]);
  assert.equal(strictCheck.status, 1);

  // Introduce multi-diagram puml + leftover placeholder + broken handoff -> non-zero exit code
  const reqDir = path.join(dir, "project", "REQ-001-login");
  fs.writeFileSync(
    path.join(reqDir, "uml", "sequence.puml"),
    "@startuml\nA -> B\n@enduml\n@startuml\nC -> D\n@enduml\n",
    "utf8"
  );
  fs.writeFileSync(path.join(reqDir, "srs.md"), "# {{REQ_ID}} broken\n", "utf8");
  fs.writeFileSync(path.join(reqDir, "handoff.md"), "# Empty handoff\n", "utf8");

  const dirtyCheck = runCli(dir, ["check"]);
  assert.equal(dirtyCheck.status, 1);
  assert.match(dirtyCheck.stdout, /規範版本: WARNING/);
  assert.match(dirtyCheck.stdout, /違反單檔單圖原則/);
  assert.match(dirtyCheck.stdout, /\{\{REQ_ID\}\}/);
  assert.match(dirtyCheck.stdout, /handoff\.md 缺少 API/);
});

test("#5 & #6 finalize respects --pr / --no-merge and guards against concurrent remote ID collision", (t) => {
  const remoteDir = makeTempDir("sa-spec-remote-");
  const workA = makeTempDir("sa-spec-a-");
  const workB = makeTempDir("sa-spec-b-");
  t.after(() => {
    fs.rmSync(remoteDir, { recursive: true, force: true });
    fs.rmSync(workA, { recursive: true, force: true });
    fs.rmSync(workB, { recursive: true, force: true });
  });

  execFileSync("git", ["init", "--bare", remoteDir]);
  execFileSync("git", ["init", "-b", "master"], { cwd: workA });
  execFileSync("git", ["config", "user.email", "a@example.com"], { cwd: workA });
  execFileSync("git", ["config", "user.name", "User A"], { cwd: workA });

  assert.equal(runCli(workA, ["init"]).status, 0);
  execFileSync("git", ["remote", "add", "origin", remoteDir], { cwd: workA });
  execFileSync("git", ["add", "."], { cwd: workA });
  execFileSync("git", ["commit", "-m", "init"], { cwd: workA });
  execFileSync("git", ["push", "-u", "origin", "master"], { cwd: workA });

  // Clone to B before A finalizes REQ-001
  execFileSync("git", ["clone", remoteDir, workB]);
  execFileSync("git", ["config", "user.email", "b@example.com"], { cwd: workB });
  execFileSync("git", ["config", "user.name", "User B"], { cwd: workB });

  // A creates feat/auth and finalizes with --pr (no merge into master)
  assert.equal(runCli(workA, ["new", "--name", "auth", "--branch"]).status, 0);
  const finPr = runCli(workA, ["finalize", "--name", "auth", "--pr"]);
  assert.equal(finPr.status, 0, finPr.stderr);
  assert.match(finPr.stdout, /已略過自動合併/);
  assert.equal(fs.existsSync(path.join(workA, "project", "REQ-001-auth")), true);
  const branchA = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workA, encoding: "utf8" }).trim();
  assert.equal(branchA, "feat/auth");

  // B creates feat/pay and finalizes with --auto-merge -> scans origin/feat/auth, reserves REQ-002-pay without colliding!
  assert.equal(runCli(workB, ["new", "--name", "pay", "--branch"]).status, 0);
  const finB = runCli(workB, ["finalize", "--name", "pay", "--auto-merge"]);
  assert.equal(finB.status, 0, finB.stderr);
  assert.equal(fs.existsSync(path.join(workB, "project", "REQ-002-pay")), true);

  // Now A finalizes auth with --auto-merge -> sees origin/master REQ-002-pay, assigns REQ-003-auth and merges cleanly!
  execFileSync("git", ["checkout", "feat/auth"], { cwd: workA });
  const finA2 = runCli(workA, ["finalize", "--name", "auth", "--auto-merge"]);
  assert.equal(finA2.status, 0, finA2.stderr);
  assert.equal(fs.existsSync(path.join(workA, "project", "REQ-003-auth")), true);
  assert.equal(fs.existsSync(path.join(workA, "project", "REQ-002-pay")), true);
  assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd: workA, encoding: "utf8" }).trim(), "");
});

test("#8 upgrade removes legacy managed skills/rules, preserves custom files & claude-mem-context, and protects source repo", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runCli(dir, ["init", "--lang", "ja"]).status, 0);
  fs.cpSync(path.join(TEMPLATES_DIR, "skills"), path.join(dir, "skills"), { recursive: true });
  fs.cpSync(path.join(TEMPLATES_DIR, "rules"), path.join(dir, "rules"), { recursive: true });
  fs.writeFileSync(path.join(dir, "rules", "custom-company.md"), "# Keep me\n", "utf8");
  fs.writeFileSync(
    path.join(dir, "AGENTS.md"),
    "# Legacy\n<claude-mem-context>\nimportant memory\n</claude-mem-context>\n",
    "utf8"
  );

  const dryRes = runCli(dir, ["upgrade", "--dry-run"]);
  assert.equal(dryRes.status, 0);
  assert.match(dryRes.stdout, /WOULD REMOVE skills\/system-analysis\/SKILL\.md/);
  assert.equal(fs.existsSync(path.join(dir, "skills", "system-analysis", "SKILL.md")), true);

  const upgRes = runCli(dir, ["update"]);
  assert.equal(upgRes.status, 0);
  assert.match(upgRes.stdout, /REMOVED skills\//);
  assert.match(upgRes.stdout, /WARNING rules\/custom-company\.md/);
  assert.equal(fs.existsSync(path.join(dir, "skills")), false);
  assert.equal(fs.existsSync(path.join(dir, "rules", "spec.md")), false);
  assert.equal(fs.existsSync(path.join(dir, "rules", "custom-company.md")), true);

  const agentsAfter = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agentsAfter, /important memory/);
  assert.match(agentsAfter, /sa-spec instructions/);

  // Source repo protection & single-source templates check
  const srcDry = runCli(ROOT_DIR, ["upgrade", "--dry-run"]);
  assert.equal(srcDry.status, 0);
  assert.match(srcDry.stdout, /套件開發主目錄/);
  assert.equal(fs.existsSync(path.join(ROOT_DIR, "skills")), false);
  assert.equal(fs.existsSync(path.join(ROOT_DIR, "rules")), false);
  assert.equal(fs.existsSync(path.join(TEMPLATES_DIR, "skills", "system-analysis", "SKILL.md")), true);
});

test("#9 PlantUML encoder, SVG rendering, privacy default, and dynamic html lang", (t) => {
  const encoded = encodePlantUml("@startuml\nAlice -> Bob: Hi\n@enduml");
  assert.ok(encoded.length > 10);
  assert.match(encoded, /^[0-9A-Za-z\-_]+$/);

  const fallbackHtml = buildHtmlDocument("Test", "```plantuml\n@startuml\nA -> B\n@enduml\n```", {
    noUmlRender: true,
    lang: "en"
  });
  assert.match(fallbackHtml, /<html lang="en">/);
  assert.match(fallbackHtml, /class="language-plantuml"/);
  assert.match(fallbackHtml, /\.uml-diagram/);

  // Test offline-by-default privacy guard (without SA_SPEC_NO_UML_NET and without --online-uml)
  const emptyBinDir = makeTempDir("sa-spec-empty-bin-");
  t.after(() => fs.rmSync(emptyBinDir, { recursive: true, force: true }));
  const prevNoNet = process.env.SA_SPEC_NO_UML_NET;
  const prevPath = process.env.PATH;
  delete process.env.SA_SPEC_NO_UML_NET;
  process.env.PATH = emptyBinDir;
  try {
    const privateHtml = buildHtmlDocument("Test", "```plantuml\n@startuml\nA -> B\n@enduml\n```", {
      lang: "ja"
    });
    assert.match(privateHtml, /<html lang="ja">/);
    assert.match(privateHtml, /class="language-plantuml"/);
  } finally {
    process.env.PATH = prevPath;
    if (prevNoNet !== undefined) process.env.SA_SPEC_NO_UML_NET = prevNoNet;
  }

  // Test local plantuml CLI SVG embedding via mock binary on PATH
  const binDir = makeTempDir("sa-spec-bin-");
  t.after(() => fs.rmSync(binDir, { recursive: true, force: true }));
  const mockPlantUml = path.join(binDir, "plantuml");
  fs.writeFileSync(mockPlantUml, '#!/bin/sh\necho "<svg><text>UML</text></svg>"\n', { mode: 0o755 });

  process.env.PATH = `${binDir}:${prevPath}`;
  try {
    const svgHtml = buildHtmlDocument("Test", "```plantuml\n@startuml\nA -> B\n@enduml\n```", {
      offlineUml: true
    });
    assert.match(svgHtml, /<div class="uml-diagram"><svg><text>UML<\/text><\/svg><\/div>/);
  } finally {
    process.env.PATH = prevPath;
  }
});

test("#11 init --lang ja localizes AGENTS.md and UML, instructions emits directive, templates supports --lang", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runCli(dir, ["init", "--lang", "ja"]).status, 0);
  const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /プロジェクトでの役割/);
  assert.match(agents, /100% 日本語/);

  const newRes = runCli(dir, ["new", "--name", "カート決済", "--slug", "cart-checkout"]);
  assert.equal(newRes.status, 0, newRes.stderr);

  const mainPuml = fs.readFileSync(path.join(dir, "project", "cart-checkout", "uml", "sequence.puml"), "utf8");
  assert.match(mainPuml, /主要シーケンス図/);
  assert.match(mainPuml, /ユーザー/);
  assert.match(mainPuml, /カート決済/);

  const wirePuml = fs.readFileSync(path.join(dir, "project", "cart-checkout", "uml", "wireframe.puml"), "utf8");
  assert.match(wirePuml, /@startsalt/);
  assert.match(wirePuml, /画面ワイヤーフレーム/);

  const instRes = runCli(dir, ["instructions", "analyze", "--json"]);
  assert.equal(instRes.status, 0, instRes.stderr);
  const parsedInst = JSON.parse(instRes.stdout);
  assert.match(parsedInst.languageDirective, /日本語 \(ja\)/);

  const koTplRes = runCli(dir, ["templates", "uml-main", "--lang", "ko"]);
  assert.equal(koTplRes.status, 0, koTplRes.stderr);
  assert.match(koTplRes.stdout, /주요 시퀀스 다이어그램/);
});

test("#12 reindex extracts smart title and summary description from varied srs.md headings", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runCli(dir, ["init"]).status, 0);
  const req1Dir = path.join(dir, "project", "REQ-001-cart");
  const req2Dir = path.join(dir, "project", "REQ-002-checkout");
  fs.mkdirSync(req1Dir, { recursive: true });
  fs.mkdirSync(req2Dir, { recursive: true });

  fs.writeFileSync(
    path.join(req1Dir, "srs.md"),
    "# REQ-001：購物車結帳系統\n\n- 狀態：已審核\n\n## 摘要\n- 建立支援優惠券折扣與信用卡付款的購物車結帳 API。\n",
    "utf8"
  );
  fs.writeFileSync(
    path.join(req2Dir, "srs.md"),
    "# [REQ-002] Checkout Flow SRS\n\n- Status：Approved\n\n## Summary\nTBD\nSupport one-click checkout with idempotent payment intent creation.\n",
    "utf8"
  );

  const reindexRes = runCli(dir, ["reindex"]);
  assert.equal(reindexRes.status, 0, reindexRes.stderr);

  const indexContent = fs.readFileSync(path.join(dir, "project", "index.md"), "utf8");
  assert.match(
    indexContent,
    /\| REQ-001 \| 購物車結帳系統 \| 建立支援優惠券折扣與信用卡付款的購物車結帳 API。 \| 已審核 \|/
  );
  assert.match(
    indexContent,
    /\| REQ-002 \| Checkout Flow \| Support one-click checkout with idempotent payment intent creation\. \| Approved \|/
  );
});

test("#13 finalize scopes git staging and skips auto-merge safely when working tree is dirty", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  execFileSync("git", ["init", "-b", "master"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "dev@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Developer"], { cwd: dir });

  assert.equal(runCli(dir, ["init"]).status, 0);
  execFileSync("git", ["add", "."], { cwd: dir });
  execFileSync("git", ["commit", "-m", "init workspace"], { cwd: dir });

  // Create draft branch & commit tracked draft once so rename deletion is also exercised
  assert.equal(runCli(dir, ["new", "--name", "購物車", "--slug", "shopping-cart", "--branch"]).status, 0);
  execFileSync("git", ["add", "project/shopping-cart"], { cwd: dir });
  execFileSync("git", ["commit", "-m", "wip draft"], { cwd: dir });

  // Introduce unrelated untracked draft & modified tracked file
  fs.mkdirSync(path.join(dir, "project", "other-draft"), { recursive: true });
  fs.writeFileSync(path.join(dir, "project", "other-draft", "srs.md"), "# Keep untracked\n", "utf8");
  fs.appendFileSync(path.join(dir, "readme.md"), "\nLocal uncommitted edit\n", "utf8");

  const finRes = runCli(dir, ["finalize", "--name", "shopping-cart", "--auto-merge"]);
  assert.equal(finRes.status, 0, finRes.stderr);
  assert.match(finRes.stderr, /工作區仍有未提交的變更/);
  assert.equal(fs.existsSync(path.join(dir, "project", "REQ-001-shopping-cart", "srs.md")), true);

  // Branch remains feat/shopping-cart (not switched while dirty)
  const headBranch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  assert.equal(headBranch, "feat/shopping-cart");

  // Commit includes only finalized REQ + index + renamed draft removal, not other-draft or readme.md
  const committedFiles = execFileSync("git", ["show", "--pretty=format:", "--name-only", "HEAD"], {
    cwd: dir,
    encoding: "utf8"
  });
  assert.match(committedFiles, /project\/REQ-001-shopping-cart\/srs\.md/);
  assert.match(committedFiles, /project\/index\.md/);
  assert.doesNotMatch(committedFiles, /other-draft/);
  assert.doesNotMatch(committedFiles, /readme\.md/);

  // Dirty changes still remain intact in working tree
  assert.equal(fs.existsSync(path.join(dir, "project", "other-draft", "srs.md")), true);
  assert.match(fs.readFileSync(path.join(dir, "readme.md"), "utf8"), /Local uncommitted edit/);
});

test("#14 YAML-safe openapi title, complete srs sections/check, template system-spec, localized merged PDF & nested lists", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runCli(dir, ["init"]).status, 0);
  const res = runCli(dir, ["new", "--id", "REQ-001", "--name", "會員: OAuth", "--slug", "oauth"]);
  assert.equal(res.status, 0, res.stderr);

  const reqDir = path.join(dir, "project", "REQ-001-oauth");
  const openapiContent = fs.readFileSync(path.join(reqDir, "openapi.yaml"), "utf8");
  assert.match(openapiContent, /title: "REQ-001 會員: OAuth API"/);

  const srsContent = fs.readFileSync(path.join(reqDir, "srs.md"), "utf8");
  assert.match(srsContent, /## 功能需求/);
  assert.match(srsContent, /## 非功能需求與業務規則/);
  assert.match(srsContent, /## 相關文件/);

  // Clean project passes check
  assert.equal(runCli(dir, ["check"]).status, 0);

  // Unquoted colon in openapi.yaml title should trigger check failure
  fs.writeFileSync(
    path.join(reqDir, "openapi.yaml"),
    "openapi: 3.0.3\ninfo:\n  title: REQ-001 會員: OAuth API\n  version: 0.1.0\npaths: {}\n",
    "utf8"
  );
  const badYamlCheck = runCli(dir, ["check"]);
  assert.equal(badYamlCheck.status, 1);
  assert.match(badYamlCheck.stdout, /未加引號的冒號/);

  // Legacy template system-spec should emit live localized content without raw {{LANG_LABEL}}
  const tplSpec = runCli(dir, ["template", "system-spec", "--stdout"]);
  assert.equal(tplSpec.status, 0, tplSpec.stderr);
  assert.doesNotMatch(tplSpec.stdout, /\{\{LANG_LABEL\}\}/);
  assert.match(tplSpec.stdout, /規範版本/);
  assert.match(tplSpec.stdout, /合併策略/);

  // Localized merged markdown headings for non-zh-TW PDF export
  const enMerged = buildMergedRequirementMarkdown(reqDir, { lang: "en" });
  assert.match(enMerged.markdown, /# OpenAPI Specification \(`openapi\.yaml`\)/);
  assert.match(enMerged.markdown, /# UML Diagrams \(`uml\/`\)/);
  assert.doesNotMatch(enMerged.markdown, /OpenAPI 介面規格/);

  // <br> inside Markdown tables & nested lists render properly in HTML
  const html = buildHtmlDocument(
    "Formatting",
    "| Col |\n|---|\n| Line 1<br>Line 2 |\n\n- Parent\n  - Child\n    1. Sub\n- Sibling\n",
    { noUmlRender: true, lang: "en" }
  );
  assert.match(html, /<td[^>]*>Line 1<br\/>Line 2<\/td>/);
  assert.match(html, /<ul><li>Parent<ul><li>Child<ol><li>Sub<\/li><\/ol><\/li><\/ul><\/li><li>Sibling<\/li><\/ul>/);
});

test("#15 built-in rules have no legacy file names, db/history templates align, and reindex refreshes updatedAt", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const fileStyle = runCli(dir, ["rules", "file-style"]);
  assert.equal(fileStyle.status, 0, fileStyle.stderr);
  assert.doesNotMatch(fileStyle.stdout, /\bdb-table\.md\b/);
  assert.doesNotMatch(fileStyle.stdout, /\bwireframe\.md\b/);
  assert.doesNotMatch(fileStyle.stdout, /\bapi\.md\b/);
  assert.match(fileStyle.stdout, /project\/system-spec\.md/);
  assert.match(fileStyle.stdout, /uml\/wireframe\.puml/);

  const dbRule = runCli(dir, ["rules", "db-table"]);
  assert.equal(dbRule.status, 0, dbRule.stderr);
  assert.match(dbRule.stdout, /`db-schema\.md` 至少包含/);

  const wireRule = runCli(dir, ["rules", "wireframe"]);
  assert.equal(wireRule.status, 0, wireRule.stderr);
  assert.match(wireRule.stdout, /uml\/wireframe\.puml/);
  assert.match(wireRule.stdout, /@startsalt/);

  const estRule = runCli(dir, ["rules", "estimation"]);
  assert.equal(estRule.status, 0, estRule.stderr);
  assert.doesNotMatch(estRule.stdout, /\bspec:review\b/);

  assert.equal(runCli(dir, ["init"]).status, 0);
  assert.equal(runCli(dir, ["new", "--id", "REQ-001", "--name", "orders"]).status, 0);

  const reqDir = path.join(dir, "project", "REQ-001-orders");
  const dbContent = fs.readFileSync(path.join(reqDir, "db-schema.md"), "utf8");
  assert.match(dbContent, /- 狀態：待確認/);
  assert.match(dbContent, /## Migration 與資料保留規則/);

  const historyContent = fs.readFileSync(path.join(reqDir, "history.md"), "utf8");
  assert.match(historyContent, /\| 版本 \| 日期 \| 異動類型 \| 異動摘要 \| 影響範圍 \| 狀態 \|/);
  assert.match(historyContent, /\|\s*v0\.1\s*\|\s*\d{4}-\d{2}-\d{2}\s*\|/);

  // Modify srs.md with a future mtime (+5 min) -> reindex must advance updatedAt
  const indexBefore = fs.readFileSync(path.join(dir, "project", "index.md"), "utf8");
  const beforeMatch = indexBefore.match(/\| REQ-001 \|[^|]+\|[^|]+\|[^|]+\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/);
  assert.ok(beforeMatch);
  const createdBefore = beforeMatch[1];
  const updatedBefore = beforeMatch[2];

  const srsPath = path.join(reqDir, "srs.md");
  fs.writeFileSync(
    srsPath,
    fs.readFileSync(srsPath, "utf8").replace("待確認", "已審核").replace("待補充。", "支援訂單查詢。"),
    "utf8"
  );
  const futureDate = new Date(Date.now() + 5 * 60 * 1000);
  fs.utimesSync(srsPath, futureDate, futureDate);

  assert.equal(runCli(dir, ["reindex"]).status, 0);
  const indexAfter = fs.readFileSync(path.join(dir, "project", "index.md"), "utf8");
  const afterMatch = indexAfter.match(/\| REQ-001 \|[^|]+\|[^|]+\|[^|]+\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/);
  assert.ok(afterMatch);
  assert.equal(afterMatch[1], createdBefore);
  assert.notEqual(afterMatch[2], updatedBefore);
});

test("#16 upgrade localizes injected UI handoff section, getOption validates missing values and supports --flag=value", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runCli(dir, ["init", "--lang", "en"]).status, 0);
  assert.equal(runCli(dir, ["new", "--id", "REQ-001", "--name", "demo"]).status, 0);

  const handoffPath = path.join(dir, "project", "REQ-001-demo", "handoff.md");
  fs.writeFileSync(
    handoffPath,
    [
      "# REQ-001 demo Developer Handoff Summary",
      "",
      "## API Contracts",
      "- GET /api/v1/demo",
      "",
      "## DB Changes",
      "- None",
      "",
      "## Acceptance Criteria",
      "- Works",
      ""
    ].join("\n"),
    "utf8"
  );

  const upgRes = runCli(dir, ["upgrade"]);
  assert.equal(upgRes.status, 0, upgRes.stderr);

  const handoffAfter = fs.readFileSync(handoffPath, "utf8");
  assert.match(handoffAfter, /## UI \/ Screen Specification/);
  assert.match(handoffAfter, /uml\/wireframe\.puml/);
  assert.doesNotMatch(handoffAfter, /畫面規格|驗收條件/);
  assert.ok(
    handoffAfter.indexOf("## UI / Screen Specification") < handoffAfter.indexOf("## Acceptance Criteria"),
    "UI section should be inserted before Acceptance Criteria"
  );

  // Missing value before another flag must fail and not create project/branch
  const missingVal = runCli(dir, ["new", "--name", "--branch"]);
  assert.notEqual(missingVal.status, 0);
  assert.match(missingVal.stderr, /--name/);
  assert.equal(fs.existsSync(path.join(dir, "project", "branch")), false);

  // Empty --flag= value must fail
  const emptyEq = runCli(dir, ["new", "--name="]);
  assert.notEqual(emptyEq.status, 0);
  assert.match(emptyEq.stderr, /--name/);

  // Valid --flag=value must work cleanly across commands
  const eqValid = runCli(dir, ["new", "--name=inline-test"]);
  assert.equal(eqValid.status, 0, eqValid.stderr);
  assert.equal(fs.existsSync(path.join(dir, "project", "inline-test", "srs.md")), true);

  const eqTpl = runCli(dir, ["templates", "uml-main", "--lang=ko"]);
  assert.equal(eqTpl.status, 0, eqTpl.stderr);
  assert.match(eqTpl.stdout, /주요 시퀀스 다이어그램/);
});

test("#17 finalize preserves own ID on re-run without collision, tables escape pipes, PDF sanitizes SVG/URLs, handoff & READMEs stay aligned", (t) => {
  const { sanitizeSvg, sanitizeUrl } = require("../src/pdf");

  // 1. Re-running finalize after cleaning dirty working tree keeps REQ-001 (not REQ-002) and merges to master
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  execFileSync("git", ["init", "-b", "master"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "dev@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Developer"], { cwd: dir });

  assert.equal(runCli(dir, ["init"]).status, 0);
  execFileSync("git", ["add", "."], { cwd: dir });
  execFileSync("git", ["commit", "-m", "init"], { cwd: dir });

  assert.equal(runCli(dir, ["new", "--name", "cart", "--branch"]).status, 0);
  fs.appendFileSync(path.join(dir, "readme.md"), "\ndirty\n", "utf8");
  const fin1 = runCli(dir, ["finalize", "--name", "cart"]);
  assert.equal(fin1.status, 0, fin1.stderr);
  assert.equal(fs.existsSync(path.join(dir, "project", "REQ-001-cart", "srs.md")), true);

  execFileSync("git", ["checkout", "--", "readme.md"], { cwd: dir });
  const fin2 = runCli(dir, ["finalize", "--name", "cart", "--auto-merge"]);
  assert.equal(fin2.status, 0, fin2.stderr);
  assert.equal(fs.existsSync(path.join(dir, "project", "REQ-001-cart", "srs.md")), true);
  assert.equal(fs.existsSync(path.join(dir, "project", "REQ-002-cart")), false);
  const headBranch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  assert.equal(headBranch, "master");

  // 2. Pipe characters in SRS summary and escaped pipes in Markdown tables do not shift columns
  const srsPath = path.join(dir, "project", "REQ-001-cart", "srs.md");
  fs.writeFileSync(
    srsPath,
    "# REQ-001 cart | checkout SRS\n\n- 狀態：已審核\n\n## 摘要\n支援 Credit | Debit | LinePay 付款。\n\n## 功能需求\n- OK\n\n## 驗收條件\n- OK\n",
    "utf8"
  );
  assert.equal(runCli(dir, ["reindex"]).status, 0);
  assert.equal(runCli(dir, ["reindex"]).status, 0);
  const statusOut = runCli(dir, ["status"]);
  assert.equal(statusOut.status, 0, statusOut.stderr);
  assert.match(statusOut.stdout, /- REQ-001 cart \| checkout \[已審核\]/);

  const tableHtml = buildHtmlDocument(
    "Pipe Table",
    "| Cmd | Flag | Note |\n|---|---|---|\n| `commit` | `--pr \\| --no-merge` | Safe |\n",
    { noUmlRender: true, lang: "en" }
  );
  assert.match(tableHtml, /<th[^>]*>Note<\/th>/);
  assert.match(tableHtml, /<td[^>]*><code>--pr \| --no-merge<\/code><\/td><td[^>]*>Safe<\/td>/);

  // 3. SVG & dangerous URL sanitization in PDF export
  const unsafeSvg =
    '<svg onload="alert(1)"><script>alert(2)</script><foreignObject><body/></foreignObject><a xlink:href="javascript:evil()"><text onclick="x()">Safe</text></a></svg>';
  const cleanedSvg = sanitizeSvg(unsafeSvg);
  assert.doesNotMatch(cleanedSvg, /<script|foreignObject|onload=|onclick=|javascript:/i);
  assert.match(cleanedSvg, /<text>Safe<\/text>/);
  assert.equal(sanitizeUrl("javascript:alert(1)"), "#");
  assert.equal(sanitizeUrl("  JaVa\nScRiPt:alert(1)"), "#");
  assert.equal(sanitizeUrl("data:text/html,<script>1</script>"), "#");
  assert.equal(sanitizeUrl("https://example.com"), "https://example.com");

  const unsafeHtml = buildHtmlDocument(
    "Security",
    "[bad](javascript:alert(1)) ![x](data:text/html,<script>) [ok](https://example.com)",
    { noUmlRender: true, lang: "en" }
  );
  assert.match(unsafeHtml, /<a href="#">bad<\/a>/);
  assert.match(unsafeHtml, /<img alt="x" src="#"/);
  assert.match(unsafeHtml, /<a href="https:\/\/example\.com">ok<\/a>/);

  // 4. handoff.md dynamic & static templates have status, source docs list, and single-spaced heading
  const { buildLocalizedReqFileContent } = require("../src/i18n");
  const emptyNameHandoff = buildLocalizedReqFileContent("zh-TW", "handoff.md", { REQ_ID: "REQ-001" });
  assert.match(emptyNameHandoff, /^# REQ-001 開發交接摘要$/m);
  assert.doesNotMatch(emptyNameHandoff, /REQ-001\s{2,}/);
  const tplHandoff = runCli(dir, ["templates", "handoff"]);
  assert.equal(tplHandoff.status, 0, tplHandoff.stderr);
  assert.match(tplHandoff.stdout, /^# \{\{REQ_ID\}\} \{\{REQ_NAME\}\} 開發交接摘要/m);
  assert.match(tplHandoff.stdout, /- 狀態：待確認/);
  assert.match(tplHandoff.stdout, /- `srs\.md`/);
  const staticHandoff = fs.readFileSync(path.join(TEMPLATES_DIR, "project", "req", "handoff.md"), "utf8");
  assert.match(staticHandoff, /- 狀態：待確認/);
  assert.match(staticHandoff, /## 來源文件[\s\S]*- `srs\.md`/);

  // 5. readme.md and README.zh-TW.md in package root stay identical
  assert.equal(
    fs.readFileSync(path.join(ROOT_DIR, "readme.md"), "utf8"),
    fs.readFileSync(path.join(ROOT_DIR, "README.zh-TW.md"), "utf8")
  );
});

test("#18 URL inline formatting guard, legacy spec version stamping, existing branch checkout, and draft/db/history check", (t) => {
  const { stampSpecVersionInContent } = require("../src/i18n");

  // 1. Links & images containing __ or * in URLs must not get <strong>/<em> inside href/src
  const urlHtml = buildHtmlDocument(
    "URL Guard",
    "[__bold__ link and `code`](https://example.com/__v1__/users) ![img](https://example.com/__v1__/a*b*.png)",
    { noUmlRender: true, lang: "en" }
  );
  assert.match(
    urlHtml,
    /<a href="https:\/\/example\.com\/__v1__\/users"><strong>bold<\/strong> link and <code>code<\/code><\/a>/
  );
  assert.match(urlHtml, /<img alt="img" src="https:\/\/example\.com\/__v1__\/a\*b\*\.png"/);

  // 2. Legacy system-spec.md with only Status line gets version stamped cleanly on upgrade
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  execFileSync("git", ["init", "-b", "master"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "dev@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Developer"], { cwd: dir });

  assert.equal(runCli(dir, ["init"]).status, 0);
  const specPath = path.join(dir, "project", "system-spec.md");
  fs.writeFileSync(specPath, "# 系統概覽\n\n- 狀態：草稿\n\n## 這個系統要解決什麼\n待補充。\n", "utf8");
  execFileSync("git", ["add", "."], { cwd: dir });
  execFileSync("git", ["commit", "-m", "legacy init"], { cwd: dir });

  const upgRes = runCli(dir, ["upgrade"]);
  assert.equal(upgRes.status, 0, upgRes.stderr);
  const stampedSpec = fs.readFileSync(specPath, "utf8");
  assert.match(stampedSpec, new RegExp(`- 規範版本：${PKG_VERSION.replace(/\./g, "\\.")}`));

  const strictAfterUpgrade = runCli(dir, ["check", "--strict"]);
  assert.equal(strictAfterUpgrade.status, 0, strictAfterUpgrade.stdout);

  assert.match(
    stampSpecVersionInContent("# Overview\n\n- Status: Draft\n", "0.2.8", "en"),
    /- Spec Version: 0\.2\.8/
  );

  // 3. Existing local branch feat/login should be checked out instead of staying on master
  execFileSync("git", ["branch", "feat/login"], { cwd: dir });
  const newExistingBranch = runCli(dir, ["new", "--name", "login", "--branch"]);
  assert.equal(newExistingBranch.status, 0, newExistingBranch.stderr);
  const activeBranch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  assert.equal(activeBranch, "feat/login");
  assert.equal(fs.existsSync(path.join(dir, "project", "login", "srs.md")), true);

  // Clean draft passes check (with {{REQ_ID}} allowed in draft)
  const cleanDraftCheck = runCli(dir, ["check"]);
  assert.equal(cleanDraftCheck.status, 0, cleanDraftCheck.stdout);
  assert.match(cleanDraftCheck.stdout, /1 個草稿/);

  // 4. check catches malformed openapi.yaml, sectionless db-schema.md, and tableless history.md in draft dirs
  const draftDir = path.join(dir, "project", "login");
  fs.writeFileSync(path.join(draftDir, "openapi.yaml"), "openapi: 3.0.3\ninfo:\n  title: Bad: Title\npaths: {}\n", "utf8");
  fs.writeFileSync(path.join(draftDir, "db-schema.md"), "# DB\nempty\n", "utf8");
  fs.writeFileSync(path.join(draftDir, "history.md"), "# History\nno table here\n", "utf8");

  const brokenDraftCheck = runCli(dir, ["check"]);
  assert.equal(brokenDraftCheck.status, 1);
  assert.match(brokenDraftCheck.stdout, /\[login\].*未加引號的冒號/);
  assert.match(brokenDraftCheck.stdout, /\[login\] db-schema\.md 缺少/);
  assert.match(brokenDraftCheck.stdout, /\[login\] history\.md 缺少/);
});

test("#19 legacy 5-column index migration, nested code fences, AGENTS --lang docs, getPositionalArgs, and main-branch commit check", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runCli(dir, ["init", "--lang", "zh-TW"]).status, 0);
  assert.equal(runCli(dir, ["new", "--id", "REQ-001", "--name", "legacy-item"]).status, 0);

  // Rewrite project/index.md into legacy 5-column format and verify parsing & upgrade migration
  const indexPath = path.join(dir, "project", "index.md");
  fs.writeFileSync(
    indexPath,
    [
      "# 需求索引",
      "",
      "| 編號 | 標題 | 狀態 | 建立時間 | 更新時間 |",
      "|---|---|---|---|---|",
      "| REQ-001 | legacy \\| item | 已審核 | 2025-01-01 09:00:00 | 2025-01-02 10:00:00 |",
      ""
    ].join("\n"),
    "utf8"
  );

  const parsedLegacy = parseIndexRows(fs.readFileSync(indexPath, "utf8"));
  assert.equal(parsedLegacy.length, 1);
  assert.deepEqual(parsedLegacy[0], {
    id: "REQ-001",
    title: "legacy | item",
    description: "",
    status: "已審核",
    createdAt: "2025-01-01 09:00:00",
    updatedAt: "2025-01-02 10:00:00"
  });

  const statusRes = runCli(dir, ["status"]);
  assert.equal(statusRes.status, 0);
  assert.match(statusRes.stdout, /需求總數: 1/);
  assert.match(statusRes.stdout, /REQ-001 legacy \| item \[已審核\]/);

  const upgDry = runCli(dir, ["upgrade", "--dry-run"]);
  assert.equal(upgDry.status, 0);
  assert.match(upgDry.stdout, /UPDATED project\/index\.md.*5 欄索引/);

  const upgRes = runCli(dir, ["upgrade"]);
  assert.equal(upgRes.status, 0, upgRes.stderr);
  assert.match(upgRes.stdout, /UPDATED project\/index\.md/);

  const parsedMigrated = parseIndexRows(fs.readFileSync(indexPath, "utf8"));
  assert.equal(parsedMigrated.length, 1);
  assert.equal(parsedMigrated[0].id, "REQ-001");
  assert.equal(parsedMigrated[0].createdAt, "2025-01-01 09:00:00");
  const indexHeaderLine = fs.readFileSync(indexPath, "utf8").split("\n")[2];
  assert.match(indexHeaderLine, /敘述/);

  // 2. CommonMark closing fence matching in HTML/PDF builder
  const mdWithNestedFence = [
    "```markdown",
    "# Outer",
    "```yaml",
    "openapi: 3.0.3",
    "```",
    "````markdown",
    "```json",
    "{}",
    "```",
    "````"
  ].join("\n");
  const html = buildHtmlDocument("Fence Test", mdWithNestedFence, { noUmlRender: true, lang: "en" });
  const preBlocks = html.match(/<pre>[\s\S]*?<\/pre>/g) || [];
  assert.equal(preBlocks.length, 2, "Nested inner fences should not prematurely split outer blocks");
  assert.match(preBlocks[0], /```yaml/);
  assert.match(preBlocks[1], /```json/);

  const outerMarkdownWithYaml = buildHtmlDocument(
    "Outer Markdown",
    "```markdown\nExample:\n```yaml\nkey: value\n```",
    { noUmlRender: true, lang: "en" }
  );
  const singlePreCount = (outerMarkdownWithYaml.match(/<pre>/g) || []).length;
  assert.equal(singlePreCount, 1);
  assert.match(outerMarkdownWithYaml, /```yaml/);

  // 3. AGENTS.md & localized templates include [--lang <code>] for sa-spec templates
  for (const lang of ["zh-TW", "en", "zh-CN", "ja", "ko"]) {
    const res = runCli(dir, ["templates", "AGENTS", "--lang", lang]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /sa-spec templates \[name\] \[--lang <code>\] \[--list\] \[--json\]/);
  }
  const rootAgents = fs.readFileSync(path.join(ROOT_DIR, "AGENTS.md"), "utf8");
  assert.match(rootAgents, /sa-spec templates \[name\] \[--lang <code>\] \[--list\] \[--json\]/);
  const instRes = runCli(dir, ["instructions"]);
  assert.equal(instRes.status, 0);
  assert.match(instRes.stdout, /sa-spec templates \[.*\] \[--lang <code>\] \[--list\] \[--json\]/);

  // 4. getPositionalArgs skips both value flags and --flag=value options
  assert.deepEqual(
    getPositionalArgs(["REQ-001", "--output", "out.pdf", "--browser=/bin/chrome", "--split"], ["--output", "--browser"]),
    ["REQ-001"]
  );

  // 5. Finalize directly on main/master reports warning if git commit fails
  const gitDir = makeTempDir("sa-spec-git-fail-");
  t.after(() => fs.rmSync(gitDir, { recursive: true, force: true }));
  execFileSync("git", ["init"], { cwd: gitDir });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: gitDir });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: gitDir });
  assert.equal(runCli(gitDir, ["init", "--lang", "en"]).status, 0);
  execFileSync("git", ["add", "-A"], { cwd: gitDir });
  execFileSync("git", ["commit", "-m", "init"], { cwd: gitDir });

  assert.equal(runCli(gitDir, ["new", "--name", "main-direct"]).status, 0);
  execFileSync("git", ["config", "--unset", "user.name"], { cwd: gitDir });
  execFileSync("git", ["config", "--unset", "user.email"], { cwd: gitDir });
  execFileSync("git", ["config", "user.useConfigOnly", "true"], { cwd: gitDir });
  const finFail = spawnSync(process.execPath, [CLI_PATH, "finalize", "--name", "main-direct", "--auto-merge"], {
    cwd: gitDir,
    encoding: "utf8",
    env: { ...process.env, SA_SPEC_NO_UML_NET: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" }
  });
  assert.notEqual(finFail.status, 0);
  assert.doesNotMatch(finFail.stdout, /已直接於主分支 .* 建立提交完成/);
  assert.match(finFail.stderr, /\[Git 警告\] 主分支 .* 提交未建立/);
});

test("#20 --id normalization, sorted ensureIndexRow, local history date, and checkIndexSync detection", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runCli(dir, ["init", "--lang", "zh-TW"]).status, 0);

  // 1. Invalid --id should be rejected cleanly
  const badId = runCli(dir, ["new", "--id", "bad-id", "--name", "demo"]);
  assert.notEqual(badId.status, 0);
  assert.match(badId.stderr, /無效的需求編號/);

  const zeroId = runCli(dir, ["new", "--id", "0", "--name", "demo"]);
  assert.notEqual(zeroId.status, 0);
  assert.match(zeroId.stderr, /必須為大於 0 的數字/);

  // 2. --id req-2 and --id 1 normalize to REQ-002 / REQ-001 and keep index sorted by number
  assert.equal(runCli(dir, ["new", "--id", "req-2", "--name", "second"]).status, 0);
  assert.equal(fs.existsSync(path.join(dir, "project", "REQ-002-second", "srs.md")), true);

  assert.equal(runCli(dir, ["new", "--id", "1", "--name", "first"]).status, 0);
  assert.equal(fs.existsSync(path.join(dir, "project", "REQ-001-first", "srs.md")), true);

  const indexContent = fs.readFileSync(path.join(dir, "project", "index.md"), "utf8");
  const rows = parseIndexRows(indexContent);
  assert.deepEqual(
    rows.map((r) => r.id),
    ["REQ-001", "REQ-002"]
  );

  // 3. history.md uses local date (formatLocalDate()) rather than UTC date
  const historyContent = fs.readFileSync(path.join(dir, "project", "REQ-001-first", "history.md"), "utf8");
  assert.ok(historyContent.includes(`| v0.1 | ${formatLocalDate()} |`), "history.md should record local YYYY-MM-DD");

  // Clean workspace passes check including 索引同步檢查: OK
  const cleanCheck = runCli(dir, ["check"]);
  assert.equal(cleanCheck.status, 0, cleanCheck.stdout);
  assert.match(cleanCheck.stdout, /索引同步檢查: OK/);

  // 4. Out-of-sync index.md (orphan row + missing directory row) triggers check failure and recovers after reindex
  fs.rmSync(path.join(dir, "project", "REQ-002-second"), { recursive: true, force: true });
  const req3Dir = path.join(dir, "project", "REQ-003-manual");
  fs.cpSync(path.join(dir, "project", "REQ-001-first"), req3Dir, { recursive: true });
  for (const rel of ["srs.md", "openapi.yaml", "db-schema.md", "handoff.md", "history.md", "uml/sequence.puml", "uml/wireframe.puml"]) {
    const p = path.join(req3Dir, rel);
    fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/REQ-001/g, "REQ-003"), "utf8");
  }

  const outOfSyncCheck = runCli(dir, ["check"]);
  assert.equal(outOfSyncCheck.status, 1);
  assert.match(outOfSyncCheck.stdout, /索引同步檢查: WARNING/);
  assert.match(outOfSyncCheck.stdout, /漏列: REQ-003/);
  assert.match(outOfSyncCheck.stdout, /找不到對應目錄: REQ-002/);

  assert.equal(runCli(dir, ["reindex"]).status, 0);
  const resyncedCheck = runCli(dir, ["check"]);
  assert.equal(resyncedCheck.status, 0, resyncedCheck.stdout);
  assert.match(resyncedCheck.stdout, /索引同步檢查: OK/);
});

test("#21 finalize stages system-spec.md, safe renumber regex & --name REQ-xxx, table backtick pipes, draft status, and readme templates", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  execFileSync("git", ["init", "-b", "master"], { cwd: dir });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: dir });

  assert.equal(runCli(dir, ["init", "--lang", "zh-TW"]).status, 0);
  assert.match(fs.readFileSync(path.join(dir, "readme.md"), "utf8"), /sa-spec templates/);
  for (const lang of ["zh-TW", "en", "zh-CN", "ja", "ko"]) {
    const readmeTpl = runCli(dir, ["templates", "readme", "--lang", lang]);
    assert.equal(readmeTpl.status, 0, readmeTpl.stderr);
    assert.match(readmeTpl.stdout, /sa-spec templates/);
  }

  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["commit", "-m", "chore: init workspace"], { cwd: dir });

  // 1. Draft shows up in status & instructions --json
  assert.equal(runCli(dir, ["new", "--name", "auth", "--branch"]).status, 0);
  const draftStatus = runCli(dir, ["status"]);
  assert.equal(draftStatus.status, 0);
  assert.match(draftStatus.stdout, /進行中草稿: 1 \(auth\)/);

  // Modify project/system-spec.md before finalize -> should be staged & committed cleanly without blocking auto-merge
  const sysSpecPath = path.join(dir, "project", "system-spec.md");
  fs.writeFileSync(sysSpecPath, `${fs.readFileSync(sysSpecPath, "utf8")}\n## 系統模組\n- Auth\n`, "utf8");

  const finAuth = runCli(dir, ["finalize", "--name", "auth", "--auto-merge"]);
  assert.equal(finAuth.status, 0, finAuth.stderr);
  assert.doesNotMatch(finAuth.stderr, /工作區仍有未提交的變更/);
  assert.equal(execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir, encoding: "utf8" }).trim(), "master");
  assert.match(fs.readFileSync(sysSpecPath, "utf8"), /## 系統模組/);
  assert.equal(execFileSync("git", ["status", "--porcelain"], { cwd: dir, encoding: "utf8" }).trim(), "");

  // 2. --name REQ-001 matches REQ-001-pay and safe regex keeps REQ-0010 intact when re-numbering to REQ-002
  const dir2 = makeTempDir();
  t.after(() => fs.rmSync(dir2, { recursive: true, force: true }));
  execFileSync("git", ["init", "-b", "master"], { cwd: dir2 });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir2 });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: dir2 });
  assert.equal(runCli(dir2, ["init", "--lang", "en"]).status, 0);
  execFileSync("git", ["add", "-A"], { cwd: dir2 });
  execFileSync("git", ["commit", "-m", "init workspace"], { cwd: dir2 });

  // Branch feat/pay before master takes REQ-001
  execFileSync("git", ["branch", "feat/pay"], { cwd: dir2 });
  assert.equal(runCli(dir2, ["new", "--id", "REQ-001", "--name", "base"]).status, 0);
  execFileSync("git", ["add", "-A"], { cwd: dir2 });
  execFileSync("git", ["commit", "-m", "base req-001"], { cwd: dir2 });

  // Side branch has an earlier manually-numbered REQ-001-pay that mentions REQ-0010
  execFileSync("git", ["checkout", "feat/pay"], { cwd: dir2 });
  assert.equal(runCli(dir2, ["new", "--id", "REQ-001", "--name", "pay"]).status, 0);
  const paySrs = path.join(dir2, "project", "REQ-001-pay", "srs.md");
  fs.writeFileSync(
    paySrs,
    "# REQ-001 pay SRS\n\n- Status: Pending\n\n## Summary\nPayment flow.\n\n## Functional Requirements\n- Process payment.\n\n## Acceptance Criteria\n- Paid.\n\nSee also REQ-0010.\n",
    "utf8"
  );
  const finPay = runCli(dir2, ["finalize", "--name", "REQ-001", "--no-merge"]);
  assert.equal(finPay.status, 0, finPay.stderr);
  assert.equal(fs.existsSync(path.join(dir2, "project", "REQ-002-pay", "srs.md")), true);
  const renumberedSrs = fs.readFileSync(path.join(dir2, "project", "REQ-002-pay", "srs.md"), "utf8");
  assert.match(renumberedSrs, /# REQ-002 pay SRS/);
  assert.match(renumberedSrs, /See also REQ-0010\./);

  // 3. Markdown table protects pipes inside backticks & supports double-backtick inline code
  const mdTable = [
    "| Field | Type | Note |",
    "|---|---|---|",
    "| strategy | `auto-merge | pr` | ``use `backtick` safely`` |"
  ].join("\n");
  const html = buildHtmlDocument("Table Code Pipe Test", mdTable, { noUmlRender: true, lang: "en" });
  assert.match(html, /<td[^>]*><code>auto-merge \| pr<\/code><\/td>/);
  assert.match(html, /<td[^>]*><code>use `backtick` safely<\/code><\/td>/);

  // 4. Draft with only history.md is detected by instructions --json
  const dir3 = makeTempDir();
  t.after(() => fs.rmSync(dir3, { recursive: true, force: true }));
  assert.equal(runCli(dir3, ["init"]).status, 0);
  fs.mkdirSync(path.join(dir3, "project", "hist-only"), { recursive: true });
  fs.writeFileSync(path.join(dir3, "project", "hist-only", "history.md"), "# {{REQ_ID}}\n| v0.1 |\n", "utf8");
  const instJson = runCli(dir3, ["instructions", "--json"]);
  assert.equal(instJson.status, 0, instJson.stderr);
  const parsed = JSON.parse(instJson.stdout);
  assert.deepEqual(parsed.context.drafts, ["hist-only"]);
});

test("#22 templates --lang validation, i18n edge cases, finalize conflict/failure safety, zh-CN no-UI upgrade, PDF comments & dynamic fences", (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // 1. templates rejects unsupported --lang, accepts underscore variant zh_TW, init normalizes zh_TW, help lists [--browser <path>]
  const badTplLang = runCli(dir, ["templates", "--lang", "fr"]);
  assert.notEqual(badTplLang.status, 0);
  assert.match(badTplLang.stderr, /不支援的語言/);

  const okTplLang = runCli(dir, ["templates", "system-spec", "--lang", "zh_TW"]);
  assert.equal(okTplLang.status, 0, okTplLang.stderr);

  const helpRes = runCli(dir, ["--help"]);
  assert.equal(helpRes.status, 0);
  assert.match(helpRes.stdout, /sa-spec pdf .*\[--browser <path>\]/);

  const initUnderscore = runCli(dir, ["init", "--lang", "zh_TW"]);
  assert.equal(initUnderscore.status, 0, initUnderscore.stderr);
  assert.doesNotMatch(initUnderscore.stdout, /警告: 不支援的語言代碼/);
  assert.equal(detectProjectLanguage(dir).code, "zh-TW");

  // 2. detectProjectLanguage avoids 2-letter substring false positives, extractors accept bullet/bold syntax, and SRS heading prefix strips leading SRS:
  const sysSpecPath = path.join(dir, "project", "system-spec.md");
  fs.writeFileSync(sysSpecPath, "# System\n\n* **Language:** Slovenian\n", "utf8");
  assert.equal(detectProjectLanguage(dir).code, "custom");

  const boldMeta = [
    "* **狀態**：**已審核**",
    "* **規範版本：** 0.2.8",
    "- **Merge Strategy:** pr"
  ].join("\n");
  assert.equal(extractStatusFromContent(boldMeta), "已審核");
  assert.equal(extractSpecVersion(boldMeta), "0.2.8");
  assert.equal(extractMergeStrategy(boldMeta), "pr");
  assert.equal(extractSrsMetadata("# SRS：REQ-001 Login Flow\n\n- Status: Confirmed\n").title, "Login Flow");

  // 3. finalize rejects ambiguous REQ-xxx prefix matches tied at the same top number
  const ambigDir = makeTempDir();
  t.after(() => fs.rmSync(ambigDir, { recursive: true, force: true }));
  assert.equal(runCli(ambigDir, ["init", "--lang", "en"]).status, 0);
  assert.equal(runCli(ambigDir, ["new", "--id", "REQ-001", "--name", "alpha"]).status, 0);
  assert.equal(runCli(ambigDir, ["new", "--id", "REQ-001", "--name", "beta"]).status, 0);
  const ambigFin = runCli(ambigDir, ["finalize", "--name", "REQ-001"]);
  assert.notEqual(ambigFin.status, 0);
  assert.match(ambigFin.stderr, /找到多個相同優先序號的需求目錄/);

  // 4. Feature-branch git commit failure warns cleanly without pushing stale state or dirty-tree false alarm
  const featFailDir = makeTempDir();
  t.after(() => fs.rmSync(featFailDir, { recursive: true, force: true }));
  execFileSync("git", ["init", "-b", "master"], { cwd: featFailDir });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: featFailDir });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: featFailDir });
  assert.equal(runCli(featFailDir, ["init", "--lang", "en"]).status, 0);
  execFileSync("git", ["add", "-A"], { cwd: featFailDir });
  execFileSync("git", ["commit", "-m", "init"], { cwd: featFailDir });
  assert.equal(runCli(featFailDir, ["new", "--name", "wip", "--branch"]).status, 0);
  execFileSync("git", ["config", "--unset", "user.name"], { cwd: featFailDir });
  execFileSync("git", ["config", "--unset", "user.email"], { cwd: featFailDir });
  execFileSync("git", ["config", "user.useConfigOnly", "true"], { cwd: featFailDir });
  const featCommitFail = spawnSync(process.execPath, [CLI_PATH, "finalize", "--name", "wip"], {
    cwd: featFailDir,
    encoding: "utf8",
    env: { ...process.env, SA_SPEC_NO_UML_NET: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" }
  });
  assert.notEqual(featCommitFail.status, 0);
  assert.match(featCommitFail.stderr, /\[Git 警告\] 分支 feat\/wip 提交未建立/);
  assert.doesNotMatch(featCommitFail.stderr, /工作區仍有未提交的變更/);

  // 5. Auto-merge conflict during finalize exits non-zero with explicit warning
  const conflictDir = makeTempDir();
  t.after(() => fs.rmSync(conflictDir, { recursive: true, force: true }));
  execFileSync("git", ["init", "-b", "master"], { cwd: conflictDir });
  execFileSync("git", ["config", "user.name", "Test User"], { cwd: conflictDir });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: conflictDir });
  assert.equal(runCli(conflictDir, ["init", "--lang", "en"]).status, 0);
  const conflictSysSpec = path.join(conflictDir, "project", "system-spec.md");
  const baseSysSpec = fs.readFileSync(conflictSysSpec, "utf8");
  execFileSync("git", ["add", "-A"], { cwd: conflictDir });
  execFileSync("git", ["commit", "-m", "init"], { cwd: conflictDir });
  assert.equal(runCli(conflictDir, ["new", "--name", "side", "--branch"]).status, 0);
  fs.writeFileSync(conflictSysSpec, `${baseSysSpec}\n- Owner: Side Branch\n`, "utf8");
  execFileSync("git", ["add", "-A"], { cwd: conflictDir });
  execFileSync("git", ["commit", "-m", "side spec update"], { cwd: conflictDir });
  execFileSync("git", ["checkout", "master"], { cwd: conflictDir });
  fs.writeFileSync(conflictSysSpec, `${baseSysSpec}\n- Owner: Master Branch\n`, "utf8");
  execFileSync("git", ["add", "-A"], { cwd: conflictDir });
  execFileSync("git", ["commit", "-m", "master spec update"], { cwd: conflictDir });
  execFileSync("git", ["checkout", "feat/side"], { cwd: conflictDir });
  const mergeConflictRes = runCli(conflictDir, ["finalize", "--name", "side", "--auto-merge"]);
  assert.equal(mergeConflictRes.status, 1);
  assert.match(mergeConflictRes.stderr, /\[Git 警告\] 合併至 master 發生衝突/);
  assert.equal(execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: conflictDir, encoding: "utf8" }).trim(), "feat/side");
  assert.equal(fs.existsSync(path.join(conflictDir, ".git", "MERGE_HEAD")), false);

  // 6. zh-CN upgrade avoids false wireframe warning when handoff declares 无 UI 界面需求
  const zhCnDir = makeTempDir();
  t.after(() => fs.rmSync(zhCnDir, { recursive: true, force: true }));
  assert.equal(runCli(zhCnDir, ["init", "--lang", "zh-CN"]).status, 0);
  assert.equal(runCli(zhCnDir, ["new", "--id", "REQ-001", "--name", "backend-api"]).status, 0);
  const zhCnReqDir = path.join(zhCnDir, "project", "REQ-001-backend-api");
  fs.rmSync(path.join(zhCnReqDir, "uml", "wireframe.puml"), { force: true });
  fs.writeFileSync(path.join(zhCnReqDir, "srs.md"), "# REQ-001 后台接口\n\n## 目标\n- 供前端界面调用的 API。\n", "utf8");
  fs.writeFileSync(path.join(zhCnReqDir, "handoff.md"), "# 交接摘要\n\n- UI 范围：无 UI 界面需求，纯后端接口。\n", "utf8");
  const upZhCn = runCli(zhCnDir, ["upgrade"]);
  assert.equal(upZhCn.status, 0, upZhCn.stderr);
  assert.match(upZhCn.stdout, /SKIPPED project\/REQ-001-backend-api\/uml\/wireframe\.puml - 已標記為無 UI 需求/);
  assert.doesNotMatch(upZhCn.stdout, /WARN/i);

  // 7. PDF renderer strips HTML comments, keeps inline-code comments & pagebreak, and dynamically lengthens code fences
  const commentMd = [
    "<!-- single-line hidden -->",
    "<!--",
    "  multi-line hidden",
    "-->",
    "Visible <!-- inline hidden --> paragraph `<!-- code-kept -->`.",
    "<!-- pagebreak -->",
    "After pagebreak"
  ].join("\n");
  const commentHtml = buildHtmlDocument("Comments Test", commentMd, { noUmlRender: true, lang: "en" });
  assert.doesNotMatch(commentHtml, /single-line hidden|multi-line hidden|inline hidden/);
  assert.match(commentHtml, /<code>&lt;!-- code-kept --&gt;<\/code>/);
  assert.match(commentHtml, /<div class="page-break"><\/div>/);
  assert.match(commentHtml, /After pagebreak/);

  const fenceReqDir = path.join(dir, "project", "REQ-099-fence-demo");
  fs.mkdirSync(path.join(fenceReqDir, "uml"), { recursive: true });
  fs.writeFileSync(
    path.join(fenceReqDir, "openapi.yaml"),
    "openapi: 3.0.3\ninfo:\n  description: |\n    ```json\n    {\"ok\": true}\n    ```\n",
    "utf8"
  );
  const merged = buildMergedRequirementMarkdown(fenceReqDir, { lang: "en" });
  assert.match(merged.markdown, /````yaml\nopenapi: 3\.0\.3[\s\S]*```json[\s\S]*\n````/);
  const mergedHtml = buildHtmlDocument(merged.title, merged.markdown, { noUmlRender: true, lang: "en" });
  assert.equal((mergedHtml.match(/<pre>/g) || []).length, 1);
  assert.match(mergedHtml, /```json/);
});

test("#23 regression checks: slug disambiguation, binary safety, underscore lang, uml file guard, and GFM rendering", () => {
  // 1. Underscore lang normalization & backtick-wrapped metadata extraction
  assert.equal(normalizeLangKey("zh_CN"), "zh-cn");
  assert.equal(normalizeLangKey("zh_TW"), "zh-tw");
  assert.equal(normalizeLangKey("EN"), "en");
  assert.equal(extractStatusFromContent("- 狀態：`已審核`"), "已審核");
  assert.equal(extractStatusFromContent("- Status: **`Approved`**"), "Approved");
  assert.equal(extractSpecVersion("- 規範版本：`0.2.8`"), "0.2.8");
  assert.equal(extractMergeStrategy("- 合併策略：`pr`"), "pr");

  // 2. Math asterisks & pipe-less-outer GFM table rendering
  const md = [
    "Result: 2 * 3 * 4 = 24 and *italic* and *x*.",
    "",
    "Col A | Col B",
    "--- | ---:|",
    "V1 | V2",
    "V3 | V4",
    "# Heading | After Table"
  ].join("\n");
  const html = buildHtmlDocument("Formatting Regression", md, { noUmlRender: true, lang: "en" });
  assert.match(html, /2 \* 3 \* 4 = 24/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<em>x<\/em>/);
  assert.match(html, /<td[^>]*>V1<\/td>/);
  assert.match(html, /<td[^>]*>V3<\/td>/);
  assert.match(html, /<td[^>]*>V4<\/td><\/tr><\/tbody><\/table>/);
  assert.match(html, /<h1>Heading \| After Table<\/h1>/);

  // 3. Language detection with backticks/underscore & non-directory uml guard in check + pdf
  const dir = makeTempDir("sa-spec-reg23-");
  try {
    let res = runCli(dir, ["init", "--lang", "en"]);
    assert.equal(res.status, 0, res.stderr);

    const langTempDir = path.join(dir, "tmp-zhcn");
    fs.mkdirSync(path.join(langTempDir, "project"), { recursive: true });
    fs.writeFileSync(path.join(langTempDir, "project", "system-spec.md"), "- 主要語言：`zh_CN`\n", "utf8");
    assert.equal(detectProjectLanguage(langTempDir).code, "zh-CN");

    res = runCli(dir, ["new", "--id", "REQ-001", "--name", "user-auth"]);
    assert.equal(res.status, 0, res.stderr);
    assert.ok(fs.existsSync(path.join(dir, "project", "REQ-001-user-auth")));

    // Exact slug guard: "--name auth" must NOT match "REQ-001-user-auth"
    const missFinalize = runCli(dir, ["finalize", "--name", "auth"]);
    assert.notEqual(missFinalize.status, 0);
    assert.ok(fs.existsSync(path.join(dir, "project", "REQ-001-user-auth")));

    // Non-directory uml file in project/REQ-002-bad-uml must yield clean validation issue without ENOTDIR crash
    const badUmlDir = path.join(dir, "project", "REQ-002-bad-uml");
    fs.mkdirSync(badUmlDir, { recursive: true });
    fs.writeFileSync(path.join(badUmlDir, "srs.md"), "# REQ-002 Bad UML\n\n- Status: Draft\n\n## Summary\nx\n\n## Functional Requirements\nx\n\n## Acceptance Criteria\nx\n", "utf8");
    fs.writeFileSync(path.join(badUmlDir, "uml"), "not a directory", "utf8");

    const mergedBadUml = buildMergedRequirementMarkdown(badUmlDir, { lang: "zh_CN" });
    assert.doesNotMatch(mergedBadUml.markdown, /not a directory/);

    const checkRes = runCli(dir, ["check"]);
    assert.equal(checkRes.status, 1);
    assert.match(checkRes.stdout + checkRes.stderr, /uml\/ 必須為目錄而非檔案/);

    // Verify merge label localization when underscore lang ("zh_CN") is passed
    fs.writeFileSync(path.join(badUmlDir, "openapi.yaml"), "openapi: 3.0.3\n", "utf8");
    const mergedZhCn = buildMergedRequirementMarkdown(badUmlDir, { lang: "zh_CN" });
    assert.match(mergedZhCn.markdown, /OpenAPI 接口规格/);

    // Remove bad-uml before testing finalize + pdf disambiguation & binary safety
    fs.rmSync(badUmlDir, { recursive: true, force: true });

    res = runCli(dir, ["new", "--id", "REQ-002", "--name", "auth"]);
    assert.equal(res.status, 0, res.stderr);
    const req2Dir = path.join(dir, "project", "REQ-002-auth");
    assert.ok(fs.existsSync(req2Dir));

    // Put raw binary PDF payload containing invalid UTF-8 bytes & placeholder bytes inside REQ-002-auth
    const binaryPdf = Buffer.concat([
      Buffer.from("%PDF-1.4\n"),
      Buffer.from([0x00, 0xff, 0xfe, 0x80, 0x99]),
      Buffer.from("REQ-002 {{REQ_ID}} binary"),
      Buffer.from([0xfe, 0xff, 0x00]),
      Buffer.from("\n%%EOF\n")
    ]);
    fs.writeFileSync(path.join(req2Dir, "sample.pdf"), binaryPdf);

    // sa-spec pdf "auth" must target REQ-002-auth rather than REQ-001-user-auth
    const pdfSlugRes = runCli(dir, ["pdf", "auth", "--no-uml-render", "--browser", process.execPath]);
    const pdfSlugOut = (pdfSlugRes.stdout + "\n" + pdfSlugRes.stderr).replace(/\\/g, "/");
    assert.match(pdfSlugOut, /project\/REQ-002-auth\/REQ-002-auth\.pdf/);
    assert.doesNotMatch(pdfSlugOut, /REQ-001-user-auth\.pdf/);

    // sa-spec pdf extensionless file inside dot-containing parent dir keeps parent dir intact
    const dottedDir = path.join(dir, "dir.v1");
    fs.mkdirSync(dottedDir, { recursive: true });
    fs.writeFileSync(path.join(dottedDir, "notes"), "# Notes\n", "utf8");
    const pdfDotRes = runCli(dir, ["pdf", path.join("dir.v1", "notes"), "--no-uml-render", "--browser", process.execPath]);
    const pdfDotOut = (pdfDotRes.stdout + "\n" + pdfDotRes.stderr).replace(/\\/g, "/");
    assert.match(pdfDotOut, /dir\.v1\/notes\.pdf/);

    // Inject a {{REQ_ID}} marker into REQ-002-auth/srs.md to confirm finalize processes REQ-002-auth while skipping sample.pdf
    const srs2Path = path.join(req2Dir, "srs.md");
    fs.writeFileSync(srs2Path, `${fs.readFileSync(srs2Path, "utf8")}\n<!-- marker:{{REQ_ID}} -->\n`, "utf8");

    // Finalize "--name auth" targets REQ-002-auth (preserving own non-colliding ID), replaces text placeholders, and preserves sample.pdf bytes
    const finAuth = runCli(dir, ["finalize", "--name", "auth", "--auto-merge"]);
    assert.equal(finAuth.status, 0, finAuth.stderr + "\n" + finAuth.stdout);
    assert.ok(fs.existsSync(req2Dir));
    assert.ok(fs.existsSync(path.join(dir, "project", "REQ-001-user-auth")));
    const srs2After = fs.readFileSync(srs2Path, "utf8");
    assert.match(srs2After, /<!-- marker:REQ-002 -->/);
    assert.doesNotMatch(srs2After, /\{\{REQ_ID\}\}/);
    const preserved = fs.readFileSync(path.join(req2Dir, "sample.pdf"));
    assert.equal(Buffer.compare(preserved, binaryPdf), 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("#24 comprehensive edge cases: merge strategy word boundaries, AGENTS escaping, pdf fences/parens/comments/EISDIR, validator EISDIR, finalize & pdf ID resolution", () => {
  const { extractMergeStrategy, buildLocalizedAgentsMarkdown } = require("../src/i18n");
  const { convertMarkdownFileToPdf } = require("../src/pdf");

  // 1. extractMergeStrategy word-boundary matching (defaults to auto-merge)
  assert.equal(extractMergeStrategy("- Merge Strategy: approve"), "auto-merge");
  assert.equal(extractMergeStrategy("- 合併策略：production"), "auto-merge");
  assert.equal(extractMergeStrategy("- Merge Strategy: auto-merge"), "auto-merge");
  assert.equal(extractMergeStrategy("- Merge Strategy: pr"), "pr");
  assert.equal(extractMergeStrategy("- 合併策略：走PR流程"), "pr");
  assert.equal(extractMergeStrategy("- Merge Strategy: pull-request"), "pr");
  assert.equal(extractMergeStrategy("- Merge Strategy: no-merge"), "pr");
  assert.equal(extractMergeStrategy("- Merge Strategy: manual"), "pr");

  // 2. AGENTS_LOCALIZED table pipe escaping & --no-uml-render flag alignment
  for (const lang of ["zh-CN", "ja", "ko"]) {
    const agentsText = buildLocalizedAgentsMarkdown(lang);
    assert.match(agentsText, /\[--auto-merge \\\| --pr \\\| --no-merge\]/);
    assert.match(agentsText, /\[--online-uml \\\| --no-uml-render\]/);
  }

  // 3. PDF inline URLs with balanced parens, inline triple backticks, indented fenced blocks, multi-comment lines
  const htmlDoc = buildHtmlDocument(
    "Edge Test",
    [
      "[Wiki](https://en.wikipedia.org/wiki/Markdown_(software))",
      "![Img](https://example.com/diagram_(v2).png)",
      "```inline``` still works here",
      "",
      "# Visible Heading",
      "",
      '  ```js title="app.js"',
      "const ok = true;",
      "  ```",
      "",
      "<!-- c1 --> <!-- c2 -->",
      "After comment"
    ].join("\n")
  );
  assert.match(htmlDoc, /href="https:\/\/en\.wikipedia\.org\/wiki\/Markdown_\(software\)"/);
  assert.match(htmlDoc, /src="https:\/\/example\.com\/diagram_\(v2\)\.png"/);
  assert.match(htmlDoc, /<code>inline<\/code> still works here/);
  assert.match(htmlDoc, /<h1[^>]*>Visible Heading<\/h1>/);
  assert.match(htmlDoc, /<code class="language-js">const ok = true;<\/code>/);
  assert.doesNotMatch(htmlDoc, /<p>\s*<\/p>/);
  assert.match(htmlDoc, /<p>After comment<\/p>/);

  // 4. convertMarkdownFileToPdf rejects directory cleanly & validator check handles non-file deliverables cleanly
  const dirCheck = makeTempDir("sa-spec-edge24-check-");
  try {
    assert.equal(runCli(dirCheck, ["init", "--lang", "zh-TW"]).status, 0);
    assert.equal(runCli(dirCheck, ["new", "--name", "demo"]).status, 0);
    assert.equal(runCli(dirCheck, ["finalize", "--name", "demo"]).status, 0);

    // Directory passed to convertMarkdownFileToPdf must return { ok: false }, not throw EISDIR
    const pdfDirResult = convertMarkdownFileToPdf(
      path.join(dirCheck, "project", "REQ-001-demo"),
      path.join(dirCheck, "out.pdf")
    );
    assert.equal(pdfDirResult.ok, false);

    // Regular file at draft path must not match as draft dir
    fs.writeFileSync(path.join(dirCheck, "project", "ghost"), "not a dir");
    const ghostFinalize = runCli(dirCheck, ["finalize", "--name", "ghost"]);
    assert.notEqual(ghostFinalize.status, 0);
    assert.doesNotMatch(ghostFinalize.stderr, /ENOTDIR|EISDIR/);

    // Partial non-REQ word "req" must NOT match REQ-001-demo in finalize or pdf
    const reqWordFinalize = runCli(dirCheck, ["finalize", "--name", "req"]);
    assert.notEqual(reqWordFinalize.status, 0);
    const reqWordPdf = runCli(dirCheck, ["pdf", "req", "--no-uml-render", "--browser", process.execPath]);
    assert.notEqual(reqWordPdf.status, 0);
    assert.doesNotMatch(reqWordPdf.stdout + reqWordPdf.stderr, /REQ-001-demo\.pdf/);

    // Non-zero-padded numeric ID "REQ-1" resolves REQ-001-demo cleanly
    const pdfNumRes = runCli(dirCheck, ["pdf", "REQ-1", "--no-uml-render", "--browser", process.execPath]);
    const pdfNumOut = (pdfNumRes.stdout + "\n" + pdfNumRes.stderr).replace(/\\/g, "/");
    assert.match(pdfNumOut, /project\/REQ-001-demo\/REQ-001-demo\.pdf/);

    // Replacing srs.md with a directory produces a clean validation error instead of EISDIR crash
    const srsPath = path.join(dirCheck, "project", "REQ-001-demo", "srs.md");
    fs.unlinkSync(srsPath);
    fs.mkdirSync(srsPath);
    const checkDirDeliverable = runCli(dirCheck, ["check"]);
    assert.notEqual(checkDirDeliverable.status, 0);
    assert.match(checkDirDeliverable.stdout + checkDirDeliverable.stderr, /srs\.md 必須為檔案而非目錄/);
    assert.doesNotMatch(checkDirDeliverable.stderr, /EISDIR/);
  } finally {
    fs.rmSync(dirCheck, { recursive: true, force: true });
  }

  // 5. Bare REQ-001 renumber omits bogus "-req-001" suffix and uses sensible commit subjects
  const dirGit = makeTempDir("sa-spec-edge24-git-");
  try {
    const git = (args) => {
      const r = spawnSync("git", args, { cwd: dirGit, encoding: "utf8" });
      assert.equal(r.status, 0, `git ${args.join(" ")} failed: ${r.stderr || r.stdout}`);
      return (r.stdout || "").trim();
    };
    git(["init", "-b", "main"]);
    git(["config", "user.name", "Tester"]);
    git(["config", "user.email", "tester@example.com"]);

    assert.equal(runCli(dirGit, ["init", "--lang", "zh-TW"]).status, 0);
    git(["add", "."]);
    git(["commit", "-m", "chore: init"]);
    git(["branch", "feat/bare-req"]);
    git(["branch", "feat/slug-req"]);

    // Seed REQ-001-existing on main after branching side branches
    assert.equal(runCli(dirGit, ["new", "--name", "existing"]).status, 0);
    assert.equal(runCli(dirGit, ["finalize", "--name", "existing", "--auto-merge"]).status, 0);

    // Case A: bare REQ-001 without slug renumbers to REQ-002 (NOT REQ-002-req-001) even on case-insensitive FS
    git(["checkout", "feat/bare-req"]);
    assert.equal(runCli(dirGit, ["new", "--name", "bare-temp"]).status, 0);
    fs.renameSync(path.join(dirGit, "project", "bare-temp"), path.join(dirGit, "project", "REQ-001"));
    git(["add", "."]);
    git(["commit", "-m", "wip: bare REQ-001"]);

    const bareFin = runCli(dirGit, ["finalize", "--name", "REQ-001", "--no-merge"]);
    assert.equal(bareFin.status, 0, bareFin.stderr || bareFin.stdout);
    assert.equal(fs.existsSync(path.join(dirGit, "project", "REQ-002")), true);
    assert.equal(fs.existsSync(path.join(dirGit, "project", "REQ-002-req-001")), false);
    assert.equal(git(["log", "-1", "--pretty=%s"]), "docs(REQ-002): REQ-002 - 規格確認歸檔");

    // Case B: REQ-001-alpha finalized via --name REQ-001 uses "alpha" as commit subject (not redundant REQ-001)
    git(["checkout", "feat/slug-req"]);
    assert.equal(runCli(dirGit, ["new", "--name", "alpha"]).status, 0);
    fs.renameSync(path.join(dirGit, "project", "alpha"), path.join(dirGit, "project", "REQ-001-alpha"));
    git(["add", "."]);
    git(["commit", "-m", "wip: REQ-001-alpha"]);

    const alphaFin = runCli(dirGit, ["finalize", "--name", "REQ-001", "--no-merge"]);
    assert.equal(alphaFin.status, 0, alphaFin.stderr || alphaFin.stdout);
    assert.equal(fs.existsSync(path.join(dirGit, "project", "REQ-003-alpha")), true);
    assert.equal(git(["log", "-1", "--pretty=%s"]), "docs(REQ-003): alpha - 規格確認歸檔");
  } finally {
    fs.rmSync(dirGit, { recursive: true, force: true });
  }
});

test("#25 third-pass audit: strict init --lang, SRS placeholder/heading metadata, PDF inline/table edge cases, case-insensitive REQ-* & EISDIR guards", () => {
  const { extractSrsMetadata } = require("../src/i18n");

  // 1. init rejects unsupported --lang before writing any workspace files
  const badInitDir = makeTempDir("sa-spec-badlang25-");
  try {
    const res = runCli(badInitDir, ["init", "--lang", "fr"]);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /不支援的語言代碼/);
    assert.equal(fs.existsSync(path.join(badInitDir, "AGENTS.md")), false);
    assert.equal(fs.existsSync(path.join(badInitDir, "project")), false);
  } finally {
    fs.rmSync(badInitDir, { recursive: true, force: true });
  }

  // 2. extractSrsMetadata supports numbered headings, strips bare "SRS" title, and skips all 5 language TBD placeholders
  const bareTitleMeta = extractSrsMetadata("# REQ-001 SRS\n\n- 狀態：待確認\n\n## 1. 摘要\n待補充。\n真實摘要說明");
  assert.equal(bareTitleMeta.title, "");
  assert.equal(bareTitleMeta.description, "真實摘要說明");

  for (const ph of ["待補充。", "待補充.", "TBD.", "待补充.", "未定.", "미정."]) {
    const meta = extractSrsMetadata(`# REQ-001 Demo\n\n## Summary\n${ph}\n`);
    assert.equal(meta.description, "", `Expected empty description for placeholder ${ph}`);
  }

  // 3. PDF inline bold with underscores/asterisks & table row starting with inline code backticks
  const html = buildHtmlDocument(
    "Audit 25 PDF",
    [
      "Bold __user_id__ and intraword foo__bar__baz and **a * b**",
      "",
      "| Syntax | Purpose |",
      "|---|---|",
      "| `id` | Identifier |",
      "```code``` | Inline backtick cell should stay in table",
      "```js",
      "const fencedAfterTable = 1;",
      "```"
    ].join("\n")
  );
  assert.match(html, /<strong>user_id<\/strong>/);
  assert.match(html, /foo__bar__baz/);
  assert.match(html, /<strong>a \* b<\/strong>/);
  assert.match(html, /<tbody>[\s\S]*<code>code<\/code>[\s\S]*<\/tbody><\/table>/);
  assert.match(html, /<code class="language-js">const fencedAfterTable = 1;<\/code>/);

  // 4. Duplicate normalized IDs (REQ-1-a vs REQ-001-b), lowercase req-002-c, uml/*.puml dir guard, & EISDIR safety across commands
  const edgeDir = makeTempDir("sa-spec-edge25-");
  try {
    assert.equal(runCli(edgeDir, ["init", "--lang", "en"]).status, 0);
    assert.equal(runCli(edgeDir, ["new", "--id", "REQ-001", "--name", "alpha"]).status, 0);
    assert.equal(runCli(edgeDir, ["new", "--id", "REQ-002", "--name", "beta"]).status, 0);
    assert.equal(runCli(edgeDir, ["new", "--id", "REQ-003", "--name", "gamma"]).status, 0);

    // Case-insensitive directory + non-zero-padded numeric collision check
    fs.renameSync(path.join(edgeDir, "project", "REQ-002-beta"), path.join(edgeDir, "project", "REQ-1-beta"));
    fs.renameSync(path.join(edgeDir, "project", "REQ-003-gamma"), path.join(edgeDir, "project", "req-002-gamma"));

    const dupCheck = runCli(edgeDir, ["check"]);
    assert.notEqual(dupCheck.status, 0);
    assert.match(dupCheck.stdout, /REQ-001 重複出現在:.*REQ-1-beta/);

    // Next draft finalized must see lowercase req-002-gamma too and get REQ-003 (not colliding REQ-002)
    assert.equal(runCli(edgeDir, ["new", "--name", "next-feature"]).status, 0);
    const finNext = runCli(edgeDir, ["finalize", "--name", "next-feature"]);
    assert.equal(finNext.status, 0, finNext.stderr || finNext.stdout);
    assert.equal(fs.existsSync(path.join(edgeDir, "project", "REQ-003-next-feature")), true);

    // Replace uml/sequence.puml with a directory -> check reports both file type error and no valid .puml
    const mainPumlPath = path.join(edgeDir, "project", "REQ-003-next-feature", "uml", "sequence.puml");
    fs.unlinkSync(mainPumlPath);
    fs.mkdirSync(mainPumlPath);
    fs.unlinkSync(path.join(edgeDir, "project", "REQ-003-next-feature", "uml", "wireframe.puml"));
    const pumlDirCheck = runCli(edgeDir, ["check"]);
    assert.notEqual(pumlDirCheck.status, 0);
    assert.match(pumlDirCheck.stdout, /uml\/sequence\.puml 必須為檔案而非目錄/);
    assert.match(pumlDirCheck.stdout, /uml\/ 目錄內沒有任何 \.puml 檔案/);

    // Replace srs.md with a directory -> reindex and upgrade survive cleanly without EISDIR crash
    const srsDirPath = path.join(edgeDir, "project", "REQ-003-next-feature", "srs.md");
    fs.unlinkSync(srsDirPath);
    fs.mkdirSync(srsDirPath);
    const reindexRes = runCli(edgeDir, ["reindex"]);
    assert.equal(reindexRes.status, 0, reindexRes.stderr);
    const upgradeRes = runCli(edgeDir, ["upgrade", "--dry-run"]);
    assert.equal(upgradeRes.status, 0, upgradeRes.stderr);

    // Replace project/index.md and project/system-spec.md with dirs -> status/doctor/instructions do not throw EISDIR
    const idxPath = path.join(edgeDir, "project", "index.md");
    const specPath = path.join(edgeDir, "project", "system-spec.md");
    fs.unlinkSync(idxPath);
    fs.mkdirSync(idxPath);
    fs.unlinkSync(specPath);
    fs.mkdirSync(specPath);

    const statusRes = runCli(edgeDir, ["status"]);
    assert.notEqual(statusRes.status, 0);
    assert.doesNotMatch(statusRes.stderr, /EISDIR|ENOTDIR/);

    const doctorRes = runCli(edgeDir, ["doctor"]);
    assert.notEqual(doctorRes.status, 0);
    assert.doesNotMatch(doctorRes.stderr, /EISDIR|ENOTDIR/);

    const instRes = runCli(edgeDir, ["instructions", "--json"]);
    assert.equal(instRes.status, 0, instRes.stderr);
    const instParsed = JSON.parse(instRes.stdout);
    assert.equal(instParsed.context.initialized, false);
  } finally {
    fs.rmSync(edgeDir, { recursive: true, force: true });
  }
});

test("#26 remaining fs.existsSync guards: init path-type conflicts, skills/rules files, upgrade uml/wireframe conflicts", () => {
  // 1. init rejects directory at AGENTS.md and file at project/
  const dirConflict = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-26-init-"));
  try {
    fs.mkdirSync(path.join(dirConflict, "AGENTS.md"));
    const initAgentsDir = runCli(dirConflict, ["init", "--lang", "en"]);
    assert.notEqual(initAgentsDir.status, 0);
    assert.match(initAgentsDir.stderr, /目錄而非檔案/);

    fs.rmSync(path.join(dirConflict, "AGENTS.md"), { recursive: true, force: true });
    fs.rmSync(path.join(dirConflict, "project"), { recursive: true, force: true });
    fs.writeFileSync(path.join(dirConflict, "project"), "not a dir", "utf8");
    const initProjFile = runCli(dirConflict, ["init", "--lang", "en"]);
    assert.notEqual(initProjFile.status, 0);
    assert.match(initProjFile.stderr, /檔案而非目錄/);
  } finally {
    fs.rmSync(dirConflict, { recursive: true, force: true });
  }

  // 2. check --strict & instructions ignore regular files named skills/rules; upgrade handles uml file & wireframe dir safely
  const upgDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-26-upg-"));
  try {
    assert.equal(runCli(upgDir, ["init", "--lang", "zh-TW"]).status, 0);
    fs.writeFileSync(path.join(upgDir, "skills"), "not a legacy dir", "utf8");
    fs.writeFileSync(path.join(upgDir, "rules"), "not a legacy dir", "utf8");

    const strictRes = runCli(upgDir, ["check", "--strict"]);
    assert.equal(strictRes.status, 0, strictRes.stdout + strictRes.stderr);
    assert.doesNotMatch(strictRes.stdout, /舊版專案內置/);

    const reqUmlFile = path.join(upgDir, "project", "REQ-001-legacy");
    fs.mkdirSync(reqUmlFile, { recursive: true });
    fs.writeFileSync(path.join(reqUmlFile, "uml.puml"), "@startuml\n@enduml\n", "utf8");
    fs.writeFileSync(path.join(reqUmlFile, "uml"), "file blocking dir", "utf8");

    const reqWireDir = path.join(upgDir, "project", "REQ-002-ui");
    fs.mkdirSync(path.join(reqWireDir, "uml", "wireframe.puml"), { recursive: true });
    fs.writeFileSync(path.join(reqWireDir, "srs.md"), "# 登入畫面\n\n點擊按鈕\n", "utf8");

    const upgRes = runCli(upgDir, ["upgrade"]);
    assert.equal(upgRes.status, 0, upgRes.stderr);
    assert.doesNotMatch(upgRes.stderr, /ENOTDIR|EISDIR/);
    assert.match(upgRes.stdout, /已存在但為檔案而非目錄/);
    assert.match(upgRes.stdout, /線框圖/);
  } finally {
    fs.rmSync(upgDir, { recursive: true, force: true });
  }
});

test("#27 PDF renderHtmlToPdf path/status guards, --browser validation, and --split --output rejection", () => {
  const { renderHtmlToPdf } = require("../src/pdf");
  const pdfTmp = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-27-pdf-"));
  try {
    // 1. Invalid --browser path fails explicitly instead of silently falling back
    const badBrowserRes = renderHtmlToPdf("<h1>Hi</h1>", path.join(pdfTmp, "out.pdf"), path.join(pdfTmp, "missing-chrome"));
    assert.equal(badBrowserRes.ok, false);
    assert.match(badBrowserRes.error, /指定的瀏覽器路徑不存在或不是檔案/);

    // 2. Output path pointing to an existing directory is rejected
    const outDir = path.join(pdfTmp, "existing-dir");
    fs.mkdirSync(outDir);
    const dirOutRes = renderHtmlToPdf("<h1>Hi</h1>", outDir);
    assert.equal(dirOutRes.ok, false);
    assert.match(dirOutRes.error, /輸出路徑為目錄而非 PDF 檔案/);

    // 3. Failing browser executable does not falsely succeed when an older PDF file exists
    const fakeBrowser = path.join(pdfTmp, "fail-browser.sh");
    fs.writeFileSync(fakeBrowser, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    const stalePdf = path.join(pdfTmp, "stale.pdf");
    fs.writeFileSync(stalePdf, "%PDF-1.4\nstale\n", "utf8");
    const origPath = process.env.PATH;
    process.env.PATH = "";
    try {
      const failRes = renderHtmlToPdf("<h1>Hi</h1>", stalePdf, fakeBrowser);
      assert.equal(failRes.ok, false);
      assert.equal(fs.readFileSync(stalePdf, "utf8"), "%PDF-1.4\nstale\n");
    } finally {
      process.env.PATH = origPath;
    }

    // 4. CLI rejects --split or --all combined with --output
    assert.equal(runCli(pdfTmp, ["init", "--lang", "en"]).status, 0);
    assert.equal(runCli(pdfTmp, ["new", "--id", "REQ-001", "--name", "demo"]).status, 0);
    const splitOutRes = runCli(pdfTmp, ["pdf", "REQ-001", "--split", "--output", "out.pdf"]);
    assert.notEqual(splitOutRes.status, 0);
    assert.match(splitOutRes.stderr, /--split 與 --output 不能同時使用/);
    const allOutRes = runCli(pdfTmp, ["pdf", "--all", "--output", "out.pdf"]);
    assert.notEqual(allOutRes.status, 0);
    assert.match(allOutRes.stderr, /--all 與 --output 不能同時使用/);
  } finally {
    fs.rmSync(pdfTmp, { recursive: true, force: true });
  }
});

test("#28 instructions, rules, SKILL, and localized AGENTS enforce task brief, task checklist, and process/business checklists", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-28-checklist-"));
  try {
    assert.equal(runCli(tmpDir, ["init", "--lang", "zh-TW"]).status, 0);
    const agentsZhTw = fs.readFileSync(path.join(tmpDir, "AGENTS.md"), "utf8");
    assert.match(agentsZhTw, /任務清單/);
    assert.match(agentsZhTw, /流程檢查清單/);
    assert.match(agentsZhTw, /業務檢查清單/);

    const overviewJsonRes = runCli(tmpDir, ["instructions", "--json"]);
    assert.equal(overviewJsonRes.status, 0, overviewJsonRes.stderr);
    const overview = JSON.parse(overviewJsonRes.stdout);
    assert.ok(Array.isArray(overview.executionProtocol) && overview.executionProtocol.length >= 3);
    assert.equal(overview.stages.length, 8);
    for (const s of overview.stages) {
      assert.ok(Array.isArray(s.tasks) && s.tasks.length > 0, `${s.stage} missing tasks`);
      assert.ok(Array.isArray(s.processChecklist) && s.processChecklist.length > 0, `${s.stage} missing processChecklist`);
      assert.ok(Array.isArray(s.businessChecklist) && s.businessChecklist.length > 0, `${s.stage} missing businessChecklist`);
    }

    for (const stageName of ["init", "propose", "analyze", "commit", "deprecate", "restore", "pdf", "map"]) {
      const stageJsonRes = runCli(tmpDir, ["instructions", stageName, "--json"]);
      assert.equal(stageJsonRes.status, 0, stageJsonRes.stderr);
      const parsed = JSON.parse(stageJsonRes.stdout);
      assert.ok(Array.isArray(parsed.executionProtocol) && parsed.executionProtocol.length >= 3);
      assert.ok(Array.isArray(parsed.tasks) && parsed.tasks.length > 0);
      assert.ok(Array.isArray(parsed.processChecklist) && parsed.processChecklist.length > 0);
      assert.ok(Array.isArray(parsed.businessChecklist) && parsed.businessChecklist.length > 0);
      assert.match(parsed.skillDocument, /流程上檢查清單/);
      assert.match(parsed.skillDocument, /業務上檢查清單/);
    }

    const analyzeTextRes = runCli(tmpDir, ["instructions", "analyze"]);
    assert.equal(analyzeTextRes.status, 0, analyzeTextRes.stderr);
    assert.match(analyzeTextRes.stdout, /## 任務執行原則 \(Execution Protocol\)/);
    assert.match(analyzeTextRes.stdout, /## 任務清單 \(Task Checklist - analyze\)/);
    assert.match(analyzeTextRes.stdout, /## 流程檢查清單 \(Process Checklist\)/);
    assert.match(analyzeTextRes.stdout, /## 業務檢查清單 \(Business Checklist\)/);

    const reviewRes = runCli(tmpDir, ["rules", "review"]);
    assert.equal(reviewRes.status, 0, reviewRes.stderr);
    assert.match(reviewRes.stdout, /流程檢查清單（Process Checklist）/);
    assert.match(reviewRes.stdout, /業務檢查清單（Business Checklist）/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#29 cross-file contradiction detection in check and Git pre-commit hook management", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-29-guardrails-"));
  try {
    const initRes = runCli(tmpDir, ["init", "--hooks", "--lang", "zh-TW"]);
    assert.equal(initRes.status, 0, initRes.stderr);
    const hookPath = path.join(tmpDir, ".git", "hooks", "pre-commit");
    assert.equal(fs.existsSync(hookPath), true);
    const hookText = fs.readFileSync(hookPath, "utf8");
    assert.match(hookText, /sa-spec managed pre-commit hook/);
    assert.match(hookText, /sa-spec check --strict/);

    const statusRes = runCli(tmpDir, ["hooks", "status"]);
    assert.equal(statusRes.status, 0, statusRes.stderr);
    assert.match(statusRes.stdout, /已安裝 sa-spec pre-commit hook/);

    const removeRes = runCli(tmpDir, ["hooks", "remove"]);
    assert.equal(removeRes.status, 0, removeRes.stderr);
    assert.equal(fs.existsSync(hookPath), false);

    // Custom hook preservation
    fs.writeFileSync(hookPath, "#!/bin/sh\necho custom\n", { mode: 0o755 });
    const warnInstallRes = runCli(tmpDir, ["hooks", "install"]);
    assert.notEqual(warnInstallRes.status, 0);
    assert.match(warnInstallRes.stdout + warnInstallRes.stderr, /已存在自訂 pre-commit hook/);
    assert.match(fs.readFileSync(hookPath, "utf8"), /echo custom/);

    const warnRemoveRes = runCli(tmpDir, ["hooks", "remove"]);
    assert.notEqual(warnRemoveRes.status, 0);
    assert.equal(fs.existsSync(hookPath), true);

    assert.equal(runCli(tmpDir, ["hooks", "install", "--force"]).status, 0);
    assert.match(fs.readFileSync(hookPath, "utf8"), /sa-spec managed pre-commit hook/);

    // Cross-file contradictions in check
    assert.equal(runCli(tmpDir, ["new", "--id", "REQ-001", "--name", "contra"]).status, 0);
    const reqDir = path.join(tmpDir, "project", "REQ-001-contra");
    fs.writeFileSync(
      path.join(reqDir, "srs.md"),
      "# REQ-001 登入\n\n- 狀態：待確認\n\n## 摘要\n登入。\n\n## 功能需求\n登入。\n\n## 驗收條件\n通過。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqDir, "uml", "wireframe.puml"),
      "@startuml\nAlice -> Bob: Hi\n@enduml\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqDir, "openapi.yaml"),
      "# 無 API\nopenapi: 3.0.3\ninfo:\n  title: Demo\n  version: 0.1.0\npaths: {}\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqDir, "handoff.md"),
      [
        "# Handoff",
        "- 狀態：已審核",
        "## 6. API 契約",
        "- POST /api/login",
        "## 7. DB 變更",
        "- 無",
        "## 8. UI / 畫面規格",
        "- 無 UI 介面需求",
        "## 9. 驗收條件",
        "- 通過"
      ].join("\n"),
      "utf8"
    );

    const checkRes = runCli(tmpDir, ["check"]);
    assert.notEqual(checkRes.status, 0);
    assert.match(checkRes.stdout, /uml\/wireframe\.puml 必須使用 PlantUML Salt 語法/);
    assert.match(checkRes.stdout, /handoff\.md 標記無 UI 介面需求，但 uml\/wireframe\.puml 同時存在/);
    assert.match(checkRes.stdout, /srs\.md 狀態為「待確認」，但 handoff\.md 已標示為「已審核」/);
    assert.match(checkRes.stdout, /openapi\.yaml 標記無 API，但 handoff\.md 列出具體 API 端點/);

    // Reverse OpenAPI vs handoff contradiction
    fs.writeFileSync(
      path.join(reqDir, "openapi.yaml"),
      "openapi: 3.0.3\ninfo:\n  title: Demo\n  version: 0.1.0\npaths:\n  /api/login:\n    post:\n      responses:\n        '200':\n          description: ok\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqDir, "handoff.md"),
      [
        "# Handoff",
        "- 狀態：待確認",
        "## 6. API 契約",
        "- 無 API",
        "## 7. DB 變更",
        "- 無",
        "## 8. UI / 畫面規格",
        "- 參考 wireframe",
        "## 9. 驗收條件",
        "- 通過"
      ].join("\n"),
      "utf8"
    );
    const checkRevRes = runCli(tmpDir, ["check"]);
    assert.notEqual(checkRevRes.status, 0);
    assert.match(checkRevRes.stdout, /openapi\.yaml 已定義 API paths，但 handoff\.md 標記無 API/);

    // Japanese status contradiction (確認待ち vs 承認済み)
    fs.writeFileSync(
      path.join(reqDir, "srs.md"),
      "# REQ-001 ログイン\n\n- ステータス: 確認待ち\n\n## 概要\nログイン。\n\n## 機能要件\nログイン。\n\n## 受入条件\n合格。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqDir, "handoff.md"),
      [
        "# Handoff",
        "- ステータス: 承認済み",
        "## 6. API",
        "- POST /api/login",
        "## 7. データベース",
        "- なし",
        "## 8. UI",
        "- wireframe 参照",
        "## 9. 受入条件",
        "- 合格"
      ].join("\n"),
      "utf8"
    );
    const checkJaRes = runCli(tmpDir, ["check"]);
    assert.notEqual(checkJaRes.status, 0);
    assert.match(checkJaRes.stdout, /srs\.md 狀態為「確認待ち」，但 handoff\.md 已標示為「承認済み」/);

    // Actual git commit is blocked by installed pre-commit hook when check --strict fails
    const shimBinDir = path.join(tmpDir, ".shim-bin");
    fs.mkdirSync(shimBinDir, { recursive: true });
    const cliEntry = path.resolve(__dirname, "..", "bin", "sa-spec.js");
    fs.writeFileSync(
      path.join(shimBinDir, "sa-spec"),
      `#!/bin/sh\nexec "${process.execPath}" "${cliEntry}" "$@"\n`,
      { mode: 0o755 }
    );
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: tmpDir });
    execFileSync("git", ["config", "user.name", "Tester"], { cwd: tmpDir });
    execFileSync("git", ["add", "project", "AGENTS.md", "readme.md"], { cwd: tmpDir });
    const { spawnSync } = require("child_process");
    const blockedCommit = spawnSync("git", ["commit", "-m", "should be blocked"], {
      cwd: tmpDir,
      encoding: "utf8",
      env: { ...process.env, PATH: `${shimBinDir}:${process.env.PATH || ""}` }
    });
    assert.notEqual(blockedCommit.status, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#30 harness upgrades: check --json structured feedback, YAML structure check, and multi-REQ scope lock", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-30-harness-"));
  try {
    assert.equal(runCli(tmpDir, ["init", "--lang", "zh-TW"]).status, 0);
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: tmpDir });
    execFileSync("git", ["config", "user.name", "Tester"], { cwd: tmpDir });

    assert.equal(runCli(tmpDir, ["new", "--id", "REQ-001", "--name", "alpha"]).status, 0);
    assert.equal(runCli(tmpDir, ["new", "--id", "REQ-002", "--name", "beta"]).status, 0);
    execFileSync("git", ["add", "-A"], { cwd: tmpDir });
    execFileSync("git", ["commit", "-m", "baseline specs"], { cwd: tmpDir });

    // Clean state passes check --strict --json
    const cleanJsonRes = runCli(tmpDir, ["check", "--strict", "--json"]);
    assert.equal(cleanJsonRes.status, 0, cleanJsonRes.stderr);
    const cleanParsed = JSON.parse(cleanJsonRes.stdout);
    assert.equal(cleanParsed.ok, true);
    assert.equal(cleanParsed.scopeLock.ok, true);
    assert.deepEqual(cleanParsed.issues, []);

    // YAML tab indent + missing info + scalar-indent anomaly
    const req1Api = path.join(tmpDir, "project", "REQ-001-alpha", "openapi.yaml");
    fs.writeFileSync(
      req1Api,
      "openapi: 3.0.3\ninfo: BadScalar\n\tversion: 0.1.0\npaths: {}\n",
      "utf8"
    );
    const yamlJsonRes = runCli(tmpDir, ["check", "--json"]);
    assert.notEqual(yamlJsonRes.status, 0);
    const yamlParsed = JSON.parse(yamlJsonRes.stdout);
    assert.equal(yamlParsed.ok, false);
    assert.ok(yamlParsed.issues.some((it) => it.rule === "OPENAPI_YAML_INVALID" && it.fixHint));

    // Restore valid YAML (including sequence-of-objects like parameters), then modify BOTH committed REQ-001 and REQ-002 -> scope lock triggers on --strict
    fs.writeFileSync(
      req1Api,
      [
        "openapi: 3.0.3",
        "info:",
        "  title: Alpha",
        "  version: 0.1.0",
        "paths:",
        "  /items/{id}:",
        "    get:",
        "      parameters:",
        "        - name: id",
        "          in: path",
        "          required: true",
        "      responses:",
        "        '200':",
        "          description: ok",
        ""
      ].join("\n"),
      "utf8"
    );
    fs.appendFileSync(path.join(tmpDir, "project", "REQ-002-beta", "srs.md"), "\n<!-- touched -->\n", "utf8");

    const lockedRes = runCli(tmpDir, ["check", "--strict", "--json"]);
    assert.notEqual(lockedRes.status, 0);
    const lockedParsed = JSON.parse(lockedRes.stdout);
    assert.equal(lockedParsed.scopeLock.ok, false);
    assert.deepEqual(lockedParsed.scopeLock.modifiedReqDirs, ["REQ-001-alpha", "REQ-002-beta"]);
    assert.ok(lockedParsed.issues.some((it) => it.rule === "SCOPE_LOCK_MULTI_REQ"));

    // Explicit --allow-multi-req overrides scope lock
    const allowedRes = runCli(tmpDir, ["check", "--strict", "--json", "--allow-multi-req"]);
    assert.equal(allowedRes.status, 0, allowedRes.stderr);
    const allowedParsed = JSON.parse(allowedRes.stdout);
    assert.equal(allowedParsed.ok, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#31 OpenAPI 3.0.3 & PlantUML syntax pre-checks, cross-REQ impact index, pdf --html, and doctor env report", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-31-lint-impact-"));
  try {
    assert.equal(runCli(tmpDir, ["init", "--lang", "zh-TW"]).status, 0);
    const docRes = runCli(tmpDir, ["doctor"]);
    assert.equal(docRes.status, 0, docRes.stderr);
    assert.match(docRes.stdout, /PDF 瀏覽器:/);
    assert.match(docRes.stdout, /PlantUML CLI:/);

    assert.equal(runCli(tmpDir, ["new", "--id", "REQ-001", "--name", "auth"]).status, 0);
    assert.equal(runCli(tmpDir, ["new", "--id", "REQ-002", "--name", "order"]).status, 0);

    const req1Dir = path.join(tmpDir, "project", "REQ-001-auth");
    const req2Dir = path.join(tmpDir, "project", "REQ-002-order");

    // 1. OpenAPI contract + PlantUML syntax errors detected via check --json
    fs.writeFileSync(
      path.join(req1Dir, "openapi.yaml"),
      [
        "openapi: 3.0.3",
        "info:",
        "  title: Auth",
        "  version: 0.1.0",
        "paths:",
        "  users:",
        "    post:",
        "      requestBody:",
        "        content:",
        "          application/json:",
        "            schema:",
        "              $ref: '#/components/schemas/MissingReq'"
      ].join("\n"),
      "utf8"
    );
    fs.writeFileSync(path.join(req1Dir, "uml", "sequence.puml"), "@startuml\n' empty diagram\n@enduml\n", "utf8");
    fs.writeFileSync(
      path.join(req1Dir, "uml", "flow.puml"),
      "@startuml\npackage Auth {\n  [Login]\n@enduml\n",
      "utf8"
    );

    const badCheckRes = runCli(tmpDir, ["check", "--json"]);
    assert.notEqual(badCheckRes.status, 0);
    const badParsed = JSON.parse(badCheckRes.stdout);
    assert.ok(badParsed.issues.some((i) => i.rule === "OPENAPI_CONTRACT_INVALID" && /必須以 "\/" 開頭/.test(i.message)));
    assert.ok(badParsed.issues.some((i) => i.rule === "OPENAPI_CONTRACT_INVALID" && /缺少 responses/.test(i.message)));
    assert.ok(badParsed.issues.some((i) => i.rule === "OPENAPI_CONTRACT_INVALID" && /MissingReq/.test(i.message)));
    assert.ok(badParsed.issues.some((i) => i.rule === "PLANTUML_SYNTAX_INVALID" && /圖表內容為空/.test(i.message)));
    assert.ok(badParsed.issues.some((i) => i.rule === "PLANTUML_SYNTAX_INVALID" && /大括號不成對/.test(i.message)));

    // 2. Valid overlapping OpenAPI & DB tables across REQ-001 and REQ-002 -> impact & instructions analyze report collisions
    fs.rmSync(path.join(req1Dir, "uml", "flow.puml"), { force: true });
    fs.writeFileSync(path.join(req1Dir, "uml", "sequence.puml"), "@startuml\nAlice -> Bob: Auth\n@enduml\n", "utf8");
    const validApi = [
      "openapi: 3.0.3",
      "info:",
      "  title: Shared",
      "  version: 0.1.0",
      "paths:",
      "  /api/users:",
      "    get:",
      "      responses:",
      "        '200':",
      "          description: ok"
    ].join("\n");
    fs.writeFileSync(path.join(req1Dir, "openapi.yaml"), validApi, "utf8");
    fs.writeFileSync(path.join(req2Dir, "openapi.yaml"), validApi, "utf8");
    fs.writeFileSync(path.join(req1Dir, "db-schema.md"), "# DB\n\n## users\n\n- id\n", "utf8");
    fs.writeFileSync(path.join(req2Dir, "db-schema.md"), "# DB\n\n## Table: users\n\n- id\n", "utf8");

    const impactRes = runCli(tmpDir, ["impact", "--json"]);
    assert.equal(impactRes.status, 0, impactRes.stderr);
    const impact = JSON.parse(impactRes.stdout);
    assert.equal(impact.requirements.length, 2);
    assert.ok(impact.apiCollisions.some((c) => c.endpoint === "GET /api/users" && c.dirs.length === 2));
    assert.ok(impact.tableCollisions.some((c) => c.table === "users" && c.dirs.length === 2));

    const instAnalyzeRes = runCli(tmpDir, ["instructions", "analyze", "--json"]);
    assert.equal(instAnalyzeRes.status, 0, instAnalyzeRes.stderr);
    const instAnalyze = JSON.parse(instAnalyzeRes.stdout);
    assert.ok(instAnalyze.impactIndex && instAnalyze.impactIndex.apiCollisions.length === 1);

    // 3. Browserless pdf --html export works without Chrome
    const htmlMergedRes = runCli(tmpDir, ["pdf", "REQ-001", "--html"]);
    assert.equal(htmlMergedRes.status, 0, htmlMergedRes.stderr);
    const outMergedHtml = path.join(req1Dir, "REQ-001-auth.html");
    assert.equal(fs.existsSync(outMergedHtml), true);
    assert.match(fs.readFileSync(outMergedHtml, "utf8"), /<html/i);

    const htmlSingleRes = runCli(tmpDir, ["pdf", "project/REQ-001-auth/srs.md", "--html"]);
    assert.equal(htmlSingleRes.status, 0, htmlSingleRes.stderr);
    assert.equal(fs.existsSync(path.join(req1Dir, "srs.html")), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#32 default auto-merge + branch cleanup, --pr override, Approved placeholder completeness gate, and impact-filtered analyze", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-32-pr-gate-"));
  try {
    assert.equal(runCli(tmpDir, ["init", "--lang", "zh-TW"]).status, 0);
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: tmpDir });
    execFileSync("git", ["config", "user.name", "Tester"], { cwd: tmpDir });
    assert.match(fs.readFileSync(path.join(tmpDir, "project", "system-spec.md"), "utf8"), /合併策略：auto-merge/);

    execFileSync("git", ["add", "-A"], { cwd: tmpDir });
    execFileSync("git", ["commit", "-m", "init"], { cwd: tmpDir });
    const mainBranch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: tmpDir, encoding: "utf8" }).trim();

    // 1. finalize defaults to auto-merge + deletes merged feature branch; --pr skips merge
    assert.equal(runCli(tmpDir, ["new", "--name", "billing", "--branch"]).status, 0);
    const finPr = runCli(tmpDir, ["finalize", "--name", "billing", "--pr"]);
    assert.equal(finPr.status, 0, finPr.stderr);
    assert.match(finPr.stdout, /已略過自動合併/);
    assert.equal(
      execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: tmpDir, encoding: "utf8" }).trim(),
      "feat/billing"
    );

    const finAuto = runCli(tmpDir, ["finalize", "--name", "REQ-001"]);
    assert.equal(finAuto.status, 0, finAuto.stderr);
    assert.equal(
      execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: tmpDir, encoding: "utf8" }).trim(),
      mainBranch
    );
    const localBranches = execFileSync("git", ["branch", "--list", "feat/billing"], { cwd: tmpDir, encoding: "utf8" }).trim();
    assert.equal(localBranches, "", "feat/billing must be deleted after auto-merge");

    // 2. Approved status forbids template placeholders (待補充 / TBD)
    const reqDir = path.join(tmpDir, "project", "REQ-001-billing");
    fs.writeFileSync(
      path.join(reqDir, "srs.md"),
      "# REQ-001 計費\n\n- 狀態：已審核\n\n## 摘要\n計費。\n\n## 功能需求\n- 待補充。\n\n## 驗收條件\n通過。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqDir, "handoff.md"),
      [
        "# Handoff",
        "- 狀態：已審核",
        "## 6. API 契約",
        "- 無 API",
        "## 7. DB 變更",
        "- 無",
        "## 8. UI / 畫面規格",
        "- 參考 wireframe",
        "## 9. 驗收條件",
        "- 通過"
      ].join("\n"),
      "utf8"
    );
    const checkApprovedRes = runCli(tmpDir, ["check", "--strict", "--json"]);
    assert.notEqual(checkApprovedRes.status, 0);
    const approvedParsed = JSON.parse(checkApprovedRes.stdout);
    assert.ok(approvedParsed.issues.some((i) => i.rule === "APPROVED_HAS_PLACEHOLDER"));

    // 3. instructions analyze references impactIndex filtering
    const analyzeRes = runCli(tmpDir, ["instructions", "analyze"]);
    assert.equal(analyzeRes.status, 0, analyzeRes.stderr);
    assert.match(analyzeRes.stdout, /impactIndex/);
    assert.match(analyzeRes.stdout, /過濾出/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#33 examples/basic-login passes check --strict --json, and SKILL/AGENTS sync pr default + impact-filtered analyze", () => {
  const exampleDir = path.resolve(__dirname, "..", "examples", "basic-login");
  const checkRes = runCli(exampleDir, ["check", "--strict", "--json"]);
  assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
  const parsed = JSON.parse(checkRes.stdout);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.issues, []);

  const impactRes = runCli(exampleDir, ["impact", "--json"]);
  assert.equal(impactRes.status, 0, impactRes.stderr);
  const impact = JSON.parse(impactRes.stdout);
  assert.equal(impact.requirements.length, 2);
  assert.ok(impact.apiCollisions.some((c) => c.endpoint === "POST /api/v1/auth/login" && c.dirs.length === 2));
  assert.ok(impact.tableCollisions.some((c) => c.table === "users" && c.dirs.length === 2));

  const skillText = fs.readFileSync(path.resolve(__dirname, "..", "templates", "skills", "system-analysis", "SKILL.md"), "utf8");
  assert.match(skillText, /預設為 `auto-merge` 模式/);
  assert.match(skillText, /sa-spec revise --id REQ-xxx/);
  assert.match(skillText, /sa-spec impact/);

  const agentsTplText = fs.readFileSync(path.resolve(__dirname, "..", "templates", "AGENTS.md"), "utf8");
  assert.match(agentsTplText, /預設為 `auto-merge` 模式/);
  assert.match(agentsTplText, /sa-spec revise --id REQ-xxx/);
});

test("#34 main-branch finalize PR guard, OpenAPI parser edge cases, DB heading accuracy, unborn-branch push guard, and --no-ui", () => {
  const { inspectOpenApiPathsAndRefs, extractDbTables } = require("../src/validator");
  const { pushBranchToRemote } = require("../src/git");

  // 1. finalize on main/master without --auto-merge must NOT commit or push mainBranch
  const bareRemote = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-34-remote-"));
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-34-work-"));
  try {
    execFileSync("git", ["init", "--bare"], { cwd: bareRemote });
    execFileSync("git", ["symbolic-ref", "HEAD", "refs/heads/main"], { cwd: bareRemote });
    execFileSync("git", ["init", "-b", "main"], { cwd: workDir });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: workDir });
    execFileSync("git", ["config", "user.name", "Tester"], { cwd: workDir });
    execFileSync("git", ["remote", "add", "origin", bareRemote], { cwd: workDir });

    assert.equal(runCli(workDir, ["init", "--lang", "zh-TW"]).status, 0);
    execFileSync("git", ["add", "-A"], { cwd: workDir });
    execFileSync("git", ["commit", "-m", "init"], { cwd: workDir });
    execFileSync("git", ["push", "-u", "origin", "main"], { cwd: workDir });

    const beforeHead = execFileSync("git", ["rev-parse", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim();
    const beforeRemoteHead = execFileSync("git", ["rev-parse", "refs/heads/main"], { cwd: bareRemote, encoding: "utf8" }).trim();

    assert.equal(runCli(workDir, ["new", "--name", "direct-main"]).status, 0);
    const finOnMain = runCli(workDir, ["finalize", "--name", "direct-main", "--pr"]);
    assert.equal(finOnMain.status, 0, finOnMain.stderr);
    assert.match(finOnMain.stdout, /\[Git 保護\]/);
    assert.equal(fs.existsSync(path.join(workDir, "project", "REQ-001-direct-main", "srs.md")), true);

    const afterHead = execFileSync("git", ["rev-parse", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim();
    const afterRemoteHead = execFileSync("git", ["rev-parse", "refs/heads/main"], { cwd: bareRemote, encoding: "utf8" }).trim();
    assert.equal(afterHead, beforeHead, "main HEAD must not advance without --auto-merge");
    assert.equal(afterRemoteHead, beforeRemoteHead, "origin/main must not be pushed without --auto-merge");
  } finally {
    fs.rmSync(bareRemote, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  // 2. OpenAPI parser: colon custom-verb paths, PathItem sibling after method, nested components & quoted names
  const openapiSample = [
    "openapi: 3.0.3",
    "info:",
    "  title: Edge API",
    "  version: 0.1.0",
    "paths:",
    "  /api/v1/orders/{id}:cancel:",
    "    post:",
    "      requestBody:",
    "        content:",
    "          application/json:",
    "            schema:",
    "              $ref: '#/components/schemas/WrongLocation'",
    "      responses:",
    "        '200':",
    "          description: ok",
    "          content:",
    "            application/json:",
    "              schema:",
    "                $ref: '#/components/schemas/Login.Response'",
    "    parameters:",
    "      - name: id",
    "        in: path",
    "        WrongLocation: true",
    "        responses: fake",
    "    get:",
    "      summary: missing responses must still be caught after parameters sibling",
    "components:",
    "  schemas:",
    "    \"Login.Response\":",
    "      type: object",
    "  parameters:",
    "    WrongLocation:",
    "      name: x",
    "      in: query"
  ].join("\n");
  const inspected = inspectOpenApiPathsAndRefs(openapiSample);
  assert.deepEqual(inspected.invalidPathKeys, []);
  assert.deepEqual(inspected.endpoints, [
    "POST /api/v1/orders/{id}:cancel",
    "GET /api/v1/orders/{id}:cancel"
  ]);
  assert.deepEqual(inspected.missingResponses, [
    { path: "/api/v1/orders/{id}:cancel", method: "get" }
  ]);
  assert.deepEqual(inspected.missingRefs, [
    { section: "schemas", name: "WrongLocation" }
  ]);

  // 3. extractDbTables: reject English prose headings & capture numbered headings
  const dbSample = [
    "# REQ-001 DB Schema",
    "",
    "## Purpose & Scope",
    "## Data Retention Policy",
    "## Foreign Keys",
    "## User Table Design",
    "## 1. users",
    "### 2.1 Table: order_items",
    "### 3. 資料表：payments",
    "## 4. `audit_logs` (Audit trail)",
    "```sql",
    "CREATE TABLE IF NOT EXISTS public.webhooks (id BIGSERIAL PRIMARY KEY);",
    "```"
  ].join("\n");
  assert.deepEqual(extractDbTables(dbSample), [
    "audit_logs",
    "order_items",
    "payments",
    "users",
    "webhooks"
  ]);

  // 4. Unborn branch (0 commits) with remote does not fail push on new --branch or pushBranchToRemote
  const unbornRemote = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-34-unborn-rem-"));
  const unbornWork = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-34-unborn-work-"));
  try {
    execFileSync("git", ["init", "--bare"], { cwd: unbornRemote });
    assert.equal(runCli(unbornWork, ["init", "--lang", "en"]).status, 0);
    execFileSync("git", ["remote", "add", "origin", unbornRemote], { cwd: unbornWork });
    // Before any commit exists, pushBranchToRemote safely skips without src refspec error
    assert.equal(pushBranchToRemote(unbornWork, "origin", "feat/first-spec"), false);
    const newUnborn = runCli(unbornWork, ["new", "--name", "first-spec", "--branch", "--no-ui"]);
    assert.equal(newUnborn.status, 0, newUnborn.stderr);
    assert.doesNotMatch(newUnborn.stderr, /src refspec/);

    // 5. --no-ui skips wireframe.puml, marks localized no-UI note, and passes check --strict
    const draftDir = path.join(unbornWork, "project", "first-spec");
    assert.equal(fs.existsSync(path.join(draftDir, "uml", "wireframe.puml")), false);
    assert.match(fs.readFileSync(path.join(draftDir, "srs.md"), "utf8"), /No UI required/);
    assert.match(fs.readFileSync(path.join(draftDir, "handoff.md"), "utf8"), /No UI required/);

    const numberedNoUi = runCli(unbornWork, ["new", "--id", "REQ-001", "--name", "cron-job", "--no-ui"]);
    assert.equal(numberedNoUi.status, 0, numberedNoUi.stderr);
    const reqDir = path.join(unbornWork, "project", "REQ-001-cron-job");
    assert.equal(fs.existsSync(path.join(reqDir, "uml", "wireframe.puml")), false);
    assert.match(fs.readFileSync(path.join(reqDir, "handoff.md"), "utf8"), /No UI required/);

    // Custom-verb colon path & quoted component schema must pass full CLI check --strict --json
    fs.writeFileSync(
      path.join(reqDir, "openapi.yaml"),
      [
        "openapi: 3.0.3",
        "info:",
        "  title: Cron Job API",
        "  version: 0.1.0",
        "paths:",
        "  /api/v1/jobs/{id}:trigger:",
        "    post:",
        "      responses:",
        "        '200':",
        "          description: ok",
        "          content:",
        "            application/json:",
        "              schema:",
        "                $ref: '#/components/schemas/Job.Result'",
        "components:",
        "  schemas:",
        "    \"Job.Result\":",
        "      type: object",
        ""
      ].join("\n"),
      "utf8"
    );

    const strictCheck = runCli(unbornWork, ["check", "--strict", "--json"]);
    assert.equal(strictCheck.status, 0, strictCheck.stdout + strictCheck.stderr);
    const strictParsed = JSON.parse(strictCheck.stdout);
    assert.equal(strictParsed.ok, true);
    assert.deepEqual(strictParsed.issues, []);
  } finally {
    fs.rmSync(unbornRemote, { recursive: true, force: true });
    fs.rmSync(unbornWork, { recursive: true, force: true });
  }
});

test("#35 scc auto-merges + deletes local/remote feature branch, falls back on protected main, revises existing REQ-xxx without renumbering, and catches standalone/zh-CN placeholders", () => {
  const bareRemote = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-35-remote-"));
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-35-work-"));
  try {
    execFileSync("git", ["init", "--bare"], { cwd: bareRemote });
    execFileSync("git", ["symbolic-ref", "HEAD", "refs/heads/main"], { cwd: bareRemote });
    execFileSync("git", ["init", "-b", "main"], { cwd: workDir });
    execFileSync("git", ["config", "user.email", "sa@example.com"], { cwd: workDir });
    execFileSync("git", ["config", "user.name", "Senior SA"], { cwd: workDir });
    execFileSync("git", ["remote", "add", "origin", bareRemote], { cwd: workDir });

    assert.equal(runCli(workDir, ["init", "--lang", "zh-TW"]).status, 0);
    execFileSync("git", ["add", "-A"], { cwd: workDir });
    execFileSync("git", ["commit", "-m", "chore: init"], { cwd: workDir });
    execFileSync("git", ["push", "-u", "origin", "main"], { cwd: workDir });

    // 1. Default scc merges feat/checkout into main, pushes main, and deletes local + remote feat/checkout
    assert.equal(runCli(workDir, ["new", "--name", "checkout", "--branch", "--no-ui"]).status, 0);
    const remoteFeatBefore = execFileSync("git", ["branch", "--list", "feat/checkout"], { cwd: bareRemote, encoding: "utf8" }).trim();
    assert.match(remoteFeatBefore, /feat\/checkout/);

    const fin1 = runCli(workDir, ["finalize", "--name", "checkout"]);
    assert.equal(fin1.status, 0, fin1.stderr);
    assert.match(fin1.stdout, /已自動刪除已合併的本機分支: feat\/checkout/);
    assert.match(fin1.stdout, /已自動刪除遠端已合併分支: origin\/feat\/checkout/);
    assert.equal(execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim(), "main");
    assert.equal(execFileSync("git", ["branch", "--list", "feat/checkout"], { cwd: workDir, encoding: "utf8" }).trim(), "");
    assert.equal(execFileSync("git", ["branch", "--list", "feat/checkout"], { cwd: bareRemote, encoding: "utf8" }).trim(), "");

    // 2. Protected remote main branch: fallback keeps feat/profile on local + remote and resets local main cleanly
    const preReceivePath = path.join(bareRemote, "hooks", "pre-receive");
    fs.writeFileSync(
      preReceivePath,
      [
        "#!/bin/sh",
        "while read oldrev newrev refname; do",
        "  if [ \"$refname\" = \"refs/heads/main\" ]; then",
        "    echo \"Protected branch main: PR required\" >&2",
        "    exit 1",
        "  fi",
        "done",
        "exit 0",
        ""
      ].join("\n"),
      { encoding: "utf8", mode: 0o755 }
    );
    fs.chmodSync(preReceivePath, 0o755);

    const mainShaBeforeProtected = execFileSync("git", ["rev-parse", "main"], { cwd: workDir, encoding: "utf8" }).trim();
    assert.equal(runCli(workDir, ["new", "--name", "profile", "--branch", "--no-ui"]).status, 0);
    const finProtected = runCli(workDir, ["finalize", "--name", "profile"]);
    assert.equal(finProtected.status, 0, finProtected.stderr);
    assert.match(finProtected.stderr, /\[Git 保護退回\]/);
    assert.equal(execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim(), "feat/profile");
    assert.equal(execFileSync("git", ["rev-parse", "main"], { cwd: workDir, encoding: "utf8" }).trim(), mainShaBeforeProtected);
    assert.match(execFileSync("git", ["branch", "--list", "feat/profile"], { cwd: bareRemote, encoding: "utf8" }).trim(), /feat\/profile/);
    assert.equal(fs.existsSync(path.join(workDir, "project", "REQ-002-profile", "srs.md")), true);

    // Unblock main and finalize REQ-002-profile onto main
    fs.unlinkSync(preReceivePath);
    const fin2 = runCli(workDir, ["finalize", "--name", "REQ-002"]);
    assert.equal(fin2.status, 0, fin2.stderr);
    assert.equal(execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim(), "main");
    assert.equal(execFileSync("git", ["branch", "--list", "feat/profile"], { cwd: workDir, encoding: "utf8" }).trim(), "");

    // 3. Revise existing REQ-001 after REQ-002 exists: opens feat/REQ-001-checkout, resets Approved->Pending, preserves REQ-001 on finalize, and deletes branch
    const req1Srs = path.join(workDir, "project", "REQ-001-checkout", "srs.md");
    fs.writeFileSync(
      req1Srs,
      fs.readFileSync(req1Srs, "utf8").replace("- 狀態：待確認", "- 狀態：已審核"),
      "utf8"
    );
    execFileSync("git", ["add", "-A"], { cwd: workDir });
    execFileSync("git", ["commit", "-m", "docs(REQ-001): mark approved"], { cwd: workDir });
    execFileSync("git", ["push", "origin", "main"], { cwd: workDir });

    const revRes = runCli(workDir, ["revise", "--id", "REQ-001"]);
    assert.equal(revRes.status, 0, revRes.stderr);
    assert.equal(
      execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim(),
      "feat/REQ-001-checkout"
    );
    assert.match(
      execFileSync("git", ["branch", "--list", "feat/REQ-001-checkout"], { cwd: bareRemote, encoding: "utf8" }).trim(),
      /feat\/REQ-001-checkout/
    );
    assert.match(fs.readFileSync(req1Srs, "utf8"), /- 狀態：待確認/);

    fs.appendFileSync(req1Srs, "\n<!-- v0.2 revision: support Apple Pay -->\n", "utf8");
    const finRev = runCli(workDir, ["finalize", "--name", "REQ-001"]);
    assert.equal(finRev.status, 0, finRev.stderr);
    assert.match(finRev.stdout, /保留原編號 REQ-001/);
    assert.equal(fs.existsSync(path.join(workDir, "project", "REQ-001-checkout", "srs.md")), true);
    assert.equal(fs.existsSync(path.join(workDir, "project", "REQ-003-checkout")), false);
    assert.equal(execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim(), "main");
    assert.equal(execFileSync("git", ["branch", "--list", "feat/REQ-001-checkout"], { cwd: workDir, encoding: "utf8" }).trim(), "");
    assert.equal(execFileSync("git", ["branch", "--list", "feat/REQ-001-checkout"], { cwd: bareRemote, encoding: "utf8" }).trim(), "");
  } finally {
    fs.rmSync(bareRemote, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  // 4. Standalone placeholder line (db-schema.md) & Simplified Chinese 待补充 caught when Approved
  const cnDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-35-zhcn-"));
  try {
    assert.equal(runCli(cnDir, ["init", "--lang", "zh-CN"]).status, 0);
    assert.equal(runCli(cnDir, ["new", "--id", "REQ-001", "--name", "order", "--no-ui"]).status, 0);
    const cnReqDir = path.join(cnDir, "project", "REQ-001-order");
    // Fill srs.md & handoff.md completely and mark Approved, leaving db-schema.md with standalone "待补充."
    fs.writeFileSync(
      path.join(cnReqDir, "srs.md"),
      "# REQ-001 订单 SRS\n\n- 状态：已审核\n\n## 摘要\n订单建立。\n\n## 功能需求\n- 建立订单。\n\n## 验收条件\n- 成功。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(cnReqDir, "handoff.md"),
      "# Handoff\n\n- 状态：已审核\n\n## API 契约\n- 无 API 需求\n\n## DB 变更\n- orders\n\n## UI / 界面规格\n无 UI 界面需求。\n\n## 验收条件\n- 成功\n",
      "utf8"
    );
    const cnCheck = runCli(cnDir, ["check", "--strict", "--json"]);
    assert.notEqual(cnCheck.status, 0);
    const cnParsed = JSON.parse(cnCheck.stdout);
    assert.ok(
      cnParsed.issues.some((i) => i.rule === "APPROVED_HAS_PLACEHOLDER" && /db-schema\.md/.test(i.file)),
      "untouched standalone 待补充. in db-schema.md must be flagged when Approved"
    );
  } finally {
    fs.rmSync(cnDir, { recursive: true, force: true });
  }
});

test("#36 revise anchors to main (no unrelated feature leak) & aborts on checkout failure, --revise= works, empty extractMergeStrategy defaults to auto-merge, indented @enduml allowed, detectMainBranch ignores tag, and offline fallback message", () => {
  const { detectMainBranch } = require("../src/git");

  // 1. Empty string extractMergeStrategy matches auto-merge default
  assert.equal(extractMergeStrategy(""), "auto-merge");
  assert.equal(extractMergeStrategy(null), "auto-merge");

  const bareRemote = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-36-remote-"));
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-36-work-"));
  try {
    execFileSync("git", ["init", "--bare"], { cwd: bareRemote });
    execFileSync("git", ["symbolic-ref", "HEAD", "refs/heads/main"], { cwd: bareRemote });
    execFileSync("git", ["init", "-b", "master"], { cwd: workDir });
    execFileSync("git", ["config", "user.email", "sa@example.com"], { cwd: workDir });
    execFileSync("git", ["config", "user.name", "Senior SA"], { cwd: workDir });
    execFileSync("git", ["remote", "add", "origin", bareRemote], { cwd: workDir });

    assert.equal(runCli(workDir, ["init", "--lang", "zh-TW"]).status, 0);
    execFileSync("git", ["add", "-A"], { cwd: workDir });
    execFileSync("git", ["commit", "-m", "chore: init"], { cwd: workDir });
    execFileSync("git", ["push", "-u", "origin", "master"], { cwd: workDir });

    // 2. Tag named "main" must NOT fool detectMainBranch when real branch is "master"
    execFileSync("git", ["tag", "main"], { cwd: workDir });
    assert.equal(detectMainBranch(workDir), "master");

    // Seed REQ-001-login on master (with indented @enduml to verify Fix #5)
    assert.equal(runCli(workDir, ["new", "--name", "login", "--branch", "--no-ui"]).status, 0);
    const pumlDraft = path.join(workDir, "project", "login", "uml", "sequence.puml");
    fs.writeFileSync(pumlDraft, "@startuml\n  Alice -> Bob : Login\n  @enduml\n", "utf8");
    const finLogin = runCli(workDir, ["finalize", "--name", "login"]);
    assert.equal(finLogin.status, 0, finLogin.stderr);

    const checkIndented = runCli(workDir, ["check", "--strict", "--json"]);
    assert.equal(checkIndented.status, 0, checkIndented.stdout + checkIndented.stderr);

    // 3. Running revise from an unrelated feature branch (feat/other) must anchor to master, NOT carry feat/other commits
    assert.equal(runCli(workDir, ["new", "--name", "other", "--branch", "--no-ui"]).status, 0);
    fs.writeFileSync(path.join(workDir, "unrelated-wip.txt"), "do not leak\n", "utf8");
    execFileSync("git", ["add", "unrelated-wip.txt"], { cwd: workDir });
    execFileSync("git", ["commit", "-m", "wip: unrelated feature"], { cwd: workDir });

    // Also verifies --revise=REQ-001 syntax via "new"
    const revEqRes = runCli(workDir, ["new", "--revise=REQ-001"]);
    assert.equal(revEqRes.status, 0, revEqRes.stderr);
    assert.equal(
      execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim(),
      "feat/REQ-001-login"
    );
    assert.equal(
      fs.existsSync(path.join(workDir, "unrelated-wip.txt")),
      false,
      "revise branch must be created from master, not leak commits from feat/other"
    );

    // 4. revise aborts cleanly on checkout failure without modifying wrong branch files
    execFileSync("git", ["checkout", "master"], { cwd: workDir });
    const req1Srs = path.join(workDir, "project", "REQ-001-login", "srs.md");
    fs.writeFileSync(req1Srs, fs.readFileSync(req1Srs, "utf8").replace("- 狀態：待確認", "- 狀態：已審核"), "utf8");
    execFileSync("git", ["add", "-A"], { cwd: workDir });
    execFileSync("git", ["commit", "-m", "docs(REQ-001): approved on master"], { cwd: workDir });
    execFileSync("git", ["push", "origin", "master"], { cwd: workDir });

    // Make conflicting dirty edit on master vs feat/REQ-001-login so checkout fails
    fs.appendFileSync(req1Srs, "\n<!-- dirty conflict -->\n", "utf8");
    const failedRev = runCli(workDir, ["revise", "--id", "REQ-001"]);
    assert.notEqual(failedRev.status, 0);
    assert.equal(
      execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim(),
      "master"
    );
    assert.match(fs.readFileSync(req1Srs, "utf8"), /- 狀態：已審核/, "must not mutate master srs.md when checkout fails");
    execFileSync("git", ["checkout", "--", "project/REQ-001-login/srs.md"], { cwd: workDir });
    execFileSync("git", ["branch", "-D", "feat/REQ-001-login"], { cwd: workDir });

    // 5. Offline / broken remote distinguishes network/auth failure from protected-branch PR fallback
    execFileSync("git", ["remote", "set-url", "origin", path.join(workDir, "nonexistent-remote-repo")], { cwd: workDir });
    assert.equal(runCli(workDir, ["new", "--name", "offline-spec", "--branch", "--no-ui"]).status, 0);
    const finOffline = runCli(workDir, ["finalize", "--name", "offline-spec"]);
    assert.equal(finOffline.status, 0, finOffline.stderr);
    assert.match(finOffline.stderr, /\[Git 網路\/權限退回\]/);
    assert.doesNotMatch(finOffline.stderr, /請改以 PR 方式合併/);
    assert.equal(
      execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workDir, encoding: "utf8" }).trim(),
      "feat/offline-spec"
    );
  } finally {
    fs.rmSync(bareRemote, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test("#37 sa-spec map: 1-hop/2-hop blast radius, FK & REQ-ref edges, risk scoring, --focus, --puml, --html, and auto-checks on new/revise/analyze/finalize", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-37-map-"));
  try {
    execFileSync("git", ["init", "-b", "main"], { cwd: tmpDir });
    execFileSync("git", ["config", "user.email", "sa@example.com"], { cwd: tmpDir });
    execFileSync("git", ["config", "user.name", "SA"], { cwd: tmpDir });

    assert.equal(runCli(tmpDir, ["init", "--lang", "zh-TW"]).status, 0);
    execFileSync("git", ["add", "-A"], { cwd: tmpDir });
    execFileSync("git", ["commit", "-m", "init"], { cwd: tmpDir });

    // Create 3-node chain: REQ-001 (users, auth) <--FK-- REQ-002 (orders -> users, shared orders) <--shared table-- REQ-003 (invoices + orders, payment)
    assert.equal(runCli(tmpDir, ["new", "--id", "REQ-001", "--name", "auth", "--no-ui"]).status, 0);
    const req1 = path.join(tmpDir, "project", "REQ-001-auth");
    fs.writeFileSync(
      path.join(req1, "srs.md"),
      "# REQ-001 會員認證 SRS\n\n- 狀態：已審核\n- 使用者/角色：一般會員、系統管理員\n\n## 摘要\nJWT 登入驗證與權限控管。\n\n## 功能需求\n- 使用 JWT 驗證。\n\n## 驗收條件\n- 通過。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req1, "openapi.yaml"),
      "openapi: 3.0.3\ninfo:\n  title: Auth\n  version: 0.1.0\npaths:\n  /api/v1/auth/login:\n    post:\n      responses:\n        '200':\n          description: ok\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req1, "db-schema.md"),
      "# REQ-001 DB\n\n## users\n```sql\nCREATE TABLE users (id BIGSERIAL PRIMARY KEY, password_hash TEXT NOT NULL);\n```\n",
      "utf8"
    );

    assert.equal(runCli(tmpDir, ["new", "--id", "REQ-002", "--name", "orders", "--no-ui"]).status, 0);
    const req2 = path.join(tmpDir, "project", "REQ-002-orders");
    fs.writeFileSync(
      path.join(req2, "srs.md"),
      "# REQ-002 訂單管理 SRS\n\n- 狀態：已審核\n- 使用者/角色：一般會員\n\n## 摘要\n依賴 REQ-001 驗證後建立訂單。\n\n## 功能需求\n- 建立訂單。\n\n## 驗收條件\n- 通過。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req2, "openapi.yaml"),
      "openapi: 3.0.3\ninfo:\n  title: Orders\n  version: 0.1.0\npaths:\n  /api/v1/orders:\n    post:\n      responses:\n        '201':\n          description: created\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req2, "db-schema.md"),
      "# REQ-002 DB\n\n## orders\n```sql\nCREATE TABLE orders (id BIGSERIAL PRIMARY KEY, user_id BIGINT REFERENCES users(id));\n```\n",
      "utf8"
    );

    assert.equal(runCli(tmpDir, ["new", "--id", "REQ-003", "--name", "billing", "--no-ui"]).status, 0);
    const req3 = path.join(tmpDir, "project", "REQ-003-billing");
    fs.writeFileSync(
      path.join(req3, "srs.md"),
      "# REQ-003 金流帳單 <script>alert(1)</script> SRS\n\n- 狀態：待確認\n\n## 摘要\n透過 Stripe 與 Webhook 處理付款與退款。\n\n## 功能需求\n- 扣款。\n\n## 驗收條件\n- 通過。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req3, "openapi.yaml"),
      "openapi: 3.0.3\ninfo:\n  title: Billing\n  version: 0.1.0\npaths:\n  /api/v1/payments:\n    post:\n      responses:\n        '200':\n          description: ok\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req3, "db-schema.md"),
      "# REQ-003 DB\n\n## orders\n- 更新付款狀態\n\n## invoices\n- id\n",
      "utf8"
    );

    execFileSync("git", ["add", "-A"], { cwd: tmpDir });
    execFileSync("git", ["commit", "-m", "seed 3 reqs"], { cwd: tmpDir });

    // 1. Full map JSON verifies 1-hop & 2-hop transitive blast radius + roles/externals/risk scoring
    const mapJsonRes = runCli(tmpDir, ["map", "--json"]);
    assert.equal(mapJsonRes.status, 0, mapJsonRes.stderr);
    const mapData = JSON.parse(mapJsonRes.stdout);
    assert.equal(mapData.summary.totalRequirements, 3);
    const r1 = mapData.requirements.find((r) => r.dir === "REQ-001-auth");
    const r3 = mapData.requirements.find((r) => r.dir === "REQ-003-billing");
    assert.deepEqual(r1.directNeighbors, ["REQ-002-orders"]);
    assert.deepEqual(r1.indirectNeighbors, [{ dir: "REQ-003-billing", via: "REQ-002-orders" }]);
    assert.ok(r1.roles.includes("一般會員"));
    assert.ok(r3.externals.includes("Stripe") && r3.externals.includes("Webhook"));
    assert.ok(r3.riskScore >= 50 && (r3.riskLevel === "HIGH" || r3.riskLevel === "MEDIUM"));

    // 2. --focus works for REQ, DB table, and API path; unknown target exits non-zero
    const focusReq = runCli(tmpDir, ["map", "--focus", "REQ-001", "--json"]);
    assert.equal(focusReq.status, 0, focusReq.stderr);
    const focusReqParsed = JSON.parse(focusReq.stdout);
    assert.equal(focusReqParsed.focus.targetType, "requirement");
    assert.deepEqual(focusReqParsed.focus.directAffected, ["REQ-002-orders"]);
    assert.deepEqual(focusReqParsed.focus.indirectAffected, [{ dir: "REQ-003-billing", via: "REQ-002-orders" }]);

    const focusTbl = runCli(tmpDir, ["map", "--focus", "orders"]);
    assert.equal(focusTbl.status, 0, focusTbl.stderr);
    assert.match(focusTbl.stdout, /目標類型: table/);
    assert.match(focusTbl.stdout, /REQ-002-orders, REQ-003-billing/);
    assert.match(focusTbl.stdout, /REQ-001-auth/);

    const focusApi = runCli(tmpDir, ["map", "--focus", "/api/v1/auth/login"]);
    assert.equal(focusApi.status, 0, focusApi.stderr);
    assert.match(focusApi.stdout, /目標類型: api/);

    const focusMiss = runCli(tmpDir, ["map", "--focus", "nonexistent-xyz"]);
    assert.notEqual(focusMiss.status, 0);

    // 3. --puml generates valid single-diagram @startmindmap and --html generates XSS-safe interactive HTML
    const pumlRes = runCli(tmpDir, ["map", "--puml"]);
    assert.equal(pumlRes.status, 0, pumlRes.stderr);
    const pumlPath = path.join(tmpDir, "project", "mindmap.puml");
    const pumlText = fs.readFileSync(pumlPath, "utf8");
    assert.match(pumlText, /^@startmindmap/m);
    assert.match(pumlText, /^@endmindmap/m);
    assert.match(pumlText, /REQ-001-auth/);
    assert.match(pumlText, /核心共享資料表/);

    const htmlRes = runCli(tmpDir, ["map", "--html"]);
    assert.equal(htmlRes.status, 0, htmlRes.stderr);
    const htmlPath = path.join(tmpDir, "project", "risk-map.html");
    const htmlText = fs.readFileSync(htmlPath, "utf8");
    assert.match(htmlText, /<!DOCTYPE html>/i);
    assert.match(htmlText, /<svg id="svg"/);
    assert.doesNotMatch(htmlText, /<script>alert\(1\)<\/script>/, "embedded JSON/HTML must escape </script>");

    // 4. Auto-checks fire on new, revise, instructions analyze, and finalize refreshes existing project/mindmap.puml
    fs.rmSync(htmlPath, { force: true });
    execFileSync("git", ["add", "project/mindmap.puml"], { cwd: tmpDir });
    execFileSync("git", ["commit", "-m", "track mindmap"], { cwd: tmpDir });

    const newRes = runCli(tmpDir, ["new", "--name", "orders-export", "--branch", "--no-ui"]);
    assert.equal(newRes.status, 0, newRes.stderr);
    assert.match(newRes.stdout, /\[關聯與風險預檢\]/);
    assert.match(newRes.stdout, /REQ-002-orders/);

    const finRes = runCli(tmpDir, ["finalize", "--name", "orders-export"]);
    assert.equal(finRes.status, 0, finRes.stderr);
    assert.match(finRes.stdout, /已同步更新關聯與風險心智圖: project\/mindmap\.puml/);
    assert.match(fs.readFileSync(pumlPath, "utf8"), /REQ-004-orders-export/);

    const revRes = runCli(tmpDir, ["revise", "--id", "REQ-001"]);
    assert.equal(revRes.status, 0, revRes.stderr);
    assert.match(revRes.stdout, /\[修訂關聯與風險檢查\]/);
    assert.match(revRes.stdout, /REQ-002-orders/);
    assert.match(revRes.stdout, /REQ-003-billing/);

    const instAnalyze = runCli(tmpDir, ["instructions", "analyze", "--json"]);
    assert.equal(instAnalyze.status, 0, instAnalyze.stderr);
    const instParsed = JSON.parse(instAnalyze.stdout);
    assert.ok(instParsed.riskMap && instParsed.riskMap.summary.totalRequirements === 4);

    // 5. examples/basic-login live risk map reports HIGH risk on shared login API & users table
    const exampleMapRes = runCli(path.resolve(__dirname, "..", "examples", "basic-login"), ["map", "--json"]);
    assert.equal(exampleMapRes.status, 0, exampleMapRes.stderr);
    const exampleMap = JSON.parse(exampleMapRes.stdout);
    assert.equal(exampleMap.summary.highRiskCount, 2);

    // 6. spec:map (spm) AI Chat shorthand works via instructions & appears in SKILL / all localized AGENTS
    const instSpm = runCli(tmpDir, ["instructions", "spm", "--json"]);
    assert.equal(instSpm.status, 0, instSpm.stderr);
    const spmParsed = JSON.parse(instSpm.stdout);
    assert.equal(spmParsed.stage, "map");
    assert.equal(spmParsed.command, "spec:map (spm)");
    assert.ok(spmParsed.riskMap && spmParsed.riskMap.summary.totalRequirements === 4);

    const instSpecMap = runCli(tmpDir, ["instructions", "spec:map", "--json"]);
    assert.equal(instSpecMap.status, 0, instSpecMap.stderr);
    assert.equal(JSON.parse(instSpecMap.stdout).stage, "map");

    const { buildLocalizedAgentsMarkdown } = require("../src/i18n");
    for (const lang of ["zh-TW", "en", "zh-CN", "ja", "ko"]) {
      const agentsMd = buildLocalizedAgentsMarkdown(lang, path.resolve(__dirname, "..", "templates"));
      assert.match(agentsMd, /spec:map/);
      assert.match(agentsMd, /spm/);
      assert.match(agentsMd, /Subagent/i);
    }

    const instAnalyzeSubagent = runCli(tmpDir, ["instructions", "analyze", "--json"]);
    assert.equal(instAnalyzeSubagent.status, 0, instAnalyzeSubagent.stderr);
    const analyzeParsed = JSON.parse(instAnalyzeSubagent.stdout);
    assert.ok(analyzeParsed.steps.some((s) => /Subagent/i.test(s)));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#38 regression audit fixes: mindmap PlantUML colors, table FK & case-insensitive map, fetch --prune revise, new --branch isolation, finalize gate + hook renumber, bidirectional status/UI/YAML checks, and SVG/README consistency", () => {
  const { validateSingleRequirementDir } = require("../src/validator");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-38-audit-"));
  const bareRemote = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-38-remote-"));
  const cloneB = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-38-cloneb-"));

  try {
    // 1. map --puml bracketed colors + case-insensitive tables + table-row FK + English HTML localization + --stdout conflict
    const enDir = path.join(tmpDir, "en-map");
    fs.mkdirSync(enDir, { recursive: true });
    assert.equal(runCli(enDir, ["init", "--lang", "en"]).status, 0);
    assert.equal(runCli(enDir, ["new", "--id", "REQ-001", "--name", "users", "--no-ui"]).status, 0);
    assert.equal(runCli(enDir, ["new", "--id", "REQ-002", "--name", "orders", "--no-ui"]).status, 0);

    fs.writeFileSync(
      path.join(enDir, "project", "REQ-001-users", "db-schema.md"),
      "# REQ-001 DB\n\n## Users\n- id BIGINT PK\n\n## Accounts\n- id BIGINT PK\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(enDir, "project", "REQ-002-orders", "db-schema.md"),
      "# REQ-002 DB\n\n## orders\n- id BIGINT\n\n### Constraints\n| Type | Name | Column | Note |\n|---|---|---|---|\n| FK | fk_orders_user | user_id | references users.id |\n\n## `accounts`\n- link billing account\n",
      "utf8"
    );

    const pumlOut = runCli(enDir, ["map", "--puml", "--stdout"]);
    assert.equal(pumlOut.status, 0, pumlOut.stderr);
    assert.match(pumlOut.stdout, /\*\*\[#[0-9A-F]{6}\]/i);
    assert.match(pumlOut.stdout, /\*\*\*\[#[0-9A-F]{6}\]/i);
    assert.doesNotMatch(pumlOut.stdout, /^\*{2,3}#[0-9A-F]{6}/im);

    // Verify local plantuml renders the generated @startmindmap if installed
    const whichPlantuml = spawnSync(process.platform === "win32" ? "where" : "which", ["plantuml"], { encoding: "utf8" });
    if (whichPlantuml.status === 0 && (whichPlantuml.stdout || "").trim()) {
      const pumlSvgRes = spawnSync("plantuml", ["-tsvg", "-pipe"], {
        input: pumlOut.stdout,
        encoding: "utf8",
        timeout: 15000
      });
      assert.equal(pumlSvgRes.status, 0, `plantuml failed: ${pumlSvgRes.stderr}`);
      assert.match(pumlSvgRes.stdout, /<svg[\s\S]*data-diagram-type="MINDMAP"/i);
    }

    const mapJson = JSON.parse(runCli(enDir, ["map", "--json"]).stdout);
    assert.equal(mapJson.lang, "en");
    assert.equal(mapJson.sharedTables.length, 1);
    assert.equal(mapJson.edges.some((e) => e.type === "foreign_key" && /Users/i.test(e.via)), true);

    assert.equal(runCli(enDir, ["map", "--html"]).status, 0);
    const htmlMap = fs.readFileSync(path.join(enDir, "project", "risk-map.html"), "utf8");
    assert.match(htmlMap, /<html lang="en">/);
    assert.match(htmlMap, /Project Risk Overview/);

    const stdoutConflict = runCli(enDir, ["map", "--puml", "--html", "--stdout"]);
    assert.notEqual(stdoutConflict.status, 0);

    // 2. Validator: multi-line YAML scalar allowed, reverse & db-schema status contradictions caught, UI false pos/neg fixed
    const valDir = path.join(tmpDir, "val-checks");
    fs.mkdirSync(valDir, { recursive: true });
    assert.equal(runCli(valDir, ["init", "--lang", "zh-TW"]).status, 0);
    assert.equal(runCli(valDir, ["new", "--id", "REQ-001", "--name", "checks"]).status, 0);
    const reqCheckDir = path.join(valDir, "project", "REQ-001-checks");
    fs.writeFileSync(
      path.join(reqCheckDir, "openapi.yaml"),
      "openapi: 3.0.3\ninfo:\n  title: MultiLine\n  version: 0.1.0\n  description: First line summary that\n    continues cleanly on next line\npaths:\n  /ping:\n    get:\n      responses:\n        '200':\n          description: ok\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqCheckDir, "srs.md"),
      "# REQ-001 Checks SRS\n\n- 狀態：已審核\n\n## 摘要\n確認完成。\n\n## 功能需求\n- Ping。\n\n## 驗收條件\n- 通過。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqCheckDir, "handoff.md"),
      "# REQ-001 Checks Handoff\n\n- 狀態：待確認\n\n## API 契約\n- GET /ping\n\n## DB 變更\n- 無 DB 需求\n\n## UI / 畫面規格\n- 頁面佈局參照 uml/wireframe.puml（背景排程不需彈窗，無 UI 彈窗）\n\n## 驗收條件\n- 通過\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(reqCheckDir, "db-schema.md"),
      "# REQ-001 DB\n\n- 狀態：待確認\n\n## 摘要\n無 DB 需求。\n",
      "utf8"
    );
    const revIssues = validateSingleRequirementDir(reqCheckDir, "REQ-001-checks");
    assert.equal(revIssues.some((i) => /YAML 結構異常/.test(i.msg)), false, "multi-line YAML scalar must not false-positive");
    assert.equal(revIssues.some((i) => /handoff\.md 標記無 UI/.test(i.msg)), false, "affirmative wireframe ref must not false-positive");
    assert.equal(revIssues.some((i) => /handoff\.md 仍為「待確認」/.test(i.msg)), true, "reverse srs Approved vs handoff Pending must trigger");
    assert.equal(revIssues.some((i) => /db-schema\.md 狀態為「待確認」/.test(i.msg)), true, "srs Approved vs db-schema Pending must trigger");

    fs.writeFileSync(
      path.join(reqCheckDir, "handoff.md"),
      "# REQ-001 Checks Handoff\n\n- 狀態：已審核\n\n## API 契約\n- GET /ping\n\n## DB 變更\n- 無 DB 需求\n\n## UI / 畫面規格\n- 純後端無 UI，不需 uml/wireframe.puml\n\n## 驗收條件\n- 通過\n",
      "utf8"
    );
    const negatedNoUiIssues = validateSingleRequirementDir(reqCheckDir, "REQ-001-checks");
    assert.equal(negatedNoUiIssues.some((i) => /handoff\.md 標記無 UI/.test(i.msg)), true, "negated wireframe ref with wireframe.puml present must trigger");

    // 3. Git workflow fixes: new --branch isolation + checkout abort, fetch --prune in revise, revise resets db-schema + backticks, finalize pre-check gate + renumber scope-lock + pre-commit hook
    execFileSync("git", ["init", "--bare"], { cwd: bareRemote });
    execFileSync("git", ["symbolic-ref", "HEAD", "refs/heads/main"], { cwd: bareRemote });
    const workA = path.join(tmpDir, "work-a");
    fs.mkdirSync(workA, { recursive: true });
    execFileSync("git", ["init", "-b", "main"], { cwd: workA });
    execFileSync("git", ["config", "user.email", "sa@example.com"], { cwd: workA });
    execFileSync("git", ["config", "user.name", "SA"], { cwd: workA });
    execFileSync("git", ["remote", "add", "origin", bareRemote], { cwd: workA });

    const shimBinDir = path.join(tmpDir, ".shim-bin");
    fs.mkdirSync(shimBinDir, { recursive: true });
    const cliEntry = path.resolve(__dirname, "..", "bin", "sa-spec.js");
    fs.writeFileSync(
      path.join(shimBinDir, "sa-spec"),
      `#!/bin/sh\nexec "${process.execPath}" "${cliEntry}" "$@"\n`,
      { mode: 0o755 }
    );

    const shimEnv = { ...process.env, SA_SPEC_NO_UML_NET: "1", SA_SPEC_NO_UI_REGISTER: "1", PATH: `${shimBinDir}:${process.env.PATH || ""}` };
    const runWorkACli = (cliArgs) =>
      spawnSync(process.execPath, [CLI_PATH, ...cliArgs], { cwd: workA, encoding: "utf8", env: shimEnv });

    assert.equal(runWorkACli(["init", "--lang", "zh-TW", "--hooks"]).status, 0);
    execFileSync("git", ["add", "-A"], { cwd: workA });
    execFileSync("git", ["commit", "-m", "chore: init"], { cwd: workA, env: shimEnv });
    execFileSync("git", ["push", "-u", "origin", "main"], { cwd: workA });

    // Create branch A (wip commit), then run new --name req-b --branch -> must switch to feat/req-b anchored to main (not stay on feat/req-a!)
    assert.equal(runWorkACli(["new", "--name", "req-a", "--branch", "--no-ui"]).status, 0);
    fs.writeFileSync(path.join(workA, "req-a-only.txt"), "a\n", "utf8");
    execFileSync("git", ["add", "-A"], { cwd: workA });
    execFileSync("git", ["commit", "-m", "wip: req-a"], { cwd: workA, env: shimEnv });

    // Finalize --pr leaves feat/req-a on remote; then new --name req-b --branch must create feat/req-b cleanly without req-a-only.txt
    assert.equal(runWorkACli(["finalize", "--name", "req-a", "--pr"]).status, 0);
    assert.equal(runWorkACli(["new", "--name", "req-b", "--branch", "--no-ui"]).status, 0);
    assert.equal(execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: workA, encoding: "utf8" }).trim(), "feat/req-b");
    assert.equal(fs.existsSync(path.join(workA, "req-a-only.txt")), false);

    // Unclean checkout during new --branch aborts cleanly before creating files
    execFileSync("git", ["checkout", "main"], { cwd: workA });
    fs.appendFileSync(path.join(workA, "AGENTS.md"), "\n<!-- main change -->\n", "utf8");
    execFileSync("git", ["add", "AGENTS.md"], { cwd: workA });
    execFileSync("git", ["commit", "-m", "main edit"], { cwd: workA, env: shimEnv });
    execFileSync("git", ["push", "origin", "main"], { cwd: workA });
    execFileSync("git", ["checkout", "feat/req-a"], { cwd: workA });
    // Now dirty edit on AGENTS.md conflicts with checkout -b feat/req-c main
    fs.appendFileSync(path.join(workA, "AGENTS.md"), "\n<!-- local dirty -->\n", "utf8");
    const abortedNew = runWorkACli(["new", "--name", "req-c", "--branch", "--no-ui"]);
    assert.notEqual(abortedNew.status, 0);
    assert.equal(fs.existsSync(path.join(workA, "project", "req-c")), false, "aborted new --branch must not write draft files on wrong branch");
    execFileSync("git", ["checkout", "--", "AGENTS.md"], { cwd: workA });

    // Finalize pre-flight gate blocks invalid spec BEFORE renaming draft dir
    execFileSync("git", ["checkout", "feat/req-b"], { cwd: workA });
    const badDraftSrs = path.join(workA, "project", "req-b", "srs.md");
    const goodDraftSrs = fs.readFileSync(badDraftSrs, "utf8");
    fs.writeFileSync(badDraftSrs, "# Broken SRS missing sections\n", "utf8");
    const blockedFin = runWorkACli(["finalize", "--name", "req-b"]);
    assert.notEqual(blockedFin.status, 0);
    assert.match(blockedFin.stderr, /歸檔前規格檢查未通過/);
    assert.equal(fs.existsSync(path.join(workA, "project", "req-b")), true, "broken spec must NOT be renamed before validation passes");
    fs.writeFileSync(badDraftSrs, goodDraftSrs, "utf8");

    // Clone workB BEFORE feat/req-b finalizes, merge feat/req-b on workA -> now origin/main has REQ-001-req-b
    // Add REQ-001-req-a commit check with pre-commit hook installed (renumber REQ-001-req-a -> REQ-002-req-a must NOT be blocked by SCOPE_LOCK_MULTI_REQ!)
    execFileSync("git", ["clone", bareRemote, cloneB]);
    execFileSync("git", ["config", "user.email", "sb@example.com"], { cwd: cloneB });
    execFileSync("git", ["config", "user.name", "SB"], { cwd: cloneB });

    const finBMain = runWorkACli(["finalize", "--name", "req-b"]);
    assert.equal(finBMain.status, 0, finBMain.stderr + finBMain.stdout);

    // Renumber feat/req-a (REQ-001-req-a -> REQ-003-req-a because REQ-002-req-b merged on main) WITH pre-commit hook active!
    execFileSync("git", ["checkout", "feat/req-a"], { cwd: workA });
    const hookRenumberFin = runWorkACli(["finalize", "--name", "REQ-001"]);
    assert.equal(hookRenumberFin.status, 0, hookRenumberFin.stderr + hookRenumberFin.stdout);
    assert.equal(fs.existsSync(path.join(workA, "project", "REQ-003-req-a", "srs.md")), true);

    // Revise REQ-002 in workA, push & auto-merge (deleting origin/feat/REQ-002-req-b), while mark backtick-wrapped 已審核 on srs/handoff/db-schema and sync history.md
    for (const rel of ["srs.md", "handoff.md", "db-schema.md"]) {
      const fp = path.join(workA, "project", "REQ-002-req-b", rel);
      fs.writeFileSync(
        fp,
        fs.readFileSync(fp, "utf8").replace("- 狀態：待確認", "- 狀態：`已審核`").replace(/待補充[。.]?/g, "已補齊"),
        "utf8"
      );
    }
    const hist2Fp = path.join(workA, "project", "REQ-002-req-b", "history.md");
    fs.writeFileSync(hist2Fp, fs.readFileSync(hist2Fp, "utf8").replace("| 待確認 |", "| 已審核 |"), "utf8");
    execFileSync("git", ["add", "-A"], { cwd: workA });
    execFileSync("git", ["commit", "-m", "docs(REQ-002): approve all three files"], { cwd: workA, env: shimEnv });
    execFileSync("git", ["push", "origin", "main"], { cwd: workA });

    // Simulate cloneB having stale remote tracking branch feat/REQ-002-req-b before workA deletes it
    const revA = runWorkACli(["revise", "--id", "REQ-002"]);
    assert.equal(revA.status, 0, revA.stderr);
    // Reset check: all three files (including db-schema.md with backticks) were reset to 待確認!
    assert.match(fs.readFileSync(path.join(workA, "project", "REQ-002-req-b", "db-schema.md"), "utf8"), /- 狀態：`?待確認/);
    assert.match(fs.readFileSync(path.join(workA, "project", "REQ-002-req-b", "srs.md"), "utf8"), /- 狀態：`?待確認/);
    assert.match(fs.readFileSync(path.join(workA, "project", "REQ-002-req-b", "handoff.md"), "utf8"), /- 狀態：`?待確認/);

    // cloneB fetches while feat/REQ-002-req-b exists on remote, then workA finishes finalizing & deletes remote feat/REQ-002-req-b
    execFileSync("git", ["fetch", "origin"], { cwd: cloneB });
    fs.writeFileSync(hist2Fp, fs.readFileSync(hist2Fp, "utf8").replace("| 已審核 |", "| 待確認 |"), "utf8");
    fs.writeFileSync(path.join(workA, "fresh-on-main.txt"), "v2\n", "utf8");
    execFileSync("git", ["add", "-A"], { cwd: workA });
    execFileSync("git", ["commit", "-m", "docs(REQ-002): v2 revision"], { cwd: workA, env: shimEnv });
    assert.equal(runWorkACli(["finalize", "--name", "REQ-002"]).status, 0);

    // Sync cloneB local main forward, run revise in cloneB -> fetch --prune cleans stale origin/feat/REQ-002-req-b so cloneB branches cleanly from origin/main!
    execFileSync("git", ["pull", "--ff-only", "origin", "main"], { cwd: cloneB });
    const revB = runCli(cloneB, ["revise", "--id", "REQ-002"]);
    assert.equal(revB.status, 0, revB.stderr);
    assert.match(revB.stdout, /已從 (?:origin\/)?main 建立並切換至修訂分支/);
    assert.equal(fs.existsSync(path.join(cloneB, "fresh-on-main.txt")), true);

    // 4. Instructions ordering + docs + 5 localized SVGs integrity
    const instCommit = JSON.parse(runCli(workA, ["instructions", "commit", "--json"]).stdout);
    const checkIdx = instCommit.tasks.findIndex((t) => /check --strict/.test(t));
    const finIdx = instCommit.tasks.findIndex((t) => /finalize/.test(t));
    assert.ok(checkIdx >= 0 && finIdx >= 0 && checkIdx < finIdx, "instructions commit must schedule check --strict BEFORE finalize");

    const instPropose = JSON.parse(runCli(workA, ["instructions", "propose", "--json"]).stdout);
    assert.ok(instPropose.tasks.some((t) => /revise/.test(t)), "propose tasks must cover revise");

    const instAnalyze = JSON.parse(runCli(workA, ["instructions", "analyze", "--json"]).stdout);
    assert.ok(instAnalyze.steps.some((s) => /MEDIUM/.test(s)), "analyze risk-gated review must specify MEDIUM handling");

    const rootReadme = fs.readFileSync(path.join(ROOT_DIR, "readme.md"), "utf8");
    const twReadme = fs.readFileSync(path.join(ROOT_DIR, "README.zh-TW.md"), "utf8");
    assert.equal(rootReadme, twReadme);
    assert.doesNotMatch(rootReadme, /\$\\to\$/);

    for (const lang of ["zh-TW", "en", "zh-CN", "ja", "ko"]) {
      const svgPath = path.join(ROOT_DIR, "docs", `workflow.${lang}.svg`);
      assert.equal(fs.existsSync(svgPath), true, `Missing ${svgPath}`);
      const svgText = fs.readFileSync(svgPath, "utf8");
      assert.match(svgText, /^<\?xml[\s\S]*<svg[\s\S]*<\/svg>\s*$/);
      assert.doesNotMatch(svgText, /x1="680" y1="542" x2="680"/, "disconnected arrow must stay fixed");
      assert.match(svgText, /MEDIUM/);
      assert.match(svgText, /\[--hooks\]/);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(bareRemote, { recursive: true, force: true });
    fs.rmSync(cloneB, { recursive: true, force: true });
  }
});

test("#39 deprecate & restore lifecycle: reject drafts, guard 1-hop dependents, inject AI code-removal handoff, reserve IDs, and restore cleanly", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-deprecate-"));
  const runGit = (cwd, args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  const writeCompleteDraft = (draftDir, name, summary, apiPath, tableName) => {
    fs.writeFileSync(
      path.join(draftDir, "srs.md"),
      `# 需求規格書 (SRS) - {{REQ_ID}} ${name}\n\n- 狀態：已審核\n\n## 摘要\n\n${summary}\n\n## 功能需求\n\n- 提供 ${apiPath} 與 ${tableName} 操作\n\n## 驗收條件\n\n- 成功回傳 200\n`,
      "utf8"
    );
    fs.writeFileSync(
      path.join(draftDir, "openapi.yaml"),
      `openapi: 3.0.3\ninfo:\n  title: ${name}\n  version: 1.0.0\npaths:\n  ${apiPath}:\n    get:\n      responses:\n        '200':\n          description: OK\n`,
      "utf8"
    );
    fs.writeFileSync(
      path.join(draftDir, "db-schema.md"),
      `# DB Schema - {{REQ_ID}} ${name}\n\n- 狀態：已審核\n\n## Table: \`${tableName}\`\n\n| 欄位 | 型別 |\n|---|---|\n| id | uuid |\n`,
      "utf8"
    );
    fs.writeFileSync(
      path.join(draftDir, "handoff.md"),
      `# 開發交接摘要 - {{REQ_ID}} ${name}\n\n- 狀態：已審核\n\n## UI 範圍\n\n無 UI 介面需求\n\n## API 契約\n\n- GET ${apiPath}\n\n## DB 變更\n\n- ${tableName}\n\n## 驗收條件\n\n- 成功回傳 200\n`,
      "utf8"
    );
    fs.writeFileSync(
      path.join(draftDir, "history.md"),
      `# 版本歷程 - {{REQ_ID}} ${name}\n\n| 版本 | 日期 | 變更摘要 | 狀態 |\n|---|---|---|---|\n| v0.1 | 2026-12-31 | 完成規格確認 | 已審核 |\n`,
      "utf8"
    );
  };
  try {
    assert.equal(runCli(tmpDir, ["init", "--lang", "zh-TW"]).status, 0);
    runGit(tmpDir, ["init"]);
    runGit(tmpDir, ["config", "user.email", "test@example.com"]);
    runGit(tmpDir, ["config", "user.name", "Tester"]);
    runGit(tmpDir, ["add", "."]);
    runGit(tmpDir, ["commit", "-m", "chore: init"]);

    // 1. Create and finalize REQ-001 (auth)
    assert.equal(runCli(tmpDir, ["new", "--name", "auth", "--slug", "auth", "--branch", "--no-ui"]).status, 0);
    const authDraft = path.join(tmpDir, "project", "auth");

    // Unfinished draft must be rejected by deprecate
    const draftDep = runCli(tmpDir, ["deprecate", "--id", "auth"]);
    assert.notEqual(draftDep.status, 0);
    assert.match(draftDep.stderr + draftDep.stdout, /草稿需求.*尚未完成定號|draft/i);

    writeCompleteDraft(authDraft, "auth", "登入驗證模組", "/api/v1/auth/login", "users");
    const finAuth = runCli(tmpDir, ["finalize", "--name", "auth"]);
    assert.equal(finAuth.status, 0, finAuth.stderr + finAuth.stdout);

    // 2. Create and finalize REQ-002 (profile) sharing `users` table (creates 1-hop dependency on REQ-001)
    assert.equal(runCli(tmpDir, ["new", "--name", "profile", "--slug", "profile", "--branch", "--no-ui"]).status, 0);
    const profDraft = path.join(tmpDir, "project", "profile");
    writeCompleteDraft(profDraft, "profile", "個人檔案", "/api/v1/profile", "users");
    const finProf = runCli(tmpDir, ["finalize", "--name", "profile"]);
    assert.equal(finProf.status, 0, finProf.stderr + finProf.stdout);

    // 3. Deprecating REQ-001 without --force should block due to 1-hop dependent REQ-002 and NOT leave stray branch
    const branchBeforeBlocked = runGit(tmpDir, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
    const blockedDep = runCli(tmpDir, ["deprecate", "--id", "REQ-001"]);
    assert.notEqual(blockedDep.status, 0);
    assert.match(blockedDep.stderr + blockedDep.stdout, /REQ-002/);
    assert.match(blockedDep.stderr + blockedDep.stdout, /--force/);
    assert.equal(runGit(tmpDir, ["rev-parse", "--abbrev-ref", "HEAD"]).trim(), branchBeforeBlocked);
    assert.doesNotMatch(runGit(tmpDir, ["branch", "--list"]), /feat\/deprecate-REQ-001/);

    // 4. Deprecating REQ-001 with --force succeeds, moves to project/_deprecated/, injects handoff, updates indexes
    const depOk = runCli(tmpDir, ["deprecate", "--id", "REQ-001", "--reason", "改用 OAuth2 SSO", "--superseded-by", "REQ-003", "--force"]);
    assert.equal(depOk.status, 0, depOk.stderr);
    assert.equal(fs.existsSync(path.join(tmpDir, "project", "REQ-001-auth")), false);
    const depDir = path.join(tmpDir, "project", "_deprecated", "REQ-001-auth");
    assert.equal(fs.existsSync(depDir), true);

    const depHandoff = fs.readFileSync(path.join(depDir, "handoff.md"), "utf8");
    assert.match(depHandoff, /<!-- sa-spec:deprecation-handoff:start -->/);
    assert.match(depHandoff, /改用 OAuth2 SSO/);
    assert.match(depHandoff, /REQ-003/);
    assert.match(depHandoff, /\/api\/v1\/auth\/login/);
    assert.match(depHandoff, /users/);
    assert.match(depHandoff, /DROP TABLE/i);
    assert.match(depHandoff, /DROP COLUMN/i);
    assert.match(depHandoff, /DELETE/i);
    assert.match(depHandoff, /嚴禁 AI 自主執行|人工.*介入/);
    assert.match(depHandoff, /已棄用/);

    const depSrs = fs.readFileSync(path.join(depDir, "srs.md"), "utf8");
    assert.match(depSrs, /已棄用/);
    const depHistory = fs.readFileSync(path.join(depDir, "history.md"), "utf8");
    assert.match(depHistory, /棄用下線/);

    const activeIndex = fs.readFileSync(path.join(tmpDir, "project", "index.md"), "utf8");
    assert.doesNotMatch(activeIndex, /\| REQ-001 \|/);
    assert.match(activeIndex, /\| REQ-002 \|/);

    const depIndex = fs.readFileSync(path.join(tmpDir, "project", "_deprecated", "index.md"), "utf8");
    assert.match(depIndex, /\| REQ-001 \|/);

    const activeRefs = fs.readFileSync(path.join(tmpDir, "project", "refs.md"), "utf8");
    assert.doesNotMatch(activeRefs, /\| REQ-001 \|/);
    assert.match(activeRefs, /\| REQ-002 \|/);
    assert.match(activeRefs, /`users`/);

    const depRefs = fs.readFileSync(path.join(tmpDir, "project", "_deprecated", "refs.md"), "utf8");
    assert.match(depRefs, /\| REQ-001 \|/);
    assert.match(depRefs, /改用 OAuth2 SSO/);
    assert.match(depRefs, /REQ-003/);
    assert.match(depRefs, /`users`/);
    assert.match(depRefs, /`GET \/api\/v1\/auth\/login`/);
    assert.match(depRefs, /\d{4}-\d{2}-\d{2}/);

    // Strict check must pass after deprecation
    const checkAfterDep = JSON.parse(runCli(tmpDir, ["check", "--strict", "--json"]).stdout);
    assert.equal(checkAfterDep.ok, true);

    // 5. Deprecating REQ-002 (current max ID) and finalizing a new draft must NOT reuse REQ-002
    runCli(tmpDir, ["deprecate", "--id", "REQ-002", "--reason", "整併", "--force"]);
    assert.equal(fs.existsSync(path.join(tmpDir, "project", "_deprecated", "REQ-002-profile")), true);

    runCli(tmpDir, ["new", "--name", "billing", "--slug", "billing", "--branch", "--no-ui"]);
    const billingDraft = path.join(tmpDir, "project", "billing");
    writeCompleteDraft(billingDraft, "billing", "計費模組", "/api/v1/billing", "invoices");
    const finBilling = runCli(tmpDir, ["finalize", "--name", "billing"]);
    assert.equal(finBilling.status, 0, finBilling.stderr + finBilling.stdout);
    assert.equal(fs.existsSync(path.join(tmpDir, "project", "REQ-003-billing")), true);
    assert.equal(fs.existsSync(path.join(tmpDir, "project", "REQ-002-billing")), false);

    // 6. Restore REQ-001 back to active project/, strip deprecation block, reset status to 待確認
    runCli(tmpDir, ["restore", "--id", "REQ-001"]);
    const restoredDir = path.join(tmpDir, "project", "REQ-001-auth");
    assert.equal(fs.existsSync(restoredDir), true);
    assert.equal(fs.existsSync(path.join(tmpDir, "project", "_deprecated", "REQ-001-auth")), false);

    const restoredHandoff = fs.readFileSync(path.join(restoredDir, "handoff.md"), "utf8");
    assert.doesNotMatch(restoredHandoff, /<!-- sa-spec:deprecation-handoff:start -->/);
    assert.match(restoredHandoff, /待確認/);

    const restoredHistory = fs.readFileSync(path.join(restoredDir, "history.md"), "utf8");
    assert.match(restoredHistory, /恢復啟用/);

    const activeIndexAfterRestore = fs.readFileSync(path.join(tmpDir, "project", "index.md"), "utf8");
    assert.match(activeIndexAfterRestore, /\| REQ-001 \|/);

    const depIndexAfterRestore = fs.readFileSync(path.join(tmpDir, "project", "_deprecated", "index.md"), "utf8");
    assert.doesNotMatch(depIndexAfterRestore, /\| REQ-001 \|/);
    assert.match(depIndexAfterRestore, /\| REQ-002 \|/);

    const activeRefsAfterRestore = fs.readFileSync(path.join(tmpDir, "project", "refs.md"), "utf8");
    assert.match(activeRefsAfterRestore, /\| REQ-001 \|/);
    const depRefsAfterRestore = fs.readFileSync(path.join(tmpDir, "project", "_deprecated", "refs.md"), "utf8");
    assert.doesNotMatch(depRefsAfterRestore, /\| REQ-001 \|/);
    assert.match(depRefsAfterRestore, /\| REQ-002 \|/);

    // 7. Chat command aliases scd (spec:deprecate) & scr (spec:restore) + context.deprecated visibility
    const instDep = JSON.parse(runCli(tmpDir, ["instructions", "scd", "--json"]).stdout);
    assert.equal(instDep.stage, "deprecate");
    assert.equal(instDep.command, "spec:deprecate (scd)");
    assert.ok(instDep.steps.some((s) => /DROP TABLE/.test(s)));

    const instRes = JSON.parse(runCli(tmpDir, ["instructions", "scr", "--json"]).stdout);
    assert.equal(instRes.stage, "restore");
    assert.equal(instRes.command, "spec:restore (scr)");
    assert.equal(instRes.context.deprecated.count, 1);
    assert.equal(instRes.context.deprecated.items[0].id, "REQ-002");

    // 8. Legacy `new --id REQ-002` must refuse reusing a deprecated ID
    const reuseRes = runCli(tmpDir, ["new", "--id", "REQ-002", "--name", "reuse-attempt", "--no-ui"]);
    assert.notEqual(reuseRes.status, 0);
    assert.match(reuseRes.stderr + reuseRes.stdout, /永久保留|不可重複使用/);

    // 9. Missing project/_deprecated/index.md must be flagged by check --strict --json
    const depIdxPath = path.join(tmpDir, "project", "_deprecated", "index.md");
    const savedDepIdx = fs.readFileSync(depIdxPath, "utf8");
    fs.unlinkSync(depIdxPath);
    const missingDepIdxCheck = JSON.parse(runCli(tmpDir, ["check", "--strict", "--json"]).stdout);
    assert.equal(missingDepIdxCheck.ok, false);
    assert.equal(missingDepIdxCheck.indexSync.ok, false);
    fs.writeFileSync(depIdxPath, savedDepIdx, "utf8");

    // 10. PR-mode restore + finalize on feat/restore-REQ-002 must preserve REQ-002 (never renumber to REQ-004)
    const restorePr = runCli(tmpDir, ["restore", "--id", "REQ-002", "--pr"]);
    assert.equal(restorePr.status, 0, restorePr.stderr + restorePr.stdout);
    const restoredProfDir = path.join(tmpDir, "project", "REQ-002-profile");
    for (const f of ["srs.md", "handoff.md", "db-schema.md"]) {
      const p = path.join(restoredProfDir, f);
      fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/待確認/g, "已審核"), "utf8");
    }
    const finRestoredPr = runCli(tmpDir, ["finalize", "--name", "REQ-002", "--pr"]);
    assert.equal(finRestoredPr.status, 0, finRestoredPr.stderr + finRestoredPr.stdout);
    assert.equal(fs.existsSync(restoredProfDir), true, "restored REQ-002 must keep its original ID on PR finalize");
    assert.equal(fs.existsSync(path.join(tmpDir, "project", "REQ-004-profile")), false);

    // 11. All 5 workflow SVGs include deprecate (scd), restore (scr), and DROP TABLE human guard
    for (const lang of ["zh-TW", "en", "zh-CN", "ja", "ko"]) {
      const svgText = fs.readFileSync(path.join(ROOT_DIR, "docs", `workflow.${lang}.svg`), "utf8");
      assert.match(svgText, /scd/);
      assert.match(svgText, /scr/);
      assert.match(svgText, /DROP TABLE/);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#40 deprecate/restore second-pass hardening: active deprecated guard, self-supersede guard, pre-commit hook + 4-col semver history, status/revise/finalize guards", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-40-"));
  const shimBinDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-40-shim-"));
  const customEnv = {
    ...process.env,
    SA_SPEC_NO_UML_NET: "1",
    PATH: `${shimBinDir}:${process.env.PATH || ""}`
  };
  const runEnvCli = (args) =>
    spawnSync(process.execPath, [CLI_PATH, ...args], {
      cwd: tmpDir,
      encoding: "utf8",
      env: customEnv
    });
  const runGit = (args) => execFileSync("git", args, { cwd: tmpDir, encoding: "utf8", env: customEnv });

  try {
    fs.writeFileSync(
      path.join(shimBinDir, "sa-spec"),
      `#!/bin/sh\nexec "${process.execPath}" "${CLI_PATH}" "$@"\n`,
      { mode: 0o755 }
    );

    assert.equal(runEnvCli(["init", "--lang", "zh-TW"]).status, 0);
    runGit(["config", "user.email", "test@example.com"]);
    runGit(["config", "user.name", "Tester"]);
    runGit(["add", "."]);
    runGit(["commit", "-m", "chore: init"]);

    // Create REQ-001 with 4-column semver history.md (matching examples/basic-login style)
    assert.equal(runEnvCli(["new", "--name", "login", "--slug", "login", "--branch", "--no-ui"]).status, 0);
    const loginDraft = path.join(tmpDir, "project", "login");
    fs.writeFileSync(
      path.join(loginDraft, "srs.md"),
      "# 需求規格書 (SRS) - {{REQ_ID}} login\n\n- 狀態：已審核\n\n## 摘要\n\n登入模組\n\n## 功能需求\n\n- 登入驗證\n\n## 驗收條件\n\n- 回傳 200\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(loginDraft, "openapi.yaml"),
      "openapi: 3.0.3\ninfo:\n  title: login\n  version: 1.0.0\npaths:\n  /api/v1/login:\n    post:\n      responses:\n        '200':\n          description: OK\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(loginDraft, "db-schema.md"),
      "# DB Schema - {{REQ_ID}} login\n\n- 狀態：已審核\n\n## Table: `users`\n\n| 欄位 | 型別 |\n|---|---|\n| id | uuid |\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(loginDraft, "handoff.md"),
      "# 開發交接摘要 - {{REQ_ID}} login\n\n- 狀態：已審核\n\n## UI 範圍\n\n無 UI 介面需求\n\n## API 契約\n\n- POST /api/v1/login\n\n## DB 變更\n\n- users\n\n## 驗收條件\n\n- 回傳 200\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(loginDraft, "history.md"),
      "# {{REQ_ID}} 版本歷程\n\n| 版本 | 日期 | 變更摘要 | 狀態 |\n|---|---|---|---|\n| 1.0.0 | 2026-11-18 | 完成需求設計並審核 | 已審核 |\n",
      "utf8"
    );
    const finRes = runEnvCli(["finalize", "--name", "login"]);
    assert.equal(finRes.status, 0, finRes.stderr + finRes.stdout);

    // Install pre-commit hook AFTER initial commits
    const hooksRes = runEnvCli(["hooks", "install"]);
    assert.equal(hooksRes.status, 0, hooksRes.stderr + hooksRes.stdout);

    // 1. Manually marking an active REQ as 已棄用 in project/ must trigger DEPRECATED_IN_ACTIVE_DIR
    const activeDir = path.join(tmpDir, "project", "REQ-001-login");
    const srsPath = path.join(activeDir, "srs.md");
    const origSrs = fs.readFileSync(srsPath, "utf8");
    fs.writeFileSync(srsPath, origSrs.replace("已審核", "已棄用"), "utf8");
    const depInActiveCheck = JSON.parse(runEnvCli(["check", "--strict", "--json"]).stdout);
    assert.equal(depInActiveCheck.ok, false);
    assert.ok(depInActiveCheck.issues.some((it) => it.rule === "DEPRECATED_IN_ACTIVE_DIR"));
    fs.writeFileSync(srsPath, origSrs, "utf8");

    // 2. Self-superseding (--superseded-by REQ-001) must fail and leave no stray branch
    const branchBefore = runGit(["rev-parse", "--abbrev-ref", "HEAD"]).trim();
    const selfSup = runEnvCli(["deprecate", "--id", "REQ-001", "--superseded-by", "REQ-001"]);
    assert.notEqual(selfSup.status, 0);
    assert.match(selfSup.stderr + selfSup.stdout, /不可將自己設為替代需求/);
    assert.equal(runGit(["rev-parse", "--abbrev-ref", "HEAD"]).trim(), branchBefore);
    assert.doesNotMatch(runGit(["branch", "--list"]), /feat\/deprecate-REQ-001/);

    // 3. Deprecate with pre-commit hook enabled + 4-col semver history -> bumps 1.0.0 -> 1.0.1 with 4 cols
    const depRes = runEnvCli(["deprecate", "--id", "REQ-001", "--reason", "retired"]);
    assert.equal(depRes.status, 0, depRes.stderr + depRes.stdout);
    const depDir = path.join(tmpDir, "project", "_deprecated", "REQ-001-login");
    assert.equal(fs.existsSync(depDir), true);

    const depHistoryLines = fs
      .readFileSync(path.join(depDir, "history.md"), "utf8")
      .trim()
      .split(/\r?\n/)
      .filter((l) => l.trim().startsWith("|"));
    const lastDepRow = depHistoryLines[depHistoryLines.length - 1];
    assert.match(lastDepRow, /^\|\s*1\.0\.1\s*\|/);
    assert.equal(lastDepRow.replace(/^\||\|$/g, "").split("|").length, 4);

    const statusOut = runEnvCli(["status"]).stdout;
    assert.match(statusOut, /已棄用備份: 1 \(REQ-001\)/);

    // 4. revise and finalize on deprecated REQ-001 must emit actionable restore hint
    const revDep = runEnvCli(["revise", "--id", "REQ-001"]);
    assert.notEqual(revDep.status, 0);
    assert.match(revDep.stderr + revDep.stdout, /sa-spec restore --id REQ-001/);

    const finDep = runEnvCli(["finalize", "--name", "REQ-001"]);
    assert.notEqual(finDep.status, 0);
    assert.match(finDep.stderr + finDep.stdout, /sa-spec restore --id REQ-001/);

    // 5. Simulate mixed status inside _deprecated/ (srs.md=已審核, handoff.md=已棄用), restore must normalize all -> 待確認, bump 1.0.2, pass pre-commit hook
    const depSrs = path.join(depDir, "srs.md");
    fs.writeFileSync(depSrs, fs.readFileSync(depSrs, "utf8").replace("已棄用", "已審核"), "utf8");
    const resRes = runEnvCli(["restore", "--id", "REQ-001"]);
    assert.equal(resRes.status, 0, resRes.stderr + resRes.stdout);
    assert.equal(fs.existsSync(activeDir), true);
    assert.match(fs.readFileSync(path.join(activeDir, "srs.md"), "utf8"), /待確認/);
    assert.match(fs.readFileSync(path.join(activeDir, "handoff.md"), "utf8"), /待確認/);
    const resHistoryLines = fs
      .readFileSync(path.join(activeDir, "history.md"), "utf8")
      .trim()
      .split(/\r?\n/)
      .filter((l) => l.trim().startsWith("|"));
    assert.match(resHistoryLines[resHistoryLines.length - 1], /^\|\s*1\.0\.2\s*\|/);
    assert.equal(JSON.parse(runEnvCli(["check", "--strict", "--json"]).stdout).ok, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(shimBinDir, { recursive: true, force: true });
  }
});

test("#41 Tier-1 upgrades: API path param normalization, sensitive-domain denoising, project/master-schema.md snapshot, and .sa-spec/rules custom overrides", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-41-tier1-"));
  const runGit = (args) => execFileSync("git", args, { cwd: tmpDir, encoding: "utf8" });

  try {
    assert.equal(runCli(tmpDir, ["init", "--lang", "zh-TW"]).status, 0);
    assert.equal(fs.existsSync(path.join(tmpDir, "project", "refs.md")), true);
    assert.equal(fs.existsSync(path.join(tmpDir, "project", "master-schema.md")), true);

    runGit(["config", "user.email", "test@example.com"]);
    runGit(["config", "user.name", "Tester"]);
    runGit(["add", "."]);
    runGit(["commit", "-m", "chore: init"]);

    // 1. REQ-001: defines `users(id, email, status)` & `GET /api/v1/users/{id}`, explicitly says NO payment / NO login & out-of-scope payment
    assert.equal(runCli(tmpDir, ["new", "--name", "user-view", "--slug", "user-view", "--branch", "--no-ui"]).status, 0);
    const req1Draft = path.join(tmpDir, "project", "user-view");
    fs.writeFileSync(
      path.join(req1Draft, "srs.md"),
      [
        "# 需求規格書 (SRS) - {{REQ_ID}} user-view",
        "",
        "- 狀態：已審核",
        "",
        "## 摘要",
        "唯讀檢視基本公開資料；本需求不涉及付款、無需登入、無個人資料加密或任何刪除資料遷移。",
        "",
        "## 功能需求",
        "- 讀取會員公開暱稱。",
        "",
        "## 驗收條件",
        "- 回傳 200。",
        "",
        "## 不要開發什麼",
        "- 信用卡金流扣款、OAuth JWT 認證與 DROP TABLE。",
        ""
      ].join("\n"),
      "utf8"
    );
    fs.writeFileSync(
      path.join(req1Draft, "openapi.yaml"),
      "openapi: 3.0.3\ninfo:\n  title: user-view\n  version: 1.0.0\npaths:\n  /api/v1/users/{id}:\n    get:\n      responses:\n        '200':\n          description: OK\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req1Draft, "db-schema.md"),
      [
        "# DB Schema - {{REQ_ID}} user-view",
        "",
        "- 狀態：已審核",
        "",
        "## `users`",
        "| 欄位 | 型別 | Nullable | 約束 | 說明 |",
        "|---|---|---|---|---|",
        "| id | UUID | NO | PK | 主鍵 |",
        "| email | VARCHAR(255) | NO | UNIQUE | 信箱 |",
        "| status | VARCHAR(20) | NO | DEFAULT 'active' | 狀態 |"
      ].join("\n"),
      "utf8"
    );
    fs.writeFileSync(
      path.join(req1Draft, "handoff.md"),
      [
        "# Handoff - {{REQ_ID}} user-view",
        "",
        "- 狀態：已審核",
        "",
        "## UI 範圍",
        "無 UI 介面需求",
        "",
        "## API 契約",
        "- GET /api/v1/users/{id}",
        "",
        "## DB 變更",
        "- users (id, email, status)",
        "",
        "## 驗收條件",
        "- 回傳 200",
        "",
        "## 開發限制",
        "- 嚴禁 AI 執行 DROP TABLE 或 DELETE。"
      ].join("\n"),
      "utf8"
    );
    fs.writeFileSync(
      path.join(req1Draft, "history.md"),
      "# 版本歷程 - {{REQ_ID}} user-view\n\n| 版本 | 日期 | 變更摘要 | 狀態 |\n|---|---|---|---|\n| v0.1 | 2026-12-31 | 完成規格確認 | 已審核 |\n",
      "utf8"
    );
    const fin1 = runCli(tmpDir, ["finalize", "--name", "user-view"]);
    assert.equal(fin1.status, 0, fin1.stderr + fin1.stdout);

    // Sensitive-domain denoising: REQ-001 only mentioned negated/out-of-scope keywords -> 0 sensitive domains!
    const map1 = JSON.parse(runCli(tmpDir, ["map", "--json"]).stdout);
    const req1Map = map1.requirements.find((r) => r.dir === "REQ-001-user-view");
    assert.ok(req1Map);
    assert.equal(req1Map.riskScore, 0, `Expected 0 riskScore after denoising, got ${req1Map.riskScore}: ${req1Map.riskReasons.join("; ")}`);

    // 2. REQ-002: uses different param name `GET /api/v1/users/{userId}` & evolves `users` with `phone` + updated `status`, plus real Stripe payment
    assert.equal(runCli(tmpDir, ["new", "--name", "user-billing", "--slug", "user-billing", "--branch", "--no-ui"]).status, 0);
    const req2Draft = path.join(tmpDir, "project", "user-billing");
    fs.writeFileSync(
      path.join(req2Draft, "srs.md"),
      "# 需求規格書 (SRS) - {{REQ_ID}} user-billing\n\n- 狀態：已審核\n\n## 摘要\n擴充聯絡電話並串接 Stripe 付款結帳。\n\n## 功能需求\n- 新增 phone 與結帳扣款。\n\n## 驗收條件\n- 扣款成功回傳 200。\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req2Draft, "openapi.yaml"),
      "openapi: 3.0.3\ninfo:\n  title: user-billing\n  version: 1.0.0\npaths:\n  /api/v1/users/{userId}:\n    get:\n      responses:\n        '200':\n          description: OK\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req2Draft, "db-schema.md"),
      [
        "# DB Schema - {{REQ_ID}} user-billing",
        "",
        "- 狀態：已審核",
        "",
        "## `users`",
        "| 欄位 | 型別 | Nullable | 約束 | 說明 |",
        "|---|---|---|---|---|",
        "| status | VARCHAR(32) | NO | DEFAULT 'verified' | 升級狀態機 |",
        "| phone | VARCHAR(30) | YES | INDEX | 手機號碼 |"
      ].join("\n"),
      "utf8"
    );
    fs.writeFileSync(
      path.join(req2Draft, "handoff.md"),
      "# Handoff - {{REQ_ID}} user-billing\n\n- 狀態：已審核\n\n## UI 範圍\n無 UI 介面需求\n\n## API 契約\n- GET /api/v1/users/{userId}\n\n## DB 變更\n- users (+phone, alter status)\n\n## 驗收條件\n- 成功回傳 200\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(req2Draft, "history.md"),
      "# 版本歷程 - {{REQ_ID}} user-billing\n\n| 版本 | 日期 | 變更摘要 | 狀態 |\n|---|---|---|---|\n| v0.1 | 2026-12-31 | 完成規格確認 | 已審核 |\n",
      "utf8"
    );
    const fin2 = runCli(tmpDir, ["finalize", "--name", "user-billing"]);
    assert.equal(fin2.status, 0, fin2.stderr + fin2.stdout);

    // Impact & Map detect normalized API collision `{id}` vs `{userId}`
    const impactData = JSON.parse(runCli(tmpDir, ["impact", "--json"]).stdout);
    assert.equal(impactData.apiCollisions.length, 1);
    assert.equal(impactData.apiCollisions[0].endpoint, "GET /api/v1/users/{*}");
    assert.deepEqual(impactData.apiCollisions[0].variants, ["GET /api/v1/users/{id}", "GET /api/v1/users/{userId}"]);
    assert.deepEqual(impactData.apiCollisions[0].dirs, ["REQ-001-user-view", "REQ-002-user-billing"]);

    const map2 = JSON.parse(runCli(tmpDir, ["map", "--json"]).stdout);
    assert.equal(map2.sharedApis.length, 1);
    assert.equal(map2.sharedApis[0].endpoint, "GET /api/v1/users/{*}");
    const req2Map = map2.requirements.find((r) => r.dir === "REQ-002-user-billing");
    assert.ok(req2Map.riskReasons.some((r) => /金流與帳務交易/.test(r)));

    const focusNormApi = JSON.parse(runCli(tmpDir, ["map", "--focus", "GET /api/v1/users/{uid}", "--json"]).stdout);
    assert.equal(focusNormApi.focus.targetType, "api");
    assert.deepEqual(focusNormApi.focus.directAffected, ["REQ-001-user-view", "REQ-002-user-billing"]);

    // 3. Master DB Schema snapshot merges columns chronologically across REQ-001 & REQ-002
    const masterPath = path.join(tmpDir, "project", "master-schema.md");
    const masterMd = fs.readFileSync(masterPath, "utf8");
    assert.match(masterMd, /REQ-001 → REQ-002/);
    assert.match(masterMd, /\| `id` \| `UUID` \| NO \| PK \| 主鍵 \| REQ-001 \|/);
    assert.match(masterMd, /\| `email` \| `VARCHAR\(255\)` \| NO \| UNIQUE \| 信箱 \| REQ-001 \|/);
    assert.match(masterMd, /\| `status` \| `VARCHAR\(32\)` \| NO \| DEFAULT 'verified' \| 升級狀態機 \| REQ-001 → REQ-002 \|/);
    assert.match(masterMd, /\| `phone` \| `VARCHAR\(30\)` \| YES \| INDEX \| 手機號碼 \| REQ-002 \|/);

    // 4. Project-level custom rules in .sa-spec/rules/*.md
    const customRulesDir = path.join(tmpDir, ".sa-spec", "rules");
    fs.mkdirSync(customRulesDir, { recursive: true });
    fs.writeFileSync(
      path.join(customRulesDir, "company-security.md"),
      "# Company Security Baseline\n\nAll endpoints MUST enforce trace_id headers.\n",
      "utf8"
    );
    fs.writeFileSync(
      path.join(customRulesDir, "db-table.md"),
      "# Team DB Extension\n\nEvery table MUST include tenant_id.\n",
      "utf8"
    );

    // Strict check passes (no legacy rules/ error) and upgrade preserves .sa-spec/rules/
    const strictCheck = JSON.parse(runCli(tmpDir, ["check", "--strict", "--json"]).stdout);
    assert.equal(strictCheck.ok, true);
    assert.equal(strictCheck.legacyAssets.rules, false);
    assert.equal(runCli(tmpDir, ["upgrade"]).status, 0);
    assert.equal(fs.existsSync(path.join(customRulesDir, "company-security.md")), true);

    const rulesList = JSON.parse(runCli(tmpDir, ["rules", "--list", "--json"]).stdout);
    const secRule = rulesList.rules.find((r) => r.name === "company-security");
    const dbRule = rulesList.rules.find((r) => r.name === "db-table");
    assert.equal(secRule && secRule.source, "project");
    assert.equal(dbRule && dbRule.source, "builtin+project");

    const mergedDbRule = JSON.parse(runCli(tmpDir, ["rules", "db-table", "--json"]).stdout);
    assert.match(mergedDbRule.content, /Every table MUST include tenant_id/);

    const instAnalyze = JSON.parse(runCli(tmpDir, ["instructions", "analyze", "--with-rules", "--json"]).stdout);
    assert.deepEqual(instAnalyze.context.customRules, ["company-security", "db-table"]);
    assert.equal(instAnalyze.projectRules.length, 2);
    assert.ok(instAnalyze.rules.some((r) => r.name === "db-table" && /tenant_id/.test(r.content)));

    const instAnalyzeMd = runCli(tmpDir, ["instructions", "analyze"]).stdout;
    assert.match(instAnalyzeMd, /專案級客製規則 \(\.sa-spec\/rules\/\)/);
    assert.match(instAnalyzeMd, /trace_id headers/);

    // 5. Deprecating REQ-002 removes `phone` & REQ-002 from master-schema.md cleanly
    const dep2 = runCli(tmpDir, ["deprecate", "--id", "REQ-002", "--reason", "billing split", "--force"]);
    assert.equal(dep2.status, 0, dep2.stderr + dep2.stdout);
    const masterAfterDep = fs.readFileSync(masterPath, "utf8");
    assert.doesNotMatch(masterAfterDep, /`phone`/);
    assert.doesNotMatch(masterAfterDep, /REQ-002/);
    assert.match(masterAfterDep, /`VARCHAR\(20\)`/);

    // 6. Red-team regression checks (API ref normalization, word-boundary denoising, 4-col/H3 table parsing, rules overview & dry-run upgrade)
    const { buildRefsMarkdown: buildRefsMd } = require("../src/i18n");
    const { buildRiskMap } = require("../src/map");
    const { extractDbTableSchemas } = require("../src/validator");

    const normalizedRefsMd = buildRefsMd("zh-TW", {
      requirements: [
        { id: "REQ-001", dir: "REQ-001-orders", title: "Orders", apis: ["GET /api/v1/orders/{id}"] },
        { id: "REQ-002", dir: "REQ-002-order-detail", title: "Order Detail", apis: ["GET /api/v1/orders/{orderId}"] }
      ]
    });
    assert.match(
      normalizedRefsMd,
      /^\| `GET \/api\/v1\/orders\/\{\*\}` \| \[REQ-001\]\(\.\/REQ-001-orders\/openapi\.yaml\), \[REQ-002\]\(\.\/REQ-002-order-detail\/openapi\.yaml\) \|$/m
    );
    assert.doesNotMatch(normalizedRefsMd, /^\| `GET \/api\/v1\/orders\/\{orderId\}` \|/m);

    const parsedTables = extractDbTableSchemas(`
### Table: wallets
| 欄位 | 型別 | Nullable | 說明 |
| --- | --- | --- | --- |
| status | VARCHAR(20) | NOT NULL | 錢包狀態 |

### 索引設計
| 索引名稱 | 欄位 |
| --- | --- |
| idx_wallets_status | status |
`);
    assert.equal(parsedTables.length, 1);
    assert.equal(parsedTables[0].columns.length, 1);
    assert.equal(parsedTables[0].columns[0].name, "status");
    assert.equal(parsedTables[0].columns[0].nullable, "NOT NULL");
    assert.equal(parsedTables[0].columns[0].constraints, "-");

    const probeRoot = path.join(tmpDir, "_redteam_probe");
    fs.mkdirSync(path.join(probeRoot, "project", "REQ-001-wallet"), { recursive: true });
    fs.mkdirSync(path.join(probeRoot, "project", "REQ-002-note"), { recursive: true });
    fs.writeFileSync(path.join(probeRoot, "project", "REQ-001-wallet", "srs.md"), "# SRS\n\nSupports casino wallet top-up\n");
    fs.writeFileSync(path.join(probeRoot, "project", "REQ-002-note", "srs.md"), "# SRS\n\n簡單列表顯示\n");
    fs.writeFileSync(
      path.join(probeRoot, "project", "REQ-002-note", "db-schema.md"),
      "# DB Schema\n\n## 6. Migration 與資料保留規則\n\n無\n"
    );
    const probeMap = buildRiskMap(probeRoot);
    const reqWallet = probeMap.requirements.find((r) => r.id === "REQ-001");
    const reqNote = probeMap.requirements.find((r) => r.id === "REQ-002");
    assert.ok(
      reqWallet && reqWallet.riskReasons.some((r) => /敏感領域/.test(r)),
      "casino wallet should not be negated by substring 'no'"
    );
    assert.ok(
      reqNote && reqNote.riskScore === 0 && !reqNote.riskReasons.some((r) => /敏感領域/.test(r)),
      "empty Migration boilerplate heading should not inflate risk"
    );

    const instOverview = JSON.parse(runCli(tmpDir, ["instructions", "--json"]).stdout);
    assert.ok(instOverview.availableRules.some((r) => r.name === "company-security"));

    const instAnalyzeWithRulesMd = runCli(tmpDir, ["instructions", "analyze", "--with-rules"]).stdout;
    assert.match(instAnalyzeWithRulesMd, /專案級客製規則 \(\.sa-spec\/rules\/\)/);
    assert.match(instAnalyzeWithRulesMd, /company-security/);
    assert.doesNotMatch(instAnalyzeWithRulesMd, /<!-- project-rule: db-table/);

    fs.rmSync(path.join(tmpDir, "project", "refs.md"), { force: true });
    fs.rmSync(masterPath, { force: true });
    const dryUpgrade = runCli(tmpDir, ["upgrade", "--dry-run"]);
    assert.equal(dryUpgrade.status, 0, dryUpgrade.stderr + dryUpgrade.stdout);
    assert.match(dryUpgrade.stdout, /CREATED project\/refs\.md/);
    assert.match(dryUpgrade.stdout, /CREATED project\/master-schema\.md/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#42 externalRef extraction preserves clickable Jira/Trello URLs in index.md across reindex", () => {
  const { extractSrsMetadata } = require("../src/i18n");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sa-spec-extref-"));
  try {
    const metaJira = extractSrsMetadata(
      "# SRS: OAuth\n\n- 外部單號：[PROJ-123](https://your-org.atlassian.net/browse/PROJ-123)\n\n## 摘要\n\n支援 Google 與 GitHub OAuth 登入。\n"
    );
    assert.equal(metaJira.externalRef, "[PROJ-123](https://your-org.atlassian.net/browse/PROJ-123)");

    const metaTrello = extractSrsMetadata(
      "# SRS: Card\n\nTrello: https://trello.com/c/abc12345/very-long-card-slug-name\n"
    );
    assert.equal(metaTrello.externalRef, "https://trello.com/c/abc12345/very-long-card-slug-name");

    const metaNone = extractSrsMetadata("# SRS: Plain\n\n- 外部單號：無\n");
    assert.equal(metaNone.externalRef, "");

    const metaBodyProse = extractSrsMetadata(
      "# SRS: Webhook\n\n```yaml\nJira: enabled\n```\n\n## 功能需求\n\n- Jira: 失敗時重試三次\n"
    );
    assert.equal(metaBodyProse.externalRef, "", "body prose and code blocks should not match as externalRef");

    const metaLinear = extractSrsMetadata("# SRS: Linear\n\n- Linear: [ENG-42](https://linear.app/team/issue/ENG-42)\n");
    assert.equal(metaLinear.externalRef, "[ENG-42](https://linear.app/team/issue/ENG-42)");

    const metaGh = extractSrsMetadata("# SRS: GH\n\nGitHub Issue: https://github.com/org/repo/issues/99\n");
    assert.equal(metaGh.externalRef, "https://github.com/org/repo/issues/99");

    const metaPlaceholderPeriod = extractSrsMetadata("# SRS: Ph\n\n- 外部單號：待補充。\n");
    assert.equal(metaPlaceholderPeriod.externalRef, "");
    assert.equal(extractSrsMetadata("# SRS: Ph2\n\n- 外部單號：未定\n").externalRef, "");

    const metaMulti = extractSrsMetadata(
      "# SRS: Multi\n\n- 外部單號：[PROJ-123](https://example.com/browse/PROJ-123), [PROJ-456](https://example.com/browse/PROJ-456)\n"
    );
    assert.equal(
      metaMulti.externalRef,
      "[PROJ-123](https://example.com/browse/PROJ-123), [PROJ-456](https://example.com/browse/PROJ-456)"
    );

    const metaBalancedParens = extractSrsMetadata(
      "# SRS: Wiki\n\n- External Ref: [Wiki](https://en.wikipedia.org/wiki/OAuth_(2.0))\n"
    );
    assert.equal(metaBalancedParens.externalRef, "[Wiki](https://en.wikipedia.org/wiki/OAuth_(2.0))");

    assert.equal(runCli(tmpDir, ["init", "--lang", "zh-TW"]).status, 0);
    const reqDir = path.join(tmpDir, "project", "REQ-001-oauth");
    fs.mkdirSync(reqDir, { recursive: true });
    const longUrl = "https://your-org.atlassian.net/browse/PROJ-12345?focusedCommentId=9988776655";
    fs.writeFileSync(
      path.join(reqDir, "srs.md"),
      `# 需求規格：OAuth 登入\n\n- 狀態：待確認\n- 外部單號：[PROJ-12345](${longUrl})\n\n## 摘要\n\n提供第三方登入與帳號綁定流程。\n`,
      "utf8"
    );
    const reindexRes = runCli(tmpDir, ["reindex"]);
    assert.equal(reindexRes.status, 0, reindexRes.stderr + reindexRes.stdout);

    const indexContent = fs.readFileSync(path.join(tmpDir, "project", "index.md"), "utf8");
    assert.ok(indexContent.includes(`[PROJ-12345](${longUrl})`), "full Jira URL should not be truncated in index.md");
    assert.ok(indexContent.includes("提供第三方登入與帳號綁定流程。"), "summary should remain intact");

    // Without ## 摘要: changing or removing externalRef should replace/clear cleanly without accumulating old links
    const req2Dir = path.join(tmpDir, "project", "REQ-002-nosum");
    fs.mkdirSync(req2Dir, { recursive: true });
    const srs2Path = path.join(req2Dir, "srs.md");
    fs.writeFileSync(
      srs2Path,
      "# 需求規格：無摘要測試\n\n- 狀態：待確認\n- 外部單號：[PROJ-123](https://example.com/browse/PROJ-123)\n",
      "utf8"
    );
    const getReq2Row = () =>
      fs
        .readFileSync(path.join(tmpDir, "project", "index.md"), "utf8")
        .split("\n")
        .find((l) => l.startsWith("| REQ-002 |")) || "";

    assert.equal(runCli(tmpDir, ["reindex"]).status, 0);
    let req2Row = getReq2Row();
    assert.ok(req2Row.includes("[PROJ-123](https://example.com/browse/PROJ-123)"));

    fs.writeFileSync(
      srs2Path,
      "# 需求規格：無摘要測試\n\n- 狀態：待確認\n- 外部單號：[PROJ-456](https://example.com/browse/PROJ-456)\n",
      "utf8"
    );
    assert.equal(runCli(tmpDir, ["reindex"]).status, 0);
    req2Row = getReq2Row();
    assert.ok(req2Row.includes("[PROJ-456](https://example.com/browse/PROJ-456)"));
    assert.ok(!req2Row.includes("PROJ-123"), "old externalRef should be replaced rather than accumulated");

    fs.writeFileSync(srs2Path, "# 需求規格：無摘要測試\n\n- 狀態：待確認\n", "utf8");
    assert.equal(runCli(tmpDir, ["reindex"]).status, 0);
    req2Row = getReq2Row();
    assert.ok(!req2Row.includes("PROJ-456"), "removed externalRef should be cleared on reindex");

    const proposeInst = JSON.parse(runCli(tmpDir, ["instructions", "propose", "--json"]).stdout);
    assert.match(proposeInst.steps[0], /選配 MCP／外部票券/, "propose should check external ticket before branch/new");

    const commitInst = JSON.parse(runCli(tmpDir, ["instructions", "commit", "--json"]).stdout);
    const commitMcpStep = commitInst.steps.find((s) => /選配 MCP/.test(s)) || "";
    assert.match(commitMcpStep, /finalize 會自動將 srs\.md 檔頭的外部連結同步至 project\/index\.md/);
    assert.doesNotMatch(commitMcpStep, /順帶標註/);

    const restoreInst = JSON.parse(runCli(tmpDir, ["instructions", "restore", "--json"]).stdout);
    assert.ok(restoreInst.steps.some((s) => /選配 MCP/.test(s)), "restore should include optional MCP guidance");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("#43 flagship basic-login and i18n/{en,zh-CN,ja,ko} examples pass check --strict and include full artifacts", () => {
  const { detectProjectLanguage } = require("../src/i18n");
  const examplesRoot = path.resolve(__dirname, "..", "examples");
  const flagshipDir = path.join(examplesRoot, "basic-login");

  const flagshipCheck = JSON.parse(runCli(flagshipDir, ["check", "--strict", "--json"]).stdout);
  assert.equal(flagshipCheck.ok, true, JSON.stringify(flagshipCheck.issues));
  assert.deepEqual(flagshipCheck.issues, []);

  for (const rel of [
    "project/refs.md",
    "project/master-schema.md",
    "project/_deprecated/index.md",
    "project/_deprecated/refs.md",
    ".sa-spec/rules/company-security.md"
  ]) {
    assert.ok(fs.existsSync(path.join(flagshipDir, rel)), `flagship should contain ${rel}`);
  }
  const flagshipIndex = fs.readFileSync(path.join(flagshipDir, "project", "index.md"), "utf8");
  assert.ok(flagshipIndex.includes("[AUTH-101](https://your-org.atlassian.net/browse/AUTH-101)"));
  const flagshipDepRefs = fs.readFileSync(path.join(flagshipDir, "project", "_deprecated", "refs.md"), "utf8");
  assert.ok(flagshipDepRefs.includes("改用 JWT 無狀態認證（REQ-001）"), "_deprecated/refs.md should extract bold deprecation reason");
  assert.ok(/\bREQ-001\b/.test(flagshipDepRefs), "_deprecated/refs.md should extract superseded-by REQ-001");

  const walkFiles = (root) => {
    const out = [];
    for (const e of fs.readdirSync(root, { withFileTypes: true })) {
      const p = path.join(root, e.name);
      if (e.isDirectory()) out.push(...walkFiles(p));
      else out.push(p);
    }
    return out;
  };
  for (const enFile of walkFiles(path.join(examplesRoot, "i18n", "en"))) {
    const content = fs.readFileSync(enFile, "utf8");
    assert.ok(
      !/[\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/.test(content),
      `English example file must not contain CJK or full-width characters: ${enFile}`
    );
  }

  for (const code of ["en", "zh-CN", "ja", "ko"]) {
    const dir = path.join(examplesRoot, "i18n", code);
    assert.ok(!fs.existsSync(path.join(dir, ".git")), `${code} example must not have nested .git`);

    const detected = detectProjectLanguage(dir);
    assert.equal(detected.code, code, `expected detected language ${code}`);

    const res = runCli(dir, ["check", "--strict", "--json"]);
    assert.equal(res.status, 0, `${code}: ${res.stdout + res.stderr}`);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.ok, true, `${code}: ${JSON.stringify(parsed.issues)}`);
    assert.deepEqual(parsed.issues, []);

    const indexMd = fs.readFileSync(path.join(dir, "project", "index.md"), "utf8");
    assert.ok(indexMd.includes("[AUTH-101](https://your-org.atlassian.net/browse/AUTH-101)"), `${code} index.md missing AUTH-101`);

    const refsMd = fs.readFileSync(path.join(dir, "project", "refs.md"), "utf8");
    const masterSchemaMd = fs.readFileSync(path.join(dir, "project", "master-schema.md"), "utf8");
    assert.ok(refsMd.includes("users") && refsMd.includes("/api/v1/auth/login"), `${code} refs.md missing users or login API`);
    assert.ok(masterSchemaMd.includes("users"), `${code} master-schema.md missing users`);
  }
});

test("#44 simplicity built-in rule is registered and recommended in propose and analyze", () => {
  const repoRoot = path.resolve(__dirname, "..");

  const rulesList = JSON.parse(runCli(repoRoot, ["rules", "--list", "--json"]).stdout);
  assert.ok(rulesList.rules.some((r) => r.name === "simplicity"), "rules --list should include simplicity");

  const simplicityRes = runCli(repoRoot, ["rules", "simplicity"]);
  assert.equal(simplicityRes.status, 0, simplicityRes.stderr);
  assert.match(simplicityRes.stdout, /反過度設計規則/);
  assert.match(simplicityRes.stdout, /YAGNI/);

  const proposeInst = JSON.parse(runCli(repoRoot, ["instructions", "propose", "--json"]).stdout);
  assert.ok(proposeInst.recommendedRules.includes("simplicity"), "propose should recommend simplicity");

  const analyzeInst = JSON.parse(runCli(repoRoot, ["instructions", "analyze", "--json"]).stdout);
  assert.ok(analyzeInst.recommendedRules.includes("simplicity"), "analyze should recommend simplicity");
  assert.ok(analyzeInst.businessChecklist.some((item) => /YAGNI/.test(item)), "analyze checklist should mention YAGNI");
});

test("#45 regression tests for CLI and Git lifecycle bug fixes", (t) => {
  const { getCurrentBranch, getLatestMaxReqId, mainBranchHasSameReqDir } = require("../src/git");

  function git(cwd, ...args) {
    return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  }

  function initGitUser(cwd) {
    git(cwd, "config", "user.name", "Test User");
    git(cwd, "config", "user.email", "test@example.com");
  }

  // 1. getCurrentBranch works on unborn repo (before first commit)
  const unbornDir = makeTempDir("sa-spec-unborn-");
  t.after(() => fs.rmSync(unbornDir, { recursive: true, force: true }));
  git(unbornDir, "init");
  const unbornBranch = getCurrentBranch(unbornDir);
  assert.ok(unbornBranch && unbornBranch.length > 0, "unborn repo should report symbolic branch name");

  // 2. new / finalize reject reserved names and REQ-xxx draft slugs; template skips existing file & rejects dir
  const guardDir = makeTempDir("sa-spec-guard-");
  t.after(() => fs.rmSync(guardDir, { recursive: true, force: true }));
  assert.equal(runCli(guardDir, ["init", "--lang", "en"]).status, 0);

  for (const badSlug of ["req", "REQ-001-alpha"]) {
    const res = runCli(guardDir, ["new", "--name", badSlug]);
    assert.notEqual(res.status, 0, `new should reject ${badSlug}`);
  }
  for (const badFinal of ["_deprecated", "req"]) {
    const res = runCli(guardDir, ["finalize", "--name", badFinal]);
    assert.notEqual(res.status, 0, `finalize should reject ${badFinal}`);
  }

  const outFile = path.join(guardDir, "existing-srs.md");
  fs.writeFileSync(outFile, "KEEP_ME", "utf8");
  const tplSkip = runCli(guardDir, ["template", "system-spec", "--output", outFile]);
  assert.equal(tplSkip.status, 0, tplSkip.stderr);
  assert.equal(fs.readFileSync(outFile, "utf8"), "KEEP_ME");

  const outDir = path.join(guardDir, "a-directory");
  fs.mkdirSync(outDir, { recursive: true });
  const tplDirErr = runCli(guardDir, ["template", "system-spec", "--output", outDir]);
  assert.notEqual(tplDirErr.status, 0, "template --output pointing to directory must fail cleanly");

  // 3. upgrade wireframe check is not fooled by template hint text in handoff.md
  assert.equal(runCli(guardDir, ["new", "--name", "checkout-ui"]).status, 0);
  const finUi = runCli(guardDir, ["finalize", "--name", "checkout-ui"]);
  assert.equal(finUi.status, 0, finUi.stderr);
  const uiReqDir = path.join(guardDir, "project", "REQ-001-checkout-ui");
  fs.writeFileSync(
    path.join(uiReqDir, "srs.md"),
    "# Checkout UI\n\n- Status: Pending\n\n## UI Screens\n\nUser opens the checkout page modal form.\n",
    "utf8"
  );
  fs.writeFileSync(
    path.join(uiReqDir, "handoff.md"),
    "# Handoff\n\n- If frontend UI is included, provide `uml/wireframe.puml` (otherwise mark No UI).\n",
    "utf8"
  );
  fs.rmSync(path.join(uiReqDir, "uml", "wireframe.puml"), { force: true });
  const upgRes = runCli(guardDir, ["upgrade"]);
  assert.match(upgRes.stdout, /REQ-001-checkout-ui\/uml\/wireframe\.puml|偵測到包含前端介面描述/);

  // 4. deprecate digit-prefixed slug (REQ-002-2fa-login) & _deprecated file collision guard
  assert.equal(runCli(guardDir, ["new", "--name", "2fa-login"]).status, 0);
  assert.equal(runCli(guardDir, ["finalize", "--name", "2fa-login"]).status, 0);
  assert.ok(fs.existsSync(path.join(guardDir, "project", "REQ-002-2fa-login")), "REQ-002-2fa-login should exist");

  const depRes = runCli(guardDir, ["deprecate", "--id", "2", "--force", "--reason", "Replaced"]);
  assert.equal(depRes.status, 0, depRes.stderr);
  assert.ok(
    fs.existsSync(path.join(guardDir, "project", "_deprecated", "REQ-002-2fa-login")),
    "deprecate --id 2 should match REQ-002-2fa-login instead of misparsing 002-2"
  );

  // getLatestMaxReqId must still see REQ-002 in _deprecated even if excluded
  const maxId = getLatestMaxReqId(guardDir, path.join(guardDir, "project"), null, null, "REQ-002-2fa-login");
  assert.ok(maxId >= 2, `deprecated REQ-002 should prevent ID reuse (got ${maxId})`);

  // Refuses deprecate when project/_deprecated is a regular file
  const fileGuardDir = makeTempDir("sa-spec-depfile-");
  t.after(() => fs.rmSync(fileGuardDir, { recursive: true, force: true }));
  assert.equal(runCli(fileGuardDir, ["init", "--lang", "en"]).status, 0);
  assert.equal(runCli(fileGuardDir, ["new", "--name", "alpha"]).status, 0);
  assert.equal(runCli(fileGuardDir, ["finalize", "--name", "alpha"]).status, 0);
  fs.writeFileSync(path.join(fileGuardDir, "project", "_deprecated"), "blocker", "utf8");
  const depFail = runCli(fileGuardDir, ["deprecate", "--id", "REQ-001", "--force"]);
  assert.notEqual(depFail.status, 0, "deprecate must abort when project/_deprecated is a file");
  assert.ok(fs.existsSync(path.join(fileGuardDir, "project", "REQ-001-alpha")), "active dir must remain intact");

  // 5. Bare remote workflow: revise from origin/main, finalize pull --ff-only on main, diverged abort, stale branch vs _deprecated
  const remoteDir = makeTempDir("sa-spec-bare-");
  const c1Dir = makeTempDir("sa-spec-c1-");
  const c2Dir = makeTempDir("sa-spec-c2-");
  t.after(() => {
    fs.rmSync(remoteDir, { recursive: true, force: true });
    fs.rmSync(c1Dir, { recursive: true, force: true });
    fs.rmSync(c2Dir, { recursive: true, force: true });
  });

  git(remoteDir, "init", "--bare");
  git(c1Dir, "clone", remoteDir, ".");
  initGitUser(c1Dir);
  assert.equal(runCli(c1Dir, ["init", "--lang", "en"]).status, 0);
  git(c1Dir, "add", "-A");
  git(c1Dir, "commit", "-m", "init");
  const mainBranch = getCurrentBranch(c1Dir);
  git(c1Dir, "push", "-u", "origin", mainBranch);

  // c2 clones before REQ-001 exists on main
  git(c2Dir, "clone", remoteDir, ".");
  initGitUser(c2Dir);

  // c1 finalizes REQ-001-login -> pushed to origin/main
  assert.equal(runCli(c1Dir, ["new", "--name", "login"]).status, 0);
  const finC1 = runCli(c1Dir, ["finalize", "--name", "login"]);
  assert.equal(finC1.status, 0, `${finC1.stdout}\n${finC1.stderr}`);

  // c2 also verifies revise skips unmerged-only dir and finds REQ-001 on origin/main
  git(c2Dir, "checkout", "-b", "feat/unmerged-only");
  fs.mkdirSync(path.join(c2Dir, "project", "REQ-099-ghost"), { recursive: true });
  fs.writeFileSync(path.join(c2Dir, "project", "REQ-099-ghost", "srs.md"), "# Ghost\n", "utf8");
  git(c2Dir, "add", "-A");
  git(c2Dir, "commit", "-m", "ghost");
  git(c2Dir, "checkout", mainBranch);
  const badRevise = runCli(c2Dir, ["revise", "--id", "REQ-099"]);
  assert.notEqual(badRevise.status, 0, "revise must not match unmerged-only branch dir");

  const goodRevise = runCli(c2Dir, ["revise", "--id", "REQ-001"]);
  assert.equal(goodRevise.status, 0, goodRevise.stderr);
  assert.ok(fs.existsSync(path.join(c2Dir, "project", "REQ-001-login", "srs.md")));
  git(c2Dir, "checkout", mainBranch);
  git(c2Dir, "branch", "-D", "feat/REQ-001-login");

  // c1 deprecates REQ-001 -> origin/main now has project/_deprecated/REQ-001-login
  assert.equal(runCli(c1Dir, ["deprecate", "--id", "REQ-001", "--force"]).status, 0);
  git(c2Dir, "fetch", "origin");
  // In c2 (whose merge-base did NOT have _deprecated/REQ-001-login), mainBranchHasSameReqDir must return false
  assert.equal(
    mainBranchHasSameReqDir(c2Dir, mainBranch, "origin", "REQ-001-login"),
    false,
    "stale branch must not treat origin/main _deprecated dir as active match"
  );

  // Diverged local main aborts finalize before modifying project/
  git(c2Dir, "checkout", mainBranch);
  fs.writeFileSync(path.join(c2Dir, "local-diverge.txt"), "x", "utf8");
  git(c2Dir, "add", "local-diverge.txt");
  git(c2Dir, "commit", "-m", "diverge");
  assert.equal(runCli(c2Dir, ["new", "--name", "draft-on-main"]).status, 0);
  const divergedFin = runCli(c2Dir, ["finalize", "--name", "draft-on-main"]);
  assert.notEqual(divergedFin.status, 0, "finalize on diverged main must fail before mutating project/");
  assert.match(divergedFin.stderr + divergedFin.stdout, /Git 同步中止|pull|ff-only/i);
  assert.ok(fs.existsSync(path.join(c2Dir, "project", "draft-on-main")), "draft dir should remain untouched after diverged abort");
});

test("#46 regression tests for Validator, Map, and i18n bug fixes", (t) => {
  const {
    inspectOpenApiPathsAndRefs,
    extractDbTables,
    extractDbTableSchemas,
    validateSingleRequirementDir,
    checkIndexSync
  } = require("../src/validator");
  const {
    buildRiskMap,
    queryFocusBlastRadius,
    extractForeignKeys,
    buildInteractiveRiskMapHtml
  } = require("../src/map");
  const {
    buildRefsMarkdown,
    extractDeprecationMeta,
    escapeIndexCell,
    parseIndexRows,
    extractSrsMetadata,
    buildLocalizedAgentsMarkdown,
    stripDeprecatedHandoffSection,
    detectProjectLanguage
  } = require("../src/i18n");

  // 1. OpenAPI validator fixes
  const openApiSample = [
    "openapi: 3.0.3",
    "info:",
    "  title: Test API",
    "paths:",
    "  /orders:",
    "    post:",
    "      description: |",
    "        responses:",
    "          200: fake inside block scalar",
    "      requestBody:",
    "        content:",
    "          application/json:",
    "            schema:",
    "              $ref: './common.yaml#/components/schemas/ExternalOnly'",
    "      responses:",
    "        '200':",
    "          description: OK",
    "          # $ref: '#/components/schemas/CommentedOut'",
    "        default:",
    "          $ref: '#/components/schemas/MissingErr'",
    "  /missing-resp:",
    "    get:",
    "      summary: oops",
    "components:",
    "  schemas:",
    "    Dummy:",
    "      type: object"
  ].join("\n");
  const oa = inspectOpenApiPathsAndRefs(openApiSample);
  assert.equal(oa.endpoints.length, 2);
  assert.deepEqual(oa.missingResponses, [{ path: "/missing-resp", method: "get" }]);
  assert.deepEqual(oa.missingRefs, [{ section: "schemas", name: "MissingErr" }]);

  // 2. DB schema parser: quoted schema + MySQL ENGINE + column table validation
  const dbSample = [
    "# DB Schema",
    "",
    "```sql",
    'CREATE TABLE "public"."ledger_entries" (',
    "  id BIGINT PRIMARY KEY,",
    '  account_id BIGINT NOT NULL REFERENCES "public"."accounts" ("id")',
    ") ENGINE=InnoDB;",
    "```",
    "",
    "## Table: `ledger_entries`",
    "",
    "| Column | Type | Nullable | Constraints | Note |",
    "|---|---|---|---|---|",
    "| id | BIGINT | NO | PK | entry id |",
    "| account_id | BIGINT | NO | FK | ref |"
  ].join("\n");
  const tables = extractDbTables(dbSample);
  assert.ok(tables.includes("ledger_entries"), "should extract unquoted table name from quoted schema");
  const schemas = extractDbTableSchemas(dbSample);
  assert.ok(schemas.some((s) => s.table === "ledger_entries" && s.columns.length >= 2));

  // 3. PUML, SRS, YAML & history validation in single req dir + checkIndexSync _deprecated check
  const dir = makeTempDir("sa-spec-val-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.equal(runCli(dir, ["init", "--lang", "en"]).status, 0);
  assert.equal(runCli(dir, ["new", "--name", "billing"]).status, 0);
  assert.equal(runCli(dir, ["finalize", "--name", "billing"]).status, 0);

  const reqDir = path.join(dir, "project", "REQ-001-billing");
  fs.writeFileSync(
    path.join(reqDir, "uml", "sequence.puml"),
    "' @startwrong comment ignored\n@startuml\nentity Order ||--o{ Item : has\n@enduml\n",
    "utf8"
  );
  fs.writeFileSync(
    path.join(reqDir, "uml", "mismatch.puml"),
    "@startsequence\nA -> B\n@enduml\n",
    "utf8"
  );
  fs.writeFileSync(
    path.join(reqDir, "srs.md"),
    "# Billing\n\n- Status: Pending\n\n## Overview\n\nNo API key required for internal batch.\n\n### UI Notes\n\nInternal only.\n",
    "utf8"
  );
  fs.writeFileSync(
    path.join(reqDir, "openapi.yaml"),
    'openapi: 3.0.3\ninfo:\n  title: "Billing: v1" # comment: ignored\n  version: 1.0.0\n  description: |2-\n    Multi-line desc\npaths: {}\n',
    "utf8"
  );
  fs.writeFileSync(path.join(reqDir, "history.md"), "# History\n\n- Status: Pending   \n", "utf8");
  const reqIssues = validateSingleRequirementDir(reqDir, "REQ-001-billing").map((i) => i.msg);
  assert.ok(reqIssues.some((i) => /mismatch\.puml.*起訖標記不一致|@startsequence/.test(i)), "should flag @start/@end mismatch");
  assert.ok(!reqIssues.some((i) => /sequence\.puml/.test(i)), `ER sequence.puml should be valid: ${reqIssues.join("; ")}`);
  assert.ok(!reqIssues.some((i) => /openapi\.yaml/.test(i)), `valid YAML block scalar/title should pass: ${reqIssues.join("; ")}`);

  // Deprecate REQ-001, then corrupt _deprecated/index.md while leaving project/index.md synced
  assert.equal(runCli(dir, ["deprecate", "--id", "REQ-001", "--force"]).status, 0);
  fs.writeFileSync(path.join(dir, "project", "_deprecated", "index.md"), "# Deprecated Index\n\n(tampered)\n", "utf8");
  const idxSync = checkIndexSync(dir, { silent: true });
  assert.equal(idxSync.activeOk, true);
  assert.equal(idxSync.deprecatedOk, false);
  assert.equal(idxSync.ok, false);

  // 4. map.js fixes: safeJson escaping, __ROOT__, Out-of-Scope JA/KO, zh-CN domain, FK filtering, bare REQ-1 query
  const mapDir = makeTempDir("sa-spec-map-");
  t.after(() => fs.rmSync(mapDir, { recursive: true, force: true }));
  assert.equal(runCli(mapDir, ["init", "--lang", "ja"]).status, 0);
  assert.equal(runCli(mapDir, ["new", "--name", "catalog"]).status, 0);
  assert.equal(runCli(mapDir, ["finalize", "--name", "catalog"]).status, 0);
  fs.writeFileSync(
    path.join(mapDir, "project", "REQ-001-catalog", "srs.md"),
    "# </script><!-- xss -->\n\n## 実装対象外\n\nAuthentication and payment are out of scope.\n",
    "utf8"
  );
  const rm = buildRiskMap(mapDir);
  assert.equal(
    rm.requirements[0].riskReasons.some((r) => /敏感領域/.test(r)),
    false,
    "JA 実装対象外 should exclude Out-of-Scope auth/payment"
  );
  assert.ok(queryFocusBlastRadius(rm, "REQ-1"), "bare REQ-1 should match REQ-001-catalog");
  assert.equal(queryFocusBlastRadius(rm, "nonexistent-slug"), null, "non-REQ query must not fallback loosely");

  const htmlOut = buildInteractiveRiskMapHtml(rm);
  assert.doesNotMatch(htmlOut, /<\/script><!--/i);
  assert.match(htmlOut, /id === "__ROOT__"/);

  const fks = extractForeignKeys(
    'CREATE TABLE t (user_id INT REFERENCES "public"."users" ("id"));\n- 外部キー: VARCHAR(50)\n- 외래 키: orders.id\n'
  );
  assert.ok(fks.includes("users"), "should extract users from quoted schema SQL REFERENCES");
  assert.ok(fks.includes("orders"), "should extract orders from KO FK label");
  assert.ok(!fks.some((f) => /varchar/i.test(f)), "SQL types must not be treated as FK target tables");

  const refsMd = buildRefsMarkdown("en", {
    requirements: [
      {
        id: "REQ-001",
        dir: "REQ-001-orders",
        status: "Pending",
        jira: "-",
        tables: [],
        apis: ["POST /v1/orders/{id}:cancel", "TRACE /debug"],
        directNeighbors: []
      }
    ],
    tables: [],
    apis: []
  });
  assert.match(refsMd, /POST \/v1\/orders\/\{id\}:cancel/);
  assert.match(refsMd, /TRACE \/debug/);

  // 5. i18n.js fixes
  const depMeta = extractDeprecationMeta(
    "- **Deprecated Date:** 2020-01-01\n<!-- sa-spec:deprecation-handoff:start -->\n- **Deprecated Date:** 2026-12-15\n- **Reason:** Legacy\n<!-- sa-spec:deprecation-handoff:end -->\n"
  );
  assert.equal(depMeta.date, "2026-12-15");
  assert.equal(depMeta.reason, "Legacy");
  assert.equal(escapeIndexCell("line1\r\nline2 | a"), "line1 line2 \\| a");

  const parsedRows = parseIndexRows(
    "| **ID** | **Title** | **Status** | **Created** | **Updated** |\n|-|-|-|-|-|\n| REQ-001 | [dir](./REQ-001) | Draft | - | `t` |\n"
  );
  assert.equal(parsedRows.length, 1);
  assert.equal(parsedRows[0].id, "REQ-001");

  const srsMeta = extractSrsMetadata("# Title\n\n- **Jira:** `PROJ-42`\n- Encoding: UTF-8\n\n## 摘要（概要）\n\nQuick summary here.\n");
  assert.match(srsMeta.externalRef, /PROJ-42/);
  assert.equal(srsMeta.description, "Quick summary here.");
  const proseMeta = extractSrsMetadata("# Title\n\n- Jira: See ISO-8601 spec\n\n## Summary\n\nText.\n");
  assert.equal(proseMeta.externalRef, "");
  assert.ok(buildLocalizedAgentsMarkdown("en", TEMPLATES_DIR).length > 50);
  assert.equal(
    stripDeprecatedHandoffSection("Keep\r\n\r\n<!-- sa-spec:deprecation-handoff:start -->\r\nDrop\r\n<!-- sa-spec:deprecation-handoff:end -->\r\n"),
    "Keep\n"
  );

  const zhCnDir = makeTempDir("sa-spec-langpri-");
  t.after(() => fs.rmSync(zhCnDir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(zhCnDir, "project"), { recursive: true });
  fs.writeFileSync(
    path.join(zhCnDir, "project", "system-spec.md"),
    "# System\n\n- Language: zh-CN (Simplified Chinese, technical terms in English)\n",
    "utf8"
  );
  assert.equal(detectProjectLanguage(zhCnDir).code, "zh-CN");

  fs.writeFileSync(
    path.join(zhCnDir, "project", "system-spec.md"),
    "# System\n\n- Language: 繁體中文（專有名詞保留 English）\n",
    "utf8"
  );
  assert.equal(detectProjectLanguage(zhCnDir).code, "zh-TW");
});

test("#47 regression tests for PDF, Instructions, Symlink Rules, and Windows/Shell scripts", (t) => {
  const { buildHtmlDocument, sanitizeSvg, sanitizeUrl } = require("../src/pdf");

  // 1. parseInline token safety + base href + standalone CR + 4-space closing fence + single-dash table
  const htmlPdf = buildHtmlDocument(
    "Security & MD",
    "[\x00TOK_0\x00](https://example.com) **bold _em_**\r# Next\r```js\n    ```\nstill code\n```\n| A | B |\n|-|:-:|\n| 1 | 2 |\n",
    { noUmlRender: true, lang: "en", baseDir: "/tmp/spec-dir" }
  );
  assert.match(htmlPdf, /<base href="file:\/\/\/tmp\/spec-dir\/" \/>/);
  assert.match(htmlPdf, /<h1>Next<\/h1>/);
  assert.match(htmlPdf, /still code/);
  assert.match(htmlPdf, /<table>[\s\S]*<th[^>]*>A<\/th>[\s\S]*<td[^>]*>2<\/td>/);

  const htmlOnlyDoc = buildHtmlDocument("HTML Only", "Hello", {
    noUmlRender: true,
    lang: "en",
    baseDir: "/tmp/spec-dir",
    htmlOnly: true
  });
  assert.doesNotMatch(htmlOnlyDoc, /<base href=/);

  // 2. sanitizeSvg obfuscation bypasses & clean attribute removal
  const bypassSvg =
    '<svg/onload=alert(1)><scr<script>ipt>evil()</script><iframe src="x"></iframe><animate attributeName="href" to="javascript:1"/><a href="&#106;avascript:alert(1)"><text onclick="x()">Clean</text></a></svg>';
  const cleaned = sanitizeSvg(bypassSvg);
  assert.doesNotMatch(cleaned, /<script|<iframe|<animate|onload=|onclick=|javascript:/i);
  assert.match(cleaned, /<text>Clean<\/text>/);

  // 3. sanitizeUrl data: allowlist
  assert.equal(sanitizeUrl("data:image/svg+xml,<svg onload=1>"), "#");
  assert.equal(sanitizeUrl("data:image/png;base64,iVBORw0KGgo="), "data:image/png;base64,iVBORw0KGgo=");

  // 4. instructions/templates prototype keys & symlinked .sa-spec/rules/*.md
  const dir = makeTempDir("sa-spec-inst-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.equal(runCli(dir, ["init", "--lang", "en"]).status, 0);

  const protoInst = runCli(dir, ["instructions", "constructor"]);
  assert.notEqual(protoInst.status, 0);
  assert.doesNotMatch(protoInst.stderr, /TypeError/);

  const protoTpl = runCli(dir, ["templates", "srs", "--lang", "constructor"]);
  assert.notEqual(protoTpl.status, 0);
  assert.doesNotMatch(protoTpl.stderr, /TypeError/);

  const ruleTarget = path.join(dir, "shared-rule.md");
  fs.writeFileSync(ruleTarget, "# Custom Sym Rule\n\nAlways verify auth.\n", "utf8");
  const customRulesDir = path.join(dir, ".sa-spec", "rules");
  fs.mkdirSync(customRulesDir, { recursive: true });
  fs.symlinkSync(ruleTarget, path.join(customRulesDir, "custom-sym.md"));

  const rulesList = JSON.parse(runCli(dir, ["rules", "--list", "--json"]).stdout);
  assert.ok(rulesList.rules.some((r) => r.name === "custom-sym"), "symlinked rule should appear in rules --list");
  const symRuleOut = runCli(dir, ["rules", "custom-sym"]);
  assert.equal(symRuleOut.status, 0, symRuleOut.stderr);
  assert.match(symRuleOut.stdout, /Custom Sym Rule/);

  // 5. Windows .bat CRLF line endings and .gitattributes
  const gitAttrs = fs.readFileSync(path.join(ROOT_DIR, ".gitattributes"), "utf8");
  assert.match(gitAttrs, /^\*\.bat text eol=crlf/m);
  for (const bat of ["install.bat", "update.bat", "uninstall.bat", "ui.bat"]) {
    const raw = fs.readFileSync(path.join(ROOT_DIR, bat), "utf8");
    assert.ok(raw.includes("\r\n"), `${bat} must use CRLF line endings`);
    assert.equal(/(^|[^\r])\n/.test(raw), false, `${bat} must not contain lone LF`);
  }
});

test("#48 Salt wireframe braces, OpenAPI flow mapping title, PDF SVG/JSON CSS, and srs/history consistency check", (t) => {
  const { validateSingleRequirementDir } = require("../src/validator");
  const { buildHtmlDocument, sanitizeSvg } = require("../src/pdf");

  const dir = makeTempDir("sa-spec-48-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.equal(runCli(dir, ["init", "--lang", "zh-TW"]).status, 0);
  assert.equal(runCli(dir, ["new", "--name", "coupon-ui"]).status, 0);
  assert.equal(runCli(dir, ["finalize", "--name", "coupon-ui"]).status, 0);

  const reqDir = path.join(dir, "project", "REQ-001-coupon-ui");

  // 1. Salt wireframe with nested {+ ... }, {# ... }, ---- dividers, {{REQ_ID}}, and 15" literal quote
  fs.writeFileSync(
    path.join(reqDir, "uml", "wireframe.puml"),
    [
      "@startsalt",
      "{+",
      "  {{REQ_ID}} 優惠券設定 (15\" 寬版)",
      "  {#",
      "    名稱 | 門檻 | 折扣",
      "    滿額折 | 500 | 50",
      "  }",
      "  ----",
      "  {",
      "    [取消] | [儲存]",
      "  }",
      "  ----",
      "}",
      "@endsalt"
    ].join("\n"),
    "utf8"
  );

  // 2. OpenAPI YAML with single-line flow mapping on `title:` schema property
  fs.writeFileSync(
    path.join(reqDir, "openapi.yaml"),
    [
      "openapi: 3.0.3",
      "info:",
      '  title: "Coupon API"',
      "  version: 1.0.0",
      "paths:",
      "  /coupons:",
      "    post:",
      "      responses:",
      "        '200':",
      "          description: OK",
      "components:",
      "  schemas:",
      "    Coupon:",
      "      type: object",
      "      properties:",
      '        title: { type: string, example: "滿 $500 折 $50" }'
    ].join("\n"),
    "utf8"
  );

  fs.writeFileSync(
    path.join(reqDir, "srs.md"),
    [
      "# REQ-001 優惠券設定",
      "",
      "- 狀態：待確認",
      "- 最新版本：v0.1",
      "",
      "## 摘要",
      "設定優惠券。",
      "",
      "## 功能需求",
      "POST /coupons 建立優惠券。",
      "",
      "## 驗收條件",
      "- 可建立優惠券。"
    ].join("\n"),
    "utf8"
  );
  fs.writeFileSync(
    path.join(reqDir, "handoff.md"),
    [
      "# 交接摘要",
      "",
      "- 狀態：待確認",
      "",
      "## API 契約",
      "POST /coupons",
      "",
      "## DB 變更",
      "coupons",
      "",
      "## UI / 畫面規格",
      "參考 `uml/wireframe.puml`",
      "",
      "## 驗收條件",
      "- 可建立優惠券。"
    ].join("\n"),
    "utf8"
  );
  fs.writeFileSync(
    path.join(reqDir, "db-schema.md"),
    "# DB Schema\n\n- 狀態：待確認\n\n## coupons\n\n| 欄位 | 型別 |\n|---|---|\n| id | BIGINT |\n",
    "utf8"
  );

  const issues = validateSingleRequirementDir(reqDir, "REQ-001-coupon-ui", { isDraft: true }).map((i) => i.msg);
  assert.ok(!issues.some((m) => /wireframe\.puml|大括號不成對/.test(m)), `Salt wireframe should pass: ${issues.join("; ")}`);
  assert.ok(!issues.some((m) => /title 欄位含未加引號的冒號/.test(m)), `Flow mapping title should pass: ${issues.join("; ")}`);

  // 3 & 4. SVG inline width/height style stripping + PDF CSS responsive SVG & ligature/JSON wrapping rules
  const scaledSvg = sanitizeSvg('<svg viewBox="0 0 1200 400" style="width:1200px;height:400px;background:#FFFFFF;" width="1200px" height="400px"><text>否</text></svg>');
  assert.doesNotMatch(scaledSvg, /width:1200px|height:400px/i);
  assert.match(scaledSvg, /background:#FFFFFF/);

  const pdfHtml = buildHtmlDocument(
    "PDF CSS",
    '`400 Bad Request` `FR-01`\n\n```json\n{\n  "ok": true\n}\n```\n\n| 版本 | 日期 | 異動摘要 | 狀態 |\n|---|---|---|---|\n| v0.1 | 2026-12-31 | 初版建立 | 待確認 |\n',
    {
      noUmlRender: true,
      lang: "zh-TW"
    }
  );
  assert.match(pdfHtml, /font-variant-ligatures:\s*none/);
  assert.match(pdfHtml, /box-decoration-break:\s*clone/);
  assert.match(pdfHtml, /max-width:\s*100%\s*!important;\s*width:\s*auto\s*!important;\s*height:\s*auto\s*!important;\s*max-height:\s*210mm\s*!important;/);
  assert.match(pdfHtml, /tab-size:\s*2/);
  assert.match(pdfHtml, /th\.nowrap,\s*td\.nowrap\s*\{[^}]*white-space:\s*nowrap/);
  assert.match(pdfHtml, /<td class="nowrap" style="text-align:left">v0\.1<\/td>/);
  assert.match(pdfHtml, /<td class="nowrap" style="text-align:left">2026-12-31<\/td>/);

  // 5. srs.md vs history.md version/status consistency check
  const wfPath = path.join(reqDir, "uml", "wireframe.puml");
  fs.writeFileSync(wfPath, fs.readFileSync(wfPath, "utf8").replace("{{REQ_ID}}", "REQ-001"), "utf8");
  fs.writeFileSync(
    path.join(reqDir, "history.md"),
    "| 版本 | 日期 | 異動類型 | 異動摘要 | 影響範圍 | 狀態 |\n|---|---|---|---|---|---|\n| v0.2 | 2026-12-31 | 修訂 | 確認規格 | SRS | 已確認 |\n",
    "utf8"
  );

  // Non-strict: outputs WARNING but keeps exit code 0
  const warnRes = runCli(dir, ["check"]);
  assert.equal(warnRes.status, 0, warnRes.stdout + warnRes.stderr);
  assert.match(warnRes.stdout, /WARNING/);
  assert.match(warnRes.stdout, /db-schema\.md 與 handoff\.md/);

  // Strict: fails with exit code 1 and SRS_HISTORY_MISMATCH
  const strictRes = runCli(dir, ["check", "--strict", "--json"]);
  assert.equal(strictRes.status, 1, strictRes.stdout);
  const strictJson = JSON.parse(strictRes.stdout);
  assert.equal(strictJson.ok, false);
  assert.ok(strictJson.issues.some((i) => i.rule === "SRS_HISTORY_MISMATCH"));

  // Align srs.md to v0.2 / 已確認 (and handoff/db-schema status) -> strict passes
  for (const f of ["srs.md", "handoff.md", "db-schema.md"]) {
    const p = path.join(reqDir, f);
    fs.writeFileSync(
      p,
      fs.readFileSync(p, "utf8")
        .replace("- 狀態：待確認", "- 狀態：已確認")
        .replace("- 最新版本：v0.1", "- 最新版本：v0.2"),
      "utf8"
    );
  }
  const passStrict = runCli(dir, ["check", "--strict", "--json"]);
  assert.equal(passStrict.status, 0, passStrict.stdout);
  const passJson = JSON.parse(passStrict.stdout);
  assert.equal(passJson.ok, true);
  assert.equal(passJson.warnings.length, 0);
});

test("#49 sa-spec ui local web studio serves workspaces, req specs, risk map, and deterministic actions", async (t) => {
  const { Readable } = require("stream");
  const { createUiRequestHandler } = require("../src/ui");

  const ws1 = makeTempDir("sa-spec-ui-ws1-");
  const ws2 = makeTempDir("sa-spec-ui-ws2-");
  const nonSpecDir = makeTempDir("sa-spec-ui-bad-");
  const regDir = makeTempDir("sa-spec-ui-reg-");
  t.after(() => {
    fs.rmSync(ws1, { recursive: true, force: true });
    fs.rmSync(ws2, { recursive: true, force: true });
    fs.rmSync(nonSpecDir, { recursive: true, force: true });
    fs.rmSync(regDir, { recursive: true, force: true });
  });

  const prevReg = process.env.SA_SPEC_UI_WORKSPACES_FILE;
  process.env.SA_SPEC_UI_WORKSPACES_FILE = path.join(regDir, "workspaces.json");
  t.after(() => {
    if (prevReg === undefined) delete process.env.SA_SPEC_UI_WORKSPACES_FILE;
    else process.env.SA_SPEC_UI_WORKSPACES_FILE = prevReg;
  });

  assert.equal(runCli(ws1, ["init", "--lang", "zh-TW"]).status, 0);
  assert.equal(runCli(ws1, ["new", "--name", "cart", "--no-ui"]).status, 0);
  assert.equal(runCli(ws1, ["finalize", "--name", "cart"]).status, 0);
  assert.equal(runCli(ws2, ["init", "--lang", "en"]).status, 0);

  const badPortRes = runCli(ws1, ["ui", "--port", "not-a-port", "--no-open"]);
  assert.notEqual(badPortRes.status, 0);

  const handler = createUiRequestHandler({
    initialCwd: ws1,
    rootDir: ROOT_DIR,
    packageVersion: PKG_VERSION,
    pickFolder: () => ({ ok: true, cancelled: false, path: ws2 }),
    getExpectedPort: () => 4310
  });
  const reqHttp = async (method, reqPath, bodyObj = null, extraHeaders = {}) => {
    const payload = bodyObj ? JSON.stringify(bodyObj) : null;
    const req = Readable.from(payload ? [Buffer.from(payload, "utf8")] : []);
    req.method = method;
    req.url = reqPath;
    req.headers = {
      ...(payload ? { "content-type": "application/json", "content-length": String(Buffer.byteLength(payload)) } : {}),
      ...extraHeaders
    };

    const chunks = [];
    let statusCode = 200;
    const res = {
      writeHead(code) {
        statusCode = code;
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
      }
    };
    await handler(req, res);
    return { status: statusCode, text: Buffer.concat(chunks).toString("utf8") };
  };

  // 1. HTML studio page (includes URL state persistence, relative link routing, and valid inline JS syntax)
  const vm = require("vm");
  const home = await reqHttp("GET", "/");
  assert.equal(home.status, 200);
  assert.match(home.text, /sa-spec Studio/);
  assert.match(home.text, /選擇資料夾/);
  assert.match(home.text, /syncUrlState/);
  assert.match(home.text, /resolveTabFromPath/);
  assert.match(home.text, /linkifyReqIds/);
  const scriptMatch = home.text.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "Studio HTML must contain <script>");
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1]), "Studio inline <script> must be valid JS");
  assert.match(home.text, /id="topProgress"/);
  assert.match(home.text, /renderLoadingState/);
  assert.match(home.text, /reqCache/);
  assert.match(home.text, /id="backToTopBtn"/);
  assert.match(home.text, /enhanceMasterSchemaNavigation/);
  assert.match(home.text, /appendPageFooter/);
  assert.match(home.text, /goBackView/);
  assert.match(home.text, /risk-map\.html/);
  assert.match(home.text, /renderDashboardView/);

  // 1b. Native folder picker API
  const picked = JSON.parse((await reqHttp("POST", "/api/pick-folder")).text);
  assert.equal(picked.ok, true);
  assert.equal(picked.path, ws2);

  // 2. Origin CSRF guard (external origin AND wrong localhost port)
  const evil = await reqHttp("POST", "/api/action", { ws: ws1, action: "check" }, { origin: "https://evil.example", host: "127.0.0.1:4310" });
  assert.equal(evil.status, 403);
  const wrongPort = await reqHttp("POST", "/api/action", { ws: ws1, action: "check" }, { origin: "http://localhost:3000", host: "127.0.0.1:4310" });
  assert.equal(wrongPort.status, 403);
  const badHost = await reqHttp("GET", "/api/workspaces", null, { host: "evil.example:4310" });
  assert.equal(badHost.status, 403);

  // 3. Workspaces list, add valid, reject non-spec, delete
  const wsList1 = JSON.parse((await reqHttp("GET", "/api/workspaces")).text);
  assert.equal(wsList1.workspaces.length, 1);

  const badAdd = await reqHttp("POST", "/api/workspaces", { path: nonSpecDir });
  assert.equal(badAdd.status, 400);

  const goodAdd = await reqHttp("POST", "/api/workspaces", { path: ws2 });
  assert.equal(goodAdd.status, 200);
  assert.equal(JSON.parse(goodAdd.text).workspaces.length, 2);

  // 4. Project overview + req detail + path traversal guard + risk map
  const proj = JSON.parse((await reqHttp("GET", `/api/project?ws=${encodeURIComponent(ws1)}`)).text);
  assert.equal(proj.requirements.length, 1);
  assert.equal(proj.requirements[0].dir, "REQ-001-cart");

  fs.writeFileSync(
    path.join(ws1, "project", "REQ-001-cart", "openapi.yaml"),
    [
      "openapi: 3.0.3",
      "info:",
      '  title: "Cart API"',
      "  version: 1.0.0",
      "paths:",
      "    /api/v1/cart/items:",
      "        post:",
      "            summary: |",
      "              加入購物車",
      "            responses:",
      "                '200':",
      "                    description: \"Color #FF0000 OK\"",
      "components:",
      "    schemas:",
      "        CartItem:",
      "            type: object",
      "            required: [sku]",
      "            properties:",
      '                sku: { type: string, enum: [A, B], description: "商品料號 #1", example: "SKU-100" }'
    ].join("\n"),
    "utf8"
  );

  const reqDetail = JSON.parse(
    (await reqHttp("GET", `/api/req?ws=${encodeURIComponent(ws1)}&dir=REQ-001-cart&deprecated=0`)).text
  );
  assert.equal(reqDetail.id, "REQ-001");
  assert.equal(reqDetail.files.srs.exists, true);
  assert.match(reqDetail.files.srs.html, /REQ-001/);
  assert.equal(reqDetail.files.openapi.details.info.title, "Cart API");
  assert.equal(reqDetail.files.openapi.details.endpoints[0].summary, "加入購物車");
  assert.equal(reqDetail.files.openapi.details.endpoints[0].responses[0].code, "200");
  assert.equal(reqDetail.files.openapi.details.endpoints[0].responses[0].description, "Color #FF0000 OK");
  assert.equal(reqDetail.files.openapi.details.schemas[0].properties[0].name, "sku");
  assert.equal(reqDetail.files.openapi.details.schemas[0].properties[0].required, true);
  assert.equal(reqDetail.files.openapi.details.schemas[0].properties[0].description, "商品料號 #1");

  const unregisteredProj = await reqHttp("GET", `/api/project?ws=${encodeURIComponent(nonSpecDir)}`);
  assert.equal(unregisteredProj.status, 400);
  const badPdfTarget = await reqHttp("POST", "/api/action", { ws: ws1, action: "pdf", target: "../bad" });
  assert.equal(badPdfTarget.status, 400);
  const badAction = await reqHttp("POST", "/api/action", { ws: ws1, action: "unknown" });
  assert.equal(badAction.status, 400);

  // Symlink escape guard inside REQ dir
  const outsideSecret = path.join(regDir, "secret.md");
  fs.writeFileSync(outsideSecret, "# SECRET", "utf8");
  const leakPath = path.join(ws1, "project", "REQ-001-cart", "uml", "leak.puml");
  fs.symlinkSync(outsideSecret, leakPath);
  const reqAfterSym = JSON.parse(
    (await reqHttp("GET", `/api/req?ws=${encodeURIComponent(ws1)}&dir=REQ-001-cart&deprecated=0`)).text
  );
  assert.equal(reqAfterSym.files.uml.some((u) => u.name === "leak.puml"), false);
  fs.rmSync(leakPath, { force: true });

  const traversal = await reqHttp("GET", `/api/req?ws=${encodeURIComponent(ws1)}&dir=../secret`);
  assert.equal(traversal.status, 404);

  const riskHtml = await reqHttp("GET", `/api/risk-map-html?ws=${encodeURIComponent(ws1)}`);
  assert.equal(riskHtml.status, 200);
  assert.match(riskHtml.text, /<html/i);
  assert.match(riskHtml.text, /standaloneBackBtn/);

  // 5. Deterministic action: check --strict & reindex
  const chk = JSON.parse((await reqHttp("POST", "/api/action", { ws: ws1, action: "check" })).text);
  assert.equal(chk.ok, true);
  assert.equal(chk.json.ok, true);

  const reidx = JSON.parse((await reqHttp("POST", "/api/action", { ws: ws1, action: "reindex" })).text);
  assert.equal(reidx.ok, true);
  const refsAfterReindex = fs.readFileSync(path.join(ws1, "project", "refs.md"), "utf8");
  assert.match(refsAfterReindex, /\[REQ-001-cart\]\(\.\/REQ-001-cart\/srs\.md\)|\[REQ-001\]\(\.\/REQ-001-cart\/openapi\.yaml\)/);

  // 6. Remove ws2, then verify `sa-spec upgrade` auto-registers it again
  const delRes = await reqHttp("DELETE", "/api/workspaces", { path: ws2 });
  assert.equal(delRes.status, 200);
  assert.equal(JSON.parse(delRes.text).workspaces.length, 1);

  const upgWs2 = runCli(ws2, ["upgrade"], { SA_SPEC_NO_UI_REGISTER: "0" });
  assert.equal(upgWs2.status, 0, upgWs2.stderr);
  assert.match(upgWs2.stdout, /sa-spec ui/);
  const wsListAfterUpg = JSON.parse((await reqHttp("GET", "/api/workspaces")).text);
  assert.ok(wsListAfterUpg.workspaces.some((w) => w.path === fs.realpathSync(ws2) || w.path === ws2));
});

test("#50 static Pages export (ui --export) and commit-time pagesDeploy preference memory", (t) => {
  const vm = require("vm");
  const ws = makeTempDir("sa-spec-pages-");
  t.after(() => fs.rmSync(ws, { recursive: true, force: true }));
  assert.equal(runCli(ws, ["init", "--lang", "zh-TW"]).status, 0);
  const newRes = runCli(ws, ["new", "--name", "login", "--no-ui"]);
  assert.equal(newRes.status, 0, newRes.stderr);

  // Initially pagesDeploy is unset and commit instructions mention asking before finalize
  const instBefore = runCli(ws, ["instructions", "commit", "--json"]);
  assert.equal(instBefore.status, 0, instBefore.stderr);
  const parsedBefore = JSON.parse(instBefore.stdout);
  assert.equal(parsedBefore.context.systemSpec.pagesDeploy, "unset");
  assert.ok(parsedBefore.steps.some((s) => s.includes("pagesDeploy")));

  // Export static Pages bundle
  const exportRes = runCli(ws, ["ui", "--export", "public-site"]);
  assert.equal(exportRes.status, 0, exportRes.stderr);
  const outDir = path.join(ws, "public-site");
  assert.ok(fs.existsSync(path.join(outDir, "index.html")));
  assert.ok(fs.existsSync(path.join(outDir, "risk-map.html")));
  assert.ok(fs.existsSync(path.join(outDir, "data", "project.json")));
  assert.ok(fs.existsSync(path.join(outDir, "data", "reqs", "login.json")));
  const staticHtml = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
  assert.match(staticHtml, /const STATIC_MODE = true;/);
  const scriptMatch = staticHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1]));

  // Export static Pages bundle with default dir (`sa-spec ui --export --online-uml` or `sa-spec ui --export`)
  const defaultExportRes = runCli(ws, ["ui", "--export"]);
  assert.equal(defaultExportRes.status, 0, defaultExportRes.stderr);
  assert.ok(fs.existsSync(path.join(ws, "dist", "index.html")));

  // Invalid --pages fails fast before renaming draft directory
  const badPagesRes = runCli(ws, ["finalize", "--name", "login", "--skip-check", "--pages", "invalid"]);
  assert.notEqual(badPagesRes.status, 0);
  assert.ok(fs.existsSync(path.join(ws, "project", "login")));

  // Set GitHub Pages via finalize --pages github (with --skip-check since draft has TBD)
  const finRes = runCli(ws, ["finalize", "--name", "login", "--skip-check", "--pages", "github"]);
  assert.equal(finRes.status, 0, finRes.stderr);
  assert.ok(fs.existsSync(path.join(ws, ".github", "workflows", "sa-spec-pages.yml")));
  const wf = fs.readFileSync(path.join(ws, ".github", "workflows", "sa-spec-pages.yml"), "utf8");
  assert.match(wf, /sa-spec ui --export _site/);
  const sysSpec = fs.readFileSync(path.join(ws, "project", "system-spec.md"), "utf8");
  assert.match(sysSpec, /Pages 自動部署：github/);

  // Subsequent instructions commit remembers pagesDeploy === "github"
  const instAfter = runCli(ws, ["instructions", "commit", "--json"]);
  assert.equal(instAfter.status, 0, instAfter.stderr);
  assert.equal(JSON.parse(instAfter.stdout).context.systemSpec.pagesDeploy, "github");

  // Existing .gitlab-ci.yml must not be overwritten by `sa-spec pages --provider gitlab`
  const customGitlabCi = "# custom CI\nstages: [test]\n";
  fs.writeFileSync(path.join(ws, ".gitlab-ci.yml"), customGitlabCi, "utf8");
  const gitlabRes = runCli(ws, ["pages", "--provider", "gitlab"]);
  assert.equal(gitlabRes.status, 0, gitlabRes.stderr);
  assert.equal(fs.readFileSync(path.join(ws, ".gitlab-ci.yml"), "utf8"), customGitlabCi);

  // Updating preference to none via `sa-spec pages --provider none` also removes generated GitHub workflow
  const noneRes = runCli(ws, ["pages", "--provider", "none"]);
  assert.equal(noneRes.status, 0, noneRes.stderr);
  assert.equal(fs.existsSync(path.join(ws, ".github", "workflows", "sa-spec-pages.yml")), false);
  const instNone = JSON.parse(runCli(ws, ["instructions", "commit", "--json"]).stdout);
  assert.equal(instNone.context.systemSpec.pagesDeploy, "none");
});

test("#51 v0.3.0 QA audit regression suite: packaging, SVG XSS, symlink guard, OpenAPI parser, unborn Git, restore sync, and Pages CI", async (t) => {
  const { Readable } = require("stream");
  const { sanitizeSvg } = require("../src/pdf");
  const { createUiRequestHandler, exportStaticUi } = require("../src/ui");

  // 1. package.json files includes ui.sh and ui.bat, and ui.bat uses valid Windows CMD node version parsing
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
  assert.ok(pkg.files.includes("ui.sh"), "package.json files must include ui.sh");
  assert.ok(pkg.files.includes("ui.bat"), "package.json files must include ui.bat");
  const uiBatRaw = fs.readFileSync(path.join(ROOT_DIR, "ui.bat"), "utf8");
  assert.doesNotMatch(uiBatRaw, /\\'/, "ui.bat must not contain escaped single quotes inside node -p");
  assert.match(uiBatRaw, /delims=\./);

  // 2. SVG XSS bypasses (SMIL entity-encoded href & HTML5 desc/title integration point) + preserveAspectRatio
  const xssSvg =
    '<svg preserveAspectRatio="none"><desc><button formaction="javascript:alert(1)">click</button><base href="https://evil.example/"/></desc>' +
    '<a href="#"><set attributeName="&#x68;ref" to="javascript:alert(2)"/><text>hi</text></a></svg>';
  const cleanedSvg = sanitizeSvg(xssSvg);
  assert.doesNotMatch(cleanedSvg, /<set\b/i);
  assert.doesNotMatch(cleanedSvg, /<button\b/i);
  assert.doesNotMatch(cleanedSvg, /<base\b/i);
  assert.doesNotMatch(cleanedSvg, /javascript:/i);
  assert.match(cleanedSvg, /preserveAspectRatio="xMidYMid meet"/);

  // 3. Non-spec directory UI startup + symlink escape guard + security headers + OpenAPI :cancel & array<string>
  const nonSpec = makeTempDir("sa-spec-qa-nonspec-");
  const ws = makeTempDir("sa-spec-qa-ws-");
  const secretDir = makeTempDir("sa-spec-qa-secret-");
  const regDir = makeTempDir("sa-spec-qa-reg-");
  t.after(() => {
    fs.rmSync(nonSpec, { recursive: true, force: true });
    fs.rmSync(ws, { recursive: true, force: true });
    fs.rmSync(secretDir, { recursive: true, force: true });
    fs.rmSync(regDir, { recursive: true, force: true });
  });

  const prevReg = process.env.SA_SPEC_UI_WORKSPACES_FILE;
  process.env.SA_SPEC_UI_WORKSPACES_FILE = path.join(regDir, "workspaces.json");
  t.after(() => {
    if (prevReg === undefined) delete process.env.SA_SPEC_UI_WORKSPACES_FILE;
    else process.env.SA_SPEC_UI_WORKSPACES_FILE = prevReg;
  });

  const handlerEmpty = createUiRequestHandler({
    initialCwd: nonSpec,
    rootDir: ROOT_DIR,
    packageVersion: PKG_VERSION,
    getExpectedPort: () => 4310
  });
  const callHandler = async (h, method, reqPath, rawPayload = null, headers = {}) => {
    const req = Readable.from(rawPayload !== null ? [Buffer.from(rawPayload, "utf8")] : []);
    req.method = method;
    req.url = reqPath;
    req.headers = headers;
    let statusCode = 200;
    const chunks = [];
    const res = {
      writableEnded: false,
      destroyed: false,
      writeHead(code) { statusCode = code; },
      end(chunk) { if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8")); this.writableEnded = true; }
    };
    await h(req, res);
    return { status: statusCode, text: Buffer.concat(chunks).toString("utf8") };
  };

  // Non-spec initialCwd returns empty current instead of invalid path
  const wsEmpty = JSON.parse((await callHandler(handlerEmpty, "GET", "/api/workspaces")).text);
  assert.equal(wsEmpty.current, "");
  assert.equal(wsEmpty.workspaces.length, 0);

  // Sec-Fetch-Site: cross-site, Host spoofing, form text/plain POST -> 403; bad JSON -> 400; >64KB -> 413
  assert.equal((await callHandler(handlerEmpty, "POST", "/api/pick-folder", null, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await callHandler(handlerEmpty, "GET", "/api/workspaces", null, { host: "user@127.0.0.1:4310" })).status, 403);
  assert.equal((await callHandler(handlerEmpty, "POST", "/api/workspaces", "{}", { "content-type": "text/plain" })).status, 403);
  assert.equal((await callHandler(handlerEmpty, "POST", "/api/workspaces", "{bad json", { "content-type": "application/json" })).status, 400);
  assert.equal((await callHandler(handlerEmpty, "POST", "/api/workspaces", "a".repeat(70000), { "content-type": "application/json" })).status, 413);

  // Init workspace + create REQ with :cancel OpenAPI path + array<string> + symlinked system-spec
  assert.equal(runCli(ws, ["init", "--lang", "zh-TW"]).status, 0);
  assert.equal(runCli(ws, ["new", "--id", "REQ-001", "--name", "orders", "--no-ui"]).status, 0);
  const oaYaml = [
    "openapi: 3.0.3",
    "info:",
    '  title: "Orders API"',
    '  version: "1.0.0"',
    "paths:",
    '  "/v1/orders/{id}:cancel":',
    "    post:",
    '      summary: "取消訂單"',
    "      responses:",
    '        "200":',
    '          description: "OK"',
    "components:",
    "  schemas:",
    "    OrderPayload:",
    "      type: object",
    "      properties:",
    "        tags:",
    "          type: array",
    "          items:",
    "            type: string",
    '          description: "標籤清單"',
    "        createdAt:",
    "          format: date-time",
    "          type: string",
    ""
  ].join("\n");
  fs.writeFileSync(path.join(ws, "project", "REQ-001-orders", "openapi.yaml"), oaYaml, "utf8");

  const secretFile = path.join(secretDir, "secret.txt");
  fs.writeFileSync(secretFile, "TOP_SECRET_LEAK_MARKER", "utf8");
  fs.unlinkSync(path.join(ws, "project", "system-spec.md"));
  fs.symlinkSync(secretFile, path.join(ws, "project", "system-spec.md"));

  const handlerWs = createUiRequestHandler({ initialCwd: ws, rootDir: ROOT_DIR, packageVersion: PKG_VERSION });
  const projPayload = JSON.parse((await callHandler(handlerWs, "GET", `/api/project?ws=${encodeURIComponent(ws)}`)).text);
  assert.equal(projPayload.docs.systemSpec.exists, false, "Symlink escaping workspace must not be read");
  assert.doesNotMatch(JSON.stringify(projPayload), /TOP_SECRET_LEAK_MARKER/);

  const reqPayload = JSON.parse((await callHandler(handlerWs, "GET", `/api/req?ws=${encodeURIComponent(ws)}&dir=REQ-001-orders&deprecated=0`)).text);
  assert.equal(reqPayload.files.openapi.details.endpoints.length, 1);
  assert.equal(reqPayload.files.openapi.details.endpoints[0].path, "/v1/orders/{id}:cancel");
  const tagsProp = reqPayload.files.openapi.details.schemas[0].properties.find((p) => p.name === "tags");
  const createdProp = reqPayload.files.openapi.details.schemas[0].properties.find((p) => p.name === "createdAt");
  assert.equal(tagsProp.type, "array<string>");
  assert.equal(createdProp.type, "string (date-time)");

  // Static export: rejects dangerous paths, cleans stale files, writes .nojekyll
  assert.throws(() => exportStaticUi(ws, ".", { packageVersion: PKG_VERSION }));
  assert.throws(() => exportStaticUi(ws, "project/out", { packageVersion: PKG_VERSION }));
  const staleDir = path.join(ws, "dist-site", "data", "reqs");
  fs.mkdirSync(staleDir, { recursive: true });
  fs.writeFileSync(path.join(staleDir, "stale-old.json"), "{}", "utf8");
  exportStaticUi(ws, "dist-site", { packageVersion: PKG_VERSION });
  assert.equal(fs.existsSync(path.join(ws, "dist-site", ".nojekyll")), true);
  assert.equal(fs.existsSync(path.join(staleDir, "stale-old.json")), false);

  // 4. Unborn Git repo end-to-end: init (no manual commit) -> new --branch -> pages -> finalize auto-merge -> deprecate -> restore -> check --strict
  const freshWs = makeTempDir("sa-spec-qa-unborn-");
  t.after(() => fs.rmSync(freshWs, { recursive: true, force: true }));
  // Empty dir rejects `sa-spec pages --provider github`
  assert.notEqual(runCli(freshWs, ["pages", "--provider", "github"]).status, 0);

  assert.equal(runCli(freshWs, ["init", "--lang", "zh-TW"]).status, 0);
  execFileSync("git", ["config", "user.name", "QA Tester"], { cwd: freshWs });
  execFileSync("git", ["config", "user.email", "qa@example.com"], { cwd: freshWs });

  const newBranchRes = runCli(freshWs, ["new", "--name", "billing", "--no-ui", "--branch"]);
  assert.equal(newBranchRes.status, 0, newBranchRes.stderr);
  assert.equal(execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: freshWs, encoding: "utf8" }).trim(), "feat/billing");

  // Run `sa-spec pages --provider github` separately before finalize: workflow must be staged and not block auto-merge
  const pagesRes = runCli(freshWs, ["pages", "--provider", "github"]);
  assert.equal(pagesRes.status, 0, pagesRes.stderr);
  const ghWf = fs.readFileSync(path.join(freshWs, ".github", "workflows", "sa-spec-pages.yml"), "utf8");
  assert.match(ghWf, /plantuml/);

  const finUnborn = runCli(freshWs, ["finalize", "--name", "billing", "--skip-check"]);
  assert.equal(finUnborn.status, 0, finUnborn.stderr);
  const branchAfterFin = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: freshWs, encoding: "utf8" }).trim();
  assert.match(branchAfterFin, /^(?:main|master)$/, "Should auto-merge back to main/master even from unborn init repo");
  assert.equal(fs.existsSync(path.join(freshWs, "project", "REQ-001-billing", "srs.md")), true);

  // Deprecate then restore standard template (with `- 最新版本：v0.1`): srs.md version must stay synced with history.md!
  const depRes = runCli(freshWs, ["deprecate", "--id", "REQ-001", "--reason", "Sunset", "--no-branch"]);
  assert.equal(depRes.status, 0, depRes.stderr);
  const restRes = runCli(freshWs, ["restore", "--id", "REQ-001", "--reason", "Reopen", "--no-branch"]);
  assert.equal(restRes.status, 0, restRes.stderr);
  const restoredSrs = fs.readFileSync(path.join(freshWs, "project", "REQ-001-billing", "srs.md"), "utf8");
  assert.match(restoredSrs, /- 最新版本：v0\.3/);
  const strictAfterRestore = runCli(freshWs, ["check", "--strict", "--json"]);
  const strictJson = JSON.parse(strictAfterRestore.stdout);
  assert.equal(strictJson.warnings.filter((w) => w.rule === "SRS_HISTORY_MISMATCH").length, 0);
});
