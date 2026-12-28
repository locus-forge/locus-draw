#!/usr/bin/env node
import { execFile } from "node:child_process";
import { copyFile, lstat, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const exec = promisify(execFile);
const root = await realpath(fileURLToPath(new URL("../", import.meta.url)));
const usage = "Usage: node scripts/pack-npm.mjs --version EXACT_VERSION --out-dir NEW_DIRECTORY";

async function main() {
  const { values } = parseArgs({ options: {
    version: { type: "string" }, "out-dir": { type: "string" }, help: { type: "boolean" },
  } });
  if (values.help) { console.log(usage); return; }
  const metadata = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  if (values.version !== metadata.version || !values["out-dir"]) throw new Error(usage);
  const out = resolve(values["out-dir"]);
  try { await lstat(out); throw new Error("The output directory must be new."); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const inputs = [...metadata.files.filter(name => name !== "dist"), "src/", "tsconfig.json", "package.json", "LICENSE",
    "catalog-review/assets/v1/baseline/",
    "scripts/build-browser-icons.mjs", "scripts/build-standalone-client.mjs", "scripts/renderer-font-notices.txt", "scripts/renderer-upstream-licenses.txt"];
  const options = { cwd: root, maxBuffer: 4 * 1024 * 1024 };
  if ((await exec("git", ["ls-files", "--others", "--exclude-standard", "-z", "--", ...inputs], options)).stdout)
    throw new Error("Stage the intended new package inputs before packing. Untracked product files are refused.");
  await exec("git", ["diff", "--exit-code", "--", ...inputs], options).catch(() => { throw new Error("Stage the intended package changes before packing."); });
  const files = (await exec("git", ["ls-files", "--cached", "-z", "--", ...inputs], options)).stdout.split("\0").filter(Boolean);
  const stage = await realpath(await mkdtemp(join(tmpdir(), "locus-draw-npm-")));
  try {
    for (const name of new Set(files)) {
      const from = join(root, name);
      if (!(await lstat(from)).isFile() || await realpath(from) !== from) throw new Error(`Package input must be an ordinary source file: ${name}`);
      await mkdir(dirname(join(stage, name)), { recursive: true });
      await copyFile(from, join(stage, name));
    }
    // Build the staged source into an empty dist, as `npm run build` does: compile, then the
    // prebuilt export page used by the Chromium renderer. The build dependency link is never packaged.
    await symlink(join(root, "node_modules"), join(stage, "node_modules"), "dir");
    await exec(process.execPath, [join(stage, "scripts/build-browser-icons.mjs")], { ...options, cwd: stage });
    await exec(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "--project", join(stage, "tsconfig.json")], options);
    await exec(process.execPath, [join(stage, "scripts/build-standalone-client.mjs")], { ...options, cwd: stage });
    // npm's README viewer resolves relative links against GitHub. Use the
    // published package for its marked references, including the preview image.
    const readmePath = join(stage, "README.md");
    const readme = await readFile(readmePath, "utf8");
    const packageUrl = `https://unpkg.com/${metadata.name}@${metadata.version}/`;
    await writeFile(readmePath, readme.replace(/^(\[package-[\w-]+\]: )([^\s]+)$/gm,
      (_, label, path) => label + new URL(path, packageUrl).href));
    // The catalog and optional art stay in the matching release checkout.
    for (const name of files.filter(file => file.endsWith(".md") && (file === "README.md" || file.startsWith("docs/") || file.startsWith("assets/")))) {
      const path = join(stage, name);
      const content = await readFile(path, "utf8");
      const linked = content.replace(/(\]\(|(?:src|href)="|^\[[^\]]+\]: )([^\s)"]+)/gm, (all, prefix, target) => {
        const repoPath = posix.normalize(posix.join(posix.dirname(name), target));
        if (!/^(?:docs\/catalog|examples\/custom-libraries)\//.test(repoPath)) return all;
        const raw = /\.(png|svg)(?:#|$)/i.test(repoPath);
        const base = raw ? "https://raw.githubusercontent.com/locus-forge/locus-draw"
          : "https://github.com/locus-forge/locus-draw/blob";
        return prefix + base + "/v" + metadata.version + "/" + repoPath;
      });
      await writeFile(path, linked);
    }
    metadata.private = false;
    // Only the distributed package should install the agent skill.
    const postinstall = "dist/package/postinstall.js";
    metadata.scripts = { postinstall: `node ${postinstall}` };
    delete metadata.devDependencies;
    await writeFile(join(stage, "package.json"), JSON.stringify(metadata, null, 2) + "\n");
    await mkdir(dirname(out), { recursive: true });
    await mkdir(out);
    const packed = JSON.parse((await exec("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", out], { cwd: stage, maxBuffer: 8 * 1024 * 1024 })).stdout)[0];
    const packedPaths = new Set(packed.files.map(file => file.path));
    for (const required of [
      "dist/standalone-client/draw-client.json", "dist/standalone-client/client.html", "dist/standalone-client/THIRD_PARTY_NOTICES.md",
      postinstall, "dist/package/install-agent-skill.js", "dist/package/paths.js", "skills/locus-draw/SKILL.md",
    ])
      if (!packedPaths.has(required)) throw new Error(`The archive lacks the required file ${required}.`);
    const report = { name: packed.name, version: packed.version, archive: join(out, packed.filename),
      files: packed.files, unpackedSize: packed.unpackedSize };
    await writeFile(join(out, "pack-report.json"), JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify({ ...report, files: report.files.length }, null, 2));
  } finally { await rm(stage, { recursive: true, force: true }); }
}

try { await main(); }
catch (error) { console.error(`pack-npm: ${error.message}`); process.exitCode = 1; }
