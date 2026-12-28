import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Run via npm so the same CLI can install the candidate on Windows and POSIX.
const archive = resolve(process.argv[2]);
const npm = process.env.npm_execpath;
const work = mkdtempSync(join(tmpdir(), "draw npm "));
const home = join(work, "home");
const prefix = join(work, "prefix");
const skill = join(home, ".agents", "skills", "locus-draw");
const env = { ...process.env, HOME: home, USERPROFILE: home };
const install = (...options) => execFileSync(process.execPath, [
  npm, "install", "--no-fund", "--no-audit", ...options, archive,
], { cwd: work, env, stdio: "inherit" });

try {
  mkdirSync(home);
  install("--prefix", work);
  assert.ok(!existsSync(join(work, ".agents")), "Local install wrote project skills");
  assert.ok(!existsSync(join(home, ".agents")), "Local install wrote user skills");

  const major = Number.parseInt(execFileSync(process.execPath, [npm, "--version"], { encoding: "utf8" }), 10);
  const allow = major >= 12 ? [`--allow-scripts=file:${archive}`] : [];
  install("--global", "--prefix", prefix, ...allow);

  const pkg = join(work, "node_modules", "@locus-forge", "locus-draw");
  const manifest = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8"));
  assert.deepEqual(Object.keys(manifest.scripts), ["postinstall"]);
  assert.equal(JSON.parse(readFileSync(join(skill, ".locus-draw-managed.json"), "utf8")).packageVersion, manifest.version);
  const bundled = join(pkg, "skills", "locus-draw");
  const installed = readdirSync(skill, { recursive: true }).filter(name => name !== ".locus-draw-managed.json");
  assert.deepEqual(installed.sort(), readdirSync(bundled, { recursive: true }).sort());
  for (const file of ["SKILL.md", "references/index.md", "references/setup/installation.md",
    "assets/examples/minimal.mjs", "assets/types/uml-class/draw-code.mjs"]) {
    assert.deepEqual(readFileSync(join(skill, file)), readFileSync(join(bundled, file)), file);
  }
  console.log("Global npm installed the Draw skill and its resources. Local npm left both skill directories untouched.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
