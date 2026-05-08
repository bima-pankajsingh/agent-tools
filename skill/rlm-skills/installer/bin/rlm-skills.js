#!/usr/bin/env node
/**
 * rlm-skills installer.
 *
 * Usage:
 *   npx rlm-skills install            # interactive: which skill, where
 *   npx rlm-skills install rlm        # install rlm skill
 *   npx rlm-skills install rlmx       # install rlmx skill
 *   npx rlm-skills install all        # both
 *   npx rlm-skills package <skill>    # produce a .skill file
 *   npx rlm-skills uninstall <skill>
 *   npx rlm-skills --version
 *   npx rlm-skills --help
 *
 * No external Node deps. Stdlib only.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
const { execSync, spawnSync } = require("child_process");
const readline = require("readline");

const PKG = require("../../package.json");
const REPO_ROOT = path.resolve(__dirname, "..", "..");

const VALID_SKILLS = ["rlm", "rlmx"];

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function log(...a) { console.log(...a); }
function warn(...a) { console.error("\x1b[33mwarn:\x1b[0m", ...a); }
function err(...a) { console.error("\x1b[31merror:\x1b[0m", ...a); }
function ok(...a) { console.log("\x1b[32m✓\x1b[0m", ...a); }

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function copyDirRecursive(src, dst, opts = {}) {
  const exclude = opts.exclude || new Set();
  ensureDir(dst);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (exclude.has(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d, opts);
    } else if (entry.isFile()) {
      fs.copyFileSync(s, d);
    }
  }
}

function detectHarness() {
  // Returns { kind, skillsDir, hint }
  const home = os.homedir();
  const claudeDir = path.join(home, ".claude");
  const claudeSkillsDir = path.join(claudeDir, "skills");

  if (fs.existsSync(claudeDir)) {
    return {
      kind: "claude-code",
      skillsDir: claudeSkillsDir,
      hint: "Claude Code (~/.claude/skills/)",
    };
  }
  return {
    kind: "unknown",
    skillsDir: null,
    hint: "no ~/.claude found — will produce .skill files for upload",
  };
}

function checkPython() {
  for (const cmd of ["python3", "python"]) {
    const r = spawnSync(cmd, ["--version"], { encoding: "utf8" });
    if (r.status === 0) return cmd;
  }
  return null;
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (a) => { rl.close(); resolve(a); });
  });
}

// ---------------------------------------------------------------------------
// Build a single skill folder (assemble shared files into the skill dir)
// ---------------------------------------------------------------------------

function assembleSkillIntoTemp(skillName) {
  // Copy <repo>/<skillName>/ + <repo>/shared/rlm_core.py → temp dir layout.
  // In the assembled skill, rlm_core.py sits next to orchestrator.py so
  // `import rlm_core` works without path tricks.
  const src = path.join(REPO_ROOT, skillName);
  if (!fs.existsSync(src)) {
    throw new Error(`skill folder not found: ${src}`);
  }
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), `rlm-skills-build-${skillName}-`));
  const dst = path.join(tmpRoot, skillName);

  copyDirRecursive(src, dst, { exclude: new Set(["__pycache__", "node_modules", ".DS_Store", "evals"]) });

  // Copy shared/rlm_core.py next to scripts/orchestrator.py
  const sharedCore = path.join(REPO_ROOT, "shared", "rlm_core.py");
  const targetCore = path.join(dst, "scripts", "rlm_core.py");
  if (fs.existsSync(sharedCore)) {
    ensureDir(path.dirname(targetCore));
    fs.copyFileSync(sharedCore, targetCore);
  }

  return { tmpRoot, skillDir: dst };
}

// ---------------------------------------------------------------------------
// Install to ~/.claude/skills/
// ---------------------------------------------------------------------------

function installSkill(skillName, { force = false } = {}) {
  if (!VALID_SKILLS.includes(skillName)) {
    err(`unknown skill: ${skillName}. valid: ${VALID_SKILLS.join(", ")}`);
    return false;
  }

  const harness = detectHarness();
  log(`Harness: ${harness.hint}`);

  const py = checkPython();
  if (!py) warn("python3 not found on PATH — the skill needs Python 3.9+ to run");

  const { tmpRoot, skillDir } = assembleSkillIntoTemp(skillName);

  if (harness.kind === "claude-code") {
    ensureDir(harness.skillsDir);
    const target = path.join(harness.skillsDir, skillName);
    if (fs.existsSync(target)) {
      if (!force) {
        err(`${target} already exists. re-run with --force to overwrite.`);
        return false;
      }
      fs.rmSync(target, { recursive: true, force: true });
    }
    copyDirRecursive(skillDir, target);
    ok(`installed ${skillName} → ${target}`);
  } else {
    // Produce a .skill file in cwd
    const skillFile = packageSkillFromDir(skillDir, skillName, process.cwd());
    ok(`packaged ${skillFile} (no Claude Code install detected — upload this to claude.ai)`);
  }

  // Cleanup temp build
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch (_) {}
  return true;
}

// ---------------------------------------------------------------------------
// Package a skill folder into a .skill file (zip)
// ---------------------------------------------------------------------------

function packageSkillFromDir(skillDir, skillName, outDir) {
  ensureDir(outDir);
  const outFile = path.join(outDir, `${skillName}.skill`);
  // Use the system `zip` if available; otherwise fall back to Python's zipfile.
  const useZip = spawnSync("zip", ["--version"], { encoding: "utf8" }).status === 0;
  if (useZip) {
    const parent = path.dirname(skillDir);
    execSync(`zip -qr ${JSON.stringify(outFile)} ${JSON.stringify(skillName)}`, { cwd: parent });
  } else {
    const py = checkPython();
    if (!py) {
      throw new Error("neither `zip` nor python found — cannot create .skill file");
    }
    const script = `
import sys, os, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for root, _, files in os.walk(src):
        for f in files:
            full = os.path.join(root, f)
            arc = os.path.relpath(full, os.path.dirname(src))
            z.write(full, arc)
`;
    spawnSync(py, ["-c", script, skillDir, outFile], { stdio: "inherit" });
  }
  return outFile;
}

function packageSkill(skillName, outDir) {
  if (!VALID_SKILLS.includes(skillName)) {
    err(`unknown skill: ${skillName}. valid: ${VALID_SKILLS.join(", ")}`);
    return false;
  }
  const { tmpRoot, skillDir } = assembleSkillIntoTemp(skillName);
  try {
    const f = packageSkillFromDir(skillDir, skillName, outDir || process.cwd());
    ok(`packaged ${skillName} → ${f}`);
  } finally {
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch (_) {}
  }
  return true;
}

function uninstallSkill(skillName) {
  const harness = detectHarness();
  if (harness.kind !== "claude-code") {
    warn("no Claude Code install detected — nothing to uninstall");
    return false;
  }
  const target = path.join(harness.skillsDir, skillName);
  if (!fs.existsSync(target)) {
    warn(`${target} not found`);
    return false;
  }
  fs.rmSync(target, { recursive: true, force: true });
  ok(`removed ${target}`);
  return true;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(`rlm-skills v${PKG.version}

Recursive Language Model skills for Claude.

Commands:
  install [skill]     Install a skill (rlm | rlmx | all). Interactive if omitted.
  package <skill>     Build a .skill file in the current directory.
  uninstall <skill>   Remove an installed skill.
  --version           Print version.
  --help              Show this help.

Flags:
  --force             Overwrite existing installs.
  --out <dir>         Output dir for 'package'.

Examples:
  npx rlm-skills install rlm
  npx rlm-skills install all --force
  npx rlm-skills package rlm --out ./dist
`);
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv.includes("--help") || argv[0] === "help") {
    printHelp();
    return 0;
  }
  if (argv.includes("--version")) {
    console.log(PKG.version);
    return 0;
  }

  const cmd = argv[0];
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const positional = argv.slice(1).filter((a) => !a.startsWith("--"));
  const outIdx = argv.indexOf("--out");
  const outDir = outIdx >= 0 ? argv[outIdx + 1] : null;
  const force = flags.has("--force");

  if (cmd === "install") {
    let target = positional[0];
    if (!target) {
      const ans = (await ask("Install which skill? [rlm/rlmx/all] (default: rlm) ")).trim();
      target = ans || "rlm";
    }
    const skills = target === "all" ? VALID_SKILLS : [target];
    let allOk = true;
    for (const s of skills) {
      if (!installSkill(s, { force })) allOk = false;
    }
    return allOk ? 0 : 1;
  }

  if (cmd === "package") {
    const target = positional[0];
    if (!target) { err("usage: rlm-skills package <skill>"); return 1; }
    const skills = target === "all" ? VALID_SKILLS : [target];
    for (const s of skills) packageSkill(s, outDir);
    return 0;
  }

  if (cmd === "uninstall") {
    const target = positional[0];
    if (!target) { err("usage: rlm-skills uninstall <skill>"); return 1; }
    return uninstallSkill(target) ? 0 : 1;
  }

  err(`unknown command: ${cmd}`);
  printHelp();
  return 1;
}

main().then((code) => process.exit(code || 0)).catch((e) => {
  err(e.message);
  process.exit(1);
});
