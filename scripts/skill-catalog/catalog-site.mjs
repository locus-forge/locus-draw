import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { catalogResources, collectCatalogFiles, embedFiles } from "./catalog-files.mjs";
import { REPO_ROOT, collectCatalogData, renderDocsCatalog } from "./catalog-lib.mjs";

const DOWNLOAD = "downloads/catalog-offline.html";

// The v1 index keeps repository identities. Only the viewer knows how files are published.
function sitePath(path) {
  if (!/^[\w./-]+$/.test(path) || path.split("/").some((s) => !s || s === "." || s === "..")) {
    throw new Error(`Invalid catalog site path: ${path}`);
  }
  if (path.startsWith("interactive/")) return path;
  if (path.startsWith("examples/custom-libraries/")) {
    // Preserve relative imports and filenames inside each pack and library.
    const folder = /^examples\/custom-libraries\/[^/]+-pack\//.test(path) ? "assets/icons/" : "libraries/";
    return path.replace("examples/custom-libraries/", folder);
  }
  if (path.endsWith(".md")) return "guides/" + path;
  // Validate previous site manifests before replacing their generated image folders.
  if (path.endsWith(".png") && !path.startsWith("skills/")) return "assets/" + path;
  // Serve exported drawings as downloads, never as active SVG documents in the site origin.
  if (path.endsWith(".svg")) return "downloads/" + basename(path) + ".txt";
  const folder = path.endsWith(".png") ? "assets/previews" : path.endsWith(".excalidraw") ? "scenes" : "sources";
  return `${folder}/${path.replace(/^skills\/locus-draw\/assets\//, "")}`;
}

function jsonBlock(html, id) {
  const marker = `<script type="application/json" id="${id}">`;
  const offset = html.indexOf(marker);
  if (offset < 0) throw new Error(`Missing ${id} in catalog`);
  const start = offset + marker.length;
  return JSON.parse(html.slice(start, html.indexOf("</script>", start)));
}

async function checkTree(root, expected, prefix = "") {
  if (!prefix && !(await lstat(root)).isDirectory()) throw new Error(`Expected a catalog directory: ${root}`);
  const entries = await readdir(join(root, prefix), { withFileTypes: true });
  if (prefix && !entries.length) throw new Error(`Unexpected empty directory in catalog site: ${prefix}`);
  for (const entry of entries) {
    const path = prefix + entry.name;
    if (entry.isDirectory()) await checkTree(root, expected, path + "/");
    else if (!entry.isFile() || !expected.delete(path) || (await lstat(join(root, path))).nlink !== 1) {
      throw new Error(`Unexpected file or link in catalog site: ${path}`);
    }
  }
  if (!prefix && expected.size) throw new Error(`Missing catalog site file: ${expected.values().next().value}`);
}

function publishedPaths(resources) {
  const paths = new Set(["index.html", "catalog.json", DOWNLOAD]);
  for (const [path, url] of Object.entries(resources.urls)) {
    const target = sitePath(path);
    if (url !== "./" + target || paths.has(target)) throw new Error(`Unexpected or duplicate catalog URL: ${url}`);
    paths.add(target);
  }
  return paths;
}

// Refuse to erase a directory of unrelated files, including when --out-dir was mistyped.
async function replaceSite(staged, outDir) {
  if (!existsSync(outDir)) return rename(staged, outDir);
  if (!(await lstat(outDir)).isDirectory()) throw new Error(`Expected a catalog site directory: ${outDir}`);
  if ((await readdir(outDir)).length) {
    const index = join(outDir, "index.html");
    if (!existsSync(index)) throw new Error(`Not a generated catalog site: ${outDir}`);
    const previous = jsonBlock(await readFile(index, "utf8"), "catalog-resources");
    if (previous.mode !== "site") throw new Error(`Not a generated catalog site: ${outDir}`);
    await checkTree(outDir, publishedPaths(previous));
  }
  const backup = join(dirname(staged), "previous");
  await rename(outDir, backup);
  try {
    await rename(staged, outDir);
  } catch (error) {
    await rename(backup, outDir);
    throw error;
  }
}

async function siteFiles(data, bundle) {
  const resources = catalogResources(data, "site");
  resources.guides = bundle.guides;
  resources.demos = bundle.demos;
  resources.interactiveScenes = bundle.interactiveScenes ?? {};
  resources.offline = "./" + DOWNLOAD;
  const revision = execFileSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: data.root, encoding: "utf8" }).trim();
  resources.github = `https://github.com/locus-forge/locus-draw/blob/${revision}/`;
  const files = new Map();
  for (const [path, content] of bundle.files) {
    const target = sitePath(path);
    if (files.has(target)) throw new Error(`Duplicate catalog site path: ${target}`);
    files.set(target, content);
    resources.urls[path] = "./" + target;
  }
  const site = await renderDocsCatalog(data, { resources });
  // Keep the offline download lean (interactive demos stay embedded; per-scene HTML stays in site mode).
  const offlineBundle = {
    ...bundle,
    files: new Map([...bundle.files].filter(([path]) => !path.startsWith("interactive/scenes/"))),
    interactiveScenes: {},
  };
  const offline = await renderDocsCatalog(data, { resources: embedFiles(data, offlineBundle) });
  files.set("catalog.json", site.catalogJson);
  files.set("index.html", site.indexHtml);
  files.set(DOWNLOAD, offline.indexHtml);
  return files;
}

export async function generateCatalogSite({
  root = REPO_ROOT,
  outDir = join(root, "build/catalog-site"),
} = {}) {
  const target = resolve(outDir);
  const data = await collectCatalogData({ root });
  const bundle = await collectCatalogFiles(data, { withDemos: true, withInteractiveScenes: true });
  const files = await siteFiles(data, bundle);
  await mkdir(dirname(target), { recursive: true });
  const temp = await mkdtemp(join(dirname(target), ".draw-site-"));
  const staged = join(temp, "next");
  try {
    for (const [path, content] of files) {
      const destination = join(staged, path);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, content, { flag: "wx" });
    }
    await replaceSite(staged, target);
  } catch (error) {
    const backup = join(temp, "previous");
    if (existsSync(backup)) throw new Error(`Could not restore the previous site. Retained it at ${backup}`, { cause: error });
    await rm(temp, { recursive: true, force: true });
    throw error;
  }
  await rm(temp, { recursive: true, force: true });
  return { outDir: target, counts: data.counts };
}

export async function checkCatalogSite({
  root = REPO_ROOT,
  outDir = join(root, "build/catalog-site"),
} = {}) {
  const target = resolve(outDir);
  const data = await collectCatalogData({ root });
  const bundle = await collectCatalogFiles(data, { withDemos: true, withInteractiveScenes: true });
  const expected = await siteFiles(data, bundle);
  await checkTree(target, new Set(expected.keys()));
  for (const [path, content] of expected) {
    const actual = await readFile(join(target, path));
    if (!actual.equals(Buffer.from(content))) throw new Error(`Stale catalog site file: ${path}`);
  }
  return { outDir: target, counts: data.counts };
}
