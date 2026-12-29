import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assertPng, catalogResources, collectCatalogFiles, embedFiles, slugifyHeading } from "./catalog-files.mjs";

export const REPO_ROOT = resolve(fileURLToPath(new URL("../../", import.meta.url)));
export const GENERATED_DOCS_CATALOG_PATHS = Object.freeze([
  "docs/catalog/README.md",
  "docs/catalog/catalog.json",
  "docs/catalog/index.html",
]);

function toPosix(filePath) {
  return filePath.replaceAll("\\", "/");
}

function normalizeLf(value) {
  return value.replace(/\r\n?/g, "\n");
}

async function readUtf8Lf(filePath) {
  return normalizeLf(await readFile(filePath, "utf8"));
}

function cleanTrailingColon(text) {
  return text.endsWith(":") ? `${text.slice(0, -1)}.` : text;
}

function resolveContainedPath(baseDir, relPath, context, { mustExist = true } = {}) {
  if (typeof relPath !== "string" || !relPath.trim()) {
    throw new Error(`Invalid empty path in ${context}`);
  }
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(resolvedBase, relPath);
  const rel = relative(resolvedBase, resolvedTarget);
  if (rel === ".." || rel.startsWith("../") || rel.startsWith("..\\") || isAbsolute(rel)) {
    throw new Error(`Path escapes directory boundary in ${context}: ${relPath}`);
  }
  if (mustExist && !existsSync(resolvedTarget)) {
    throw new Error(`Referenced file does not exist in ${context}: ${relPath}`);
  }
  return resolvedTarget;
}

function titleFromStem(stem) {
  return stem
    .split("-")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

function normalizeInlineMarkdown(markdown) {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function uniqueSorted(values) {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
}

function parseExcalidrawScene(sceneText, label) {
  let parsed;
  try {
    parsed = JSON.parse(sceneText);
  } catch (error) {
    throw new Error(`Invalid Excalidraw JSON for ${label}: ${error.message}`);
  }
  if (parsed?.type !== "excalidraw" || !Array.isArray(parsed.elements) || !parsed.elements.length) {
    throw new Error(`Empty or invalid Excalidraw scene for ${label}`);
  }
  return parsed;
}

function readSection(page, title) {
  const heading = `\n## ${title}\n`;
  const start = page.indexOf(heading);
  if (start < 0) throw new Error(`Missing guide section: ${title}`);
  return page.slice(start + heading.length).split(/\n#{1,2} /, 1)[0].trim();
}

const FILE_EXTENSION_SUFFIX = /\.(?:ts|tsx|js|mjs|cjs|json|md|png|svg|excalidraw|html|css)$/i;

function extractJsApiHints(sourceText, proseText = "") {
  const hints = new Set();
  for (const match of sourceText.matchAll(/\b(layout\.[a-z][A-Za-z0-9_]*)\s*\(/g)) {
    if (!FILE_EXTENSION_SUFFIX.test(match[1])) hints.add(match[1]);
  }
  for (const match of sourceText.matchAll(/\b(diagram\.flow)\s*\(/g)) hints.add(match[1]);
  for (const match of sourceText.matchAll(/\b(AssetRegistry\.[a-z][A-Za-z0-9_]*)\s*\(/g)) {
    hints.add(match[1]);
  }
  for (const match of sourceText.matchAll(/\b(scene\.(?:write|export|writeHtml|toHtml|renderHtml|embedSvg|embedSvgData))\s*\(/g)) {
    hints.add(match[1]);
  }
  for (const match of sourceText.matchAll(/\b(buildDiagramSpec|nodeCard|fitCard|textBox|fitText|measureText|connectRouted|inspectSceneQuality|bindingsFromFlow|bindingsFromC4|bindingsFromTree|renderSceneHtml|toHtmlFragment|toHtmlDocument)\b/g)) {
    hints.add(match[1]);
  }
  for (const match of sourceText.matchAll(/\btemplate\s*:\s*["']([^"']+)["']/g)) {
    hints.add(`template: "${match[1]}"`);
  }
  for (const match of sourceText.matchAll(/\bnodeStyle\s*:\s*["']([^"']+)["']/g)) {
    hints.add(`nodeStyle: "${match[1]}"`);
  }
  for (const match of sourceText.matchAll(/\bhighlightStyle\s*:\s*["']([^"']+)["']/g)) {
    hints.add(`highlightStyle: "${match[1]}"`);
  }
  for (const match of sourceText.matchAll(/\bpath\s*:\s*["'](straight|orthogonal|outer)["']/g)) {
    hints.add(`path: "${match[1]}"`);
  }
  if (/\bnew\s+Scene\b/.test(sourceText)) hints.add("Scene");
  for (const match of proseText.matchAll(/`((?:layout|AssetRegistry)\.[a-z][A-Za-z0-9_]*|diagram\.flow|scene\.(?:write|export|writeHtml|toHtml|renderHtml|embedSvg|embedSvgData)|buildDiagramSpec|nodeCard|fitCard|connectRouted|inspectSceneQuality|renderSceneHtml|toHtmlFragment|toHtmlDocument|bindingsFrom[A-Za-z0-9_]+)(?:\([^`]*\))?`/g)) {
    if (!FILE_EXTENSION_SUFFIX.test(match[1])) hints.add(match[1]);
  }
  return uniqueSorted([...hints]);
}

function requireOne(text, token, path) {
  if (text.split(token).length !== 2) throw new Error(`Expected exactly one ${token} in ${path}`);
}

function walkSource(section, source, path) {
  const lines = source.trimEnd().split("\n");
  let last = 0;
  for (const row of section.matchAll(/^\| (\d+)(?:[–-](\d+))? \| (.+) \|$/gm)) {
    const start = Number(row[1]);
    const end = Number(row[2] ?? row[1]);
    if (last >= start || start > end || end > lines.length || !row[3].trim() ||
        lines.slice(last, start - 1).some(line => line.trim())) {
      throw new Error(`Invalid or incomplete walkthrough in ${path}: ${row[0]}`);
    }
    last = end;
  }
  if (last !== lines.length) throw new Error(`Unexplained source lines in ${path} after ${last}`);
}

function commandFor(section, source, path) {
  const commands = [...section.matchAll(/^```sh\n([\s\S]*?)\n```/gm)];
  const invocations = commands[0]?.[1].split("\n").filter(line => line.startsWith("node ")) ?? [];
  if (commands.length !== 1 || invocations.length !== 1 || !invocations[0].startsWith(`node "$skill_dir/${source}" `)) {
    throw new Error(`Missing or ambiguous build command for ${source} in ${path}`);
  }
  return commands[0][1];
}

async function readReaderPage(root, path) {
  const page = await readUtf8Lf(join(root, path));
  for (const [, href] of page.matchAll(/\]\(([^)\n]+)\)/g)) {
    if (/^https?:\/\//.test(href) || href.startsWith("#")) continue;
    const target = join(dirname(path), href.split("#")[0]);
    if (target === join("docs", "catalog", "README.md")) continue;
    resolveContainedPath(root, target, path);
  }
  if (/data:image\//.test(page)) throw new Error(`Embedded image in ${path}`);
  return page;
}

function checkLinks(page, path, asset, source, { reference, hasScene = true } = {}) {
  const link = value => toPosix(relative(dirname(path), `skills/locus-draw/${value}`));
  const previews = page.match(/^!\[[^\]]+\]\([^)]+\)$/gm) ?? [];
  const downloads = page.match(/^\[Source\]\(.+$/gm) ?? [];
  if (previews.length !== 1 || downloads.length !== 1) {
    throw new Error(`Missing or duplicate preview or download row in ${path}`);
  }
  requireOne(previews[0], `](${link(asset)}.png)`, path);
  const required = [`[Source](${link(source)})`, `[PNG](${link(asset)}.png)`];
  if (hasScene) required.push(`[Scene](${link(asset)}.excalidraw)`);
  if (reference) required.push(`[Reference](../../../${reference})`);
  else requireOne(downloads[0], "[Reference](", path);
  if (asset.startsWith("assets/examples/svg-reuse/")) required.push(`[SVG](${link(asset)}.svg)`);
  for (const token of required) {
    requireOne(downloads[0], token, path);
    requireOne(page, token, path);
  }
}

async function readType(root, slug, source, sourceText, reference) {
  const pagePath = `docs/catalog/types/${slug}.md`;
  const page = await readReaderPage(root, pagePath);
  requireOne(page, "\n## Walk through the source\n", pagePath);
  walkSource(readSection(page, "Walk through the source"), sourceText, pagePath);
  const stems = slug === "pyramid" ? ["draw-code", "funnel"] : ["draw-code"];
  const builds = [...page.matchAll(/^## (.+) build$/gm)];
  if (builds.length !== stems.length) throw new Error(`Wrong variant count in ${pagePath}`);
  return stems.map((stem, i) => {
    const label = builds[i][1];
    const section = readSection(page, label + " build");
    const command = commandFor(section, source, pagePath);
    if (command.includes("--funnel") !== (stem === "funnel")) throw new Error(`Wrong command in ${pagePath}`);
    checkLinks(stems.length > 1 ? section : page, pagePath, `assets/types/${slug}/${stem}`, source, { reference });
    return { stem, label, pagePath, command };
  });
}

async function readPatterns(root, skillRoot, skillFiles) {
  const patterns = [];
  const topics = [
    ["common-cases", null, "Common cases"],
    ["examples/composition", null, "Common cases", ["folders.mjs", "settings.mjs", "seat.mjs"]],
    ["examples", "starters", "Starter"],
    ["examples/svg-reuse", "svg-reuse", "SVG reuse"],
  ];
  for (const [folder, topic, group, modules = []] of topics) {
    const dir = `assets/${folder}`;
    const files = await readdir(join(skillRoot, dir));
    for (const file of files.filter(f => f.endsWith(".png")).sort()) {
      const key = basename(file, ".png");
      const guidePath = `docs/catalog/${topic ?? `common-cases/${key}`}.md`;
      const page = await readReaderPage(root, guidePath);
      const parts = topic ? page.split(/^## /m).slice(1) : [page.slice(page.indexOf("\n# ") + 3)];
      const asset = `${dir}/${key}`;
      const linked = parts.filter(section => section.includes(`/${asset}.png)`));
      if (linked.length !== 1) throw new Error(`Missing or duplicate preview for ${asset}`);
      const section = linked[0];
      const name = section.split("\n")[0].trim();
      const description = section.split("\n\n")[topic ? 1 : 2]?.trim();
      const filename = key === "minimal-js" ? "minimal.mjs" : `${key}.mjs`;
      const sourceSkillPath = `${dir}/${filename}`;
      const pngSkillPath = `${asset}.png`;
      const sceneSkillPath = topic === "starters" ? undefined : `${asset}.excalidraw`;
      const svgSkillPath = topic === "svg-reuse" ? `${asset}.svg` : undefined;
      checkLinks(section, guidePath, asset, sourceSkillPath, { hasScene: Boolean(sceneSkillPath) });
      const command = commandFor(section, sourceSkillPath, guidePath);
      const source = await readUtf8Lf(join(skillRoot, sourceSkillPath));
      skillFiles.set(sourceSkillPath, source);
      // A multi-file download must preserve the entry point's relative imports.
      const modulePaths = [];
      for (const name of modules) {
        const path = `${dir}/${name}`;
        const repoPath = `skills/locus-draw/${path}`;
        requireOne(section, `](${toPosix(relative(dirname(guidePath), repoPath))})`, guidePath);
        skillFiles.set(path, await readUtf8Lf(join(skillRoot, path)));
        modulePaths.push(repoPath);
      }
      skillFiles.set(pngSkillPath, assertPng(await readFile(join(skillRoot, pngSkillPath)), pngSkillPath));
      if (sceneSkillPath) {
        const scene = await readUtf8Lf(join(skillRoot, sceneSkillPath));
        parseExcalidrawScene(scene, sceneSkillPath);
        skillFiles.set(sceneSkillPath, scene);
      }
      if (svgSkillPath) {
        const svg = await readUtf8Lf(join(skillRoot, svgSkillPath));
        if (!svg.trimStart().startsWith("<svg")) throw new Error(`Expected an exported SVG at ${svgSkillPath}`);
        skillFiles.set(svgSkillPath, svg);
      }
      const apiHints = extractJsApiHints(source);
      const tags = [slugifyHeading(group), "js", "javascript", key];
      if (patterns.some(item => item.key === key)) throw new Error(`Duplicate pattern ${key}`);
      patterns.push({
        ...(modulePaths.length ? { modulePaths } : {}),
        key, name, group, description, guidePath, guideAnchor: topic ? slugifyHeading(name) : "",
        sourcePath: `skills/locus-draw/${sourceSkillPath}`, pngPath: `skills/locus-draw/${pngSkillPath}`,
        scenePath: sceneSkillPath && `skills/locus-draw/${sceneSkillPath}`,
        svgPath: svgSkillPath && `skills/locus-draw/${svgSkillPath}`,
        command,
        writesPng: /await scene\.export\(/.test(source),
        supportsHtmlExport: true,
        apiHints, tags,
      });
    }
  }
  return patterns;
}

async function checkInventory(root, directory, expected, label) {
  for (const entry of await readdir(join(root, directory), { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory() || entry.name.startsWith(".")) continue;
    const path = toPosix(relative(root, join(entry.parentPath, entry.name)));
    if (!expected.has(path)) throw new Error(`Unassociated ${label} ${path}`);
  }
}

function renderIndex(data) {
  const lines = [
    "---",
    "title: Diagram examples",
    "type: index",
    "status: active",
    "updated: \"2026-12-27T21:54:12Z\"",
    "source_commit: \"ce678ceb80b7\"",
    "update_event: \"user_request\"",
    "context: \"changes=XL files=629\"",
    "description: \"Find JavaScript sources, editable scenes, previews and commands by reader question.\"",
    "---",
    "",
    "# Diagram examples", "",
    "Choose the question your diagram should answer. Each page links to its source, preview, technical guidance and rebuild commands.", "",
    "[JavaScript starter](starters.md) · [Common cases](#common-cases) · [SVG reuse](svg-reuse.md) · [Documentation](../index.md)", "",
  ];
  for (const family of data.families) {
    lines.push(`## ${family}`, "", "| Diagram | What to look for |", "| --- | --- |");
    for (const cat of data.categories.filter(c => c.family === family)) {
      const names = new Map();
      for (const ex of cat.examples) {
        const label = ex.slug.startsWith("c4-") ? `C4 ${ex.label}` : ex.label;
        names.set(ex.slug, `[${names.has(ex.slug) ? cat.name : label}](types/${ex.slug}.md)`);
      }
      lines.push(`| ${[...names.values()].join(" · ")} | ${cat.readerQuestion} |`);
    }
    lines.push("");
  }
  lines.push("## Common cases", "");
  for (const item of data.commonCases.filter(item => item.group === "Common cases")) {
    lines.push(`- [${item.name}](common-cases/${item.key}.md) — ${item.description}`);
  }
  lines.push("", "For offline filtering, download the checkout and open [the HTML catalog](index.html). The [JSON index](catalog.json) lists the same outputs.", "");
  return lines.join("\n");
}

function buildRenderers({ javascriptAuthoring, packageContract }) {
  const htmlSection = readSection(javascriptAuthoring, "Export self-contained HTML");
  const htmlBullets = htmlSection
    .split("\n")
    .reduce((acc, line) => {
      if (line.startsWith("- ")) acc.push(line.slice(2).trim());
      else if (acc.length && line.startsWith("  ")) acc[acc.length - 1] += " " + line.trim();
      return acc;
    }, [])
    .map(normalizeInlineMarkdown);

  const htmlIntro = cleanTrailingColon(normalizeInlineMarkdown(htmlSection.split("\n- ", 1)[0]));
  const htmlApiHints = uniqueSorted([
    'new Scene({ target: "t3-html" })',
    "scene.renderHtml",
    "scene.toHtml",
    "scene.writeHtml",
    "renderSceneHtml",
    "toHtmlFragment",
    "toHtmlDocument",
    "block.withSemanticId",
    "bindingsFromFlow",
    "bindingsFromC4",
    "bindingsFromTree",
    "@locus-forge/locus-draw/html",
  ]);
  const htmlThemes = ["t3-adaptive", "editorial", "sketch"];

  const exportSection = readSection(javascriptAuthoring, "Export a scene and PNG");
  const exportIntro = normalizeInlineMarkdown(exportSection.split(/\n\n+/)[0] ?? "");

  return [
    {
      key: "html-svg",
      name: "Self-contained HTML/SVG renderer",
      kind: "Pure Node · no Chromium",
      summary: htmlIntro,
      guidePath: "skills/locus-draw/references/diagrams-js/authoring.md",
      guideAnchor: "export-self-contained-html",
      contractPath: packageContract ? "docs/contracts/package.md" : undefined,
      themes: htmlThemes,
      bullets: htmlBullets,
      apiHints: htmlApiHints,
      tags: ["renderer", "html", "svg", "html-svg", "t3-html", "pure-node", "no-chromium", ...htmlThemes],
    },
    {
      key: "excalidraw-export",
      name: "Editable Excalidraw & PNG/SVG export",
      kind: "Chromium or resvg",
      summary: exportIntro,
      guidePath: "skills/locus-draw/references/diagrams-js/authoring.md",
      guideAnchor: "export-a-scene-and-png",
      contractPath: packageContract ? "docs/contracts/package.md" : undefined,
      themes: ["handwritten", "default"],
      bullets: [
        "Writes editable .excalidraw JSON scenes with scene.write(path).",
        "Exports scene.png, optional scene.svg ({ svg: true }), and diagnostics.json via scene.export(outDir).",
        "Use Chromium for official Excalidraw restore and binding checks.",
      ],
      apiHints: uniqueSorted(["scene.write", "scene.export", "scene.embedSvg", "scene.embedSvgData", "inspectSceneQuality"]),
      tags: ["renderer", "excalidraw", "png", "svg", "diagnostics"],
    },
  ];
}

async function discoverLibrariesAndPacks(root) {
  const customRoot = join(root, "examples/custom-libraries");
  const libraries = [];
  const customPacks = [];
  const icons = {};
  if (!existsSync(customRoot)) return { libraries, customPacks, icons };

  // The public v1 index keeps its small sample. The viewer can browse the full pack.
  function indexPack(dir, assets) {
    const manifestPath = toPosix(relative(root, join(dir, "manifest.json")));
    icons[manifestPath] = assets.map((asset) => {
      const path = resolveContainedPath(dir, asset.filename, `${manifestPath} asset "${asset.id}"`);
      if (!/\.(svg|png)$/i.test(path)) throw new Error(`Unsupported icon in ${manifestPath}: ${asset.filename}`);
      return {
        id: asset.id,
        label: asset.label ?? asset.name ?? asset.id,
        path: toPosix(relative(root, path)),
        group: asset.group ?? "",
        keywords: asset.keywords ?? [],
      };
    });
    return icons[manifestPath].slice(0, 8).map(({ id, label, path }) => ({ id, label, path }));
  }

  const entries = (await readdir(customRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

  for (const entry of entries) {
    const dir = join(customRoot, entry.name);
    const relDir = toPosix(relative(root, dir));
    const libraryJsonPath = join(dir, "library.json");
    const manifestJsonPath = join(dir, "manifest.json");
    const readmePath = existsSync(join(dir, "README.md")) ? `${relDir}/README.md` : undefined;

    if (existsSync(libraryJsonPath)) {
      const manifest = JSON.parse(await readUtf8Lf(libraryJsonPath));
      if (manifest.schemaVersion !== 1 || typeof manifest.name !== "string") {
        throw new Error(`Unsupported library manifest at ${relDir}/library.json`);
      }
      const libContext = `${relDir}/library.json`;

      const packs = [];
      for (const packDef of manifest.packs ?? []) {
        const packDir = resolveContainedPath(dir, packDef.path, `${libContext} pack "${packDef.name}"`);
        const packRelDir = toPosix(relative(root, packDir));
        const packManifestFile = join(packDir, "manifest.json");
        let description = "";
        let assetCount = 0;
        let groups = [];
        let sampleAssets = [];
        if (existsSync(packManifestFile)) {
          const packManifest = JSON.parse(await readUtf8Lf(packManifestFile));
          const assets = Array.isArray(packManifest.assets) ? packManifest.assets : [];
          description = packManifest.description ?? "";
          assetCount = assets.length;
          groups = uniqueSorted(assets.map((asset) => asset.group ?? "").filter(Boolean));
          sampleAssets = indexPack(packDir, assets);
        }
        packs.push({
          name: packDef.name,
          path: packRelDir,
          manifestPath: existsSync(packManifestFile) ? `${packRelDir}/manifest.json` : undefined,
          description,
          assetCount,
          groups,
          sampleAssets,
        });
      }

      const themes = (manifest.themes ?? []).map((theme) => ({
        name: theme.name,
        module: toPosix(
          relative(root, resolveContainedPath(dir, theme.module, `${libContext} theme "${theme.name}"`)),
        ),
        export: theme.export,
        summary: theme.summary ?? "",
      }));

      const components = (manifest.components ?? []).map((component) => ({
        name: component.name,
        kind: component.kind,
        module: toPosix(
          relative(
            root,
            resolveContainedPath(dir, component.module, `${libContext} component "${component.name}"`),
          ),
        ),
        export: component.export,
        summary: component.summary ?? "",
        returns: component.returns ?? "",
        props: (component.props ?? []).map((prop) => ({
          name: prop.name,
          type: prop.type,
          required: Boolean(prop.required),
          description: prop.description ?? "",
        })),
      }));

      const examples = (manifest.examples ?? []).map((example) => ({
        name: example.name,
        path: toPosix(
          relative(root, resolveContainedPath(dir, example.path, `${libContext} example "${example.name}"`)),
        ),
        summary: example.summary ?? "",
      }));

      const guidancePath = manifest.guidance
        ? toPosix(
            relative(root, resolveContainedPath(dir, manifest.guidance, `${libContext} guidance`)),
          )
        : undefined;

      const apiHints = uniqueSorted([
        ...components.map((c) => c.name),
        ...themes.map((t) => t.name),
        ...packs.map((p) => `pack: ${p.name}`),
        "AssetRegistry.fromConfig",
        "locus-draw library list",
        "locus-draw library show",
      ]);

      const tags = uniqueSorted([
        "library",
        "library-v1",
        "custom-library",
        manifest.name,
        ...packs.map((p) => p.name),
        ...components.map((c) => c.kind),
      ]);

      const record = {
        key: manifest.name,
        name: manifest.name,
        version: manifest.version ?? "1.0.0",
        schemaVersion: manifest.schemaVersion,
        description: manifest.description ?? "",
        manifestPath: `${relDir}/library.json`,
        readmePath,
        guidancePath,
        packs,
        themes,
        components,
        examples,
        apiHints,
        tags,
      };
      libraries.push(record);
    } else if (existsSync(manifestJsonPath)) {
      const packManifest = JSON.parse(await readUtf8Lf(manifestJsonPath));
      const assets = Array.isArray(packManifest.assets) ? packManifest.assets : [];
      const packName = packManifest.pack ?? entry.name;
      const groups = uniqueSorted(assets.map((asset) => asset.group ?? "").filter(Boolean));
      const sampleAssets = indexPack(dir, assets);
      const apiHints = uniqueSorted([
        `AssetRegistry.loadPack("${packName}")`,
        `locus-draw assets --pack ${packName} list`,
        "AssetRegistry.fromConfig",
      ]);
      const tags = uniqueSorted(["custom-pack", "asset-pack", "svg-icons", packName, ...groups]);
      const record = {
        key: entry.name,
        pack: packName,
        name: `${titleFromStem(packName)} pack`,
        description: packManifest.description ?? "",
        manifestPath: `${relDir}/manifest.json`,
        readmePath,
        assetCount: assets.length,
        groups,
        sampleAssets,
        apiHints,
        tags,
        keywords: uniqueSorted(assets.flatMap((a) => [a.id, ...(a.keywords ?? [])])),
      };
      customPacks.push(record);
    }
  }

  return { libraries, customPacks, icons };
}

export async function collectCatalogData({ root = REPO_ROOT } = {}) {
  const resolvedRoot = resolve(root);
  const skillRoot = join(resolvedRoot, "skills/locus-draw");
  const refsRoot = join(skillRoot, "references");

  const diagramTypesMarkdown = await readUtf8Lf(join(refsRoot, "composition-types/index.md"));
  const javascriptAuthoring = await readUtf8Lf(join(refsRoot, "diagrams-js/authoring.md"));
  const packageContract = existsSync(join(resolvedRoot, "docs/contracts/package.md"))
    ? await readUtf8Lf(join(resolvedRoot, "docs/contracts/package.md"))
    : "";

  const categories = [];
  const families = [];
  const declaredTypes = new Set();
  const skillFiles = new Map();

  let currentFamily = "";
  for (const line of diagramTypesMarkdown.split("\n")) {
    if (line.startsWith("## ")) {
      currentFamily = line.slice(3).trim();
      if (!families.includes(currentFamily)) families.push(currentFamily);
      continue;
    }
    if (!line.startsWith('| <a id="')) continue;

    const cells = line.split(" | ");
    const heading = /^\| <a id="([^"]+)"><\/a>(.+)$/.exec(cells[0]);
    if (!currentFamily || !heading || cells.length !== 3) {
      throw new Error(`Invalid composition-types/index.md row: ${line}`);
    }
    const [, key, rawName] = heading;
    const name = rawName.trim();
    const readerQuestion = normalizeInlineMarkdown(cells[1]);
    if (!readerQuestion) {
      throw new Error(`Missing reader question for category ${key} in composition-types/index.md`);
    }

    const examples = [];
    const categoryApiHints = new Set();
    for (const refLink of cells[2].replace(/ \|$/, "").split(" · ")) {
      const refMatch = /^\[([^\]]+)\]\(\.\.\/diagrams-js\/type-([a-z0-9-]+)\.md\)$/.exec(refLink.trim());
      if (!refMatch) throw new Error(`Unexpected type link for ${name}: ${refLink}`);
      const [, linkLabel, slug] = refMatch;
      const filename = `type-${slug}.md`;
      if (declaredTypes.has(filename)) throw new Error(`Duplicate diagram type: ${slug}`);
      declaredTypes.add(filename);

      const guidePath = `skills/locus-draw/references/diagrams-js/${filename}`;
      const doc = await readUtf8Lf(join(resolvedRoot, guidePath));
      const whenToUseRaw = readSection(doc, "When to use it");
      const whenToUse = normalizeInlineMarkdown(whenToUseRaw);
      if (!whenToUse) throw new Error(`Empty "When to use it" section in ${guidePath}`);
      const limitsRaw = readSection(doc, "Limits");
      const limits = normalizeInlineMarkdown(limitsRaw);
      const assetDir = `assets/types/${slug}`;
      const source = `${assetDir}/draw-code.mjs`;
      const sourceText = await readUtf8Lf(join(skillRoot, source));
      skillFiles.set(source, sourceText);
      for (const hint of extractJsApiHints(sourceText, `${whenToUseRaw}\n${limitsRaw}`)) categoryApiHints.add(hint);

      const versions = await readType(resolvedRoot, slug, source, sourceText, guidePath);
      for (const { stem, label, command, pagePath } of versions) {
        const png = `${assetDir}/${stem}.png`;
        const scene = `${assetDir}/${stem}.excalidraw`;
        skillFiles.set(png, assertPng(await readFile(join(skillRoot, png)), png));
        const sceneText = await readUtf8Lf(join(skillRoot, scene));
        parseExcalidrawScene(sceneText, scene);
        skillFiles.set(scene, sceneText);
        examples.push({
          slug,
          label: versions.length > 1 ? label : linkLabel === "JavaScript" ? name : linkLabel,
          js: {
            guidePath,
            pagePath,
            sourcePath: `skills/locus-draw/${source}`,
            pngPath: `skills/locus-draw/${png}`,
            scenePath: `skills/locus-draw/${scene}`,
            command,
            whenToUse,
            limits,
          },
        });
      }
    }

    if (!examples.length || categories.some((item) => item.key === key)) {
      throw new Error(`Invalid or duplicate category in composition-types/index.md: ${key}`);
    }

    categories.push({
      key,
      name,
      family: currentFamily,
      readerQuestion,
      whenToUse: examples[0].js.whenToUse,
      routes: ["js"],
      supportsHtmlExport: true,
      primaryPngPath: examples[0].js.pngPath,
      apiHints: uniqueSorted([...categoryApiHints]),
      tags: uniqueSorted([key, slugifyHeading(currentFamily), "js", "javascript", "html-svg", ...examples.map((ex) => ex.slug)]),
      examples,
    });
  }

  if (!categories.length) throw new Error("Empty diagram type catalog.");
  const onDisk = (await readdir(join(refsRoot, "diagrams-js")))
    .filter((file) => file.startsWith("type-") && file.endsWith(".md"));
  if (onDisk.length !== declaredTypes.size || onDisk.some((file) => !declaredTypes.has(file))) {
    throw new Error(
      `Type reference mismatch: disk has ${onDisk.length} files, composition-types/index.md declares ${declaredTypes.size}.`,
    );
  }

  const commonCases = await readPatterns(resolvedRoot, skillRoot, skillFiles);

  const catalogFiles = new Set([
    ...GENERATED_DOCS_CATALOG_PATHS,
    ...categories.flatMap(category => category.examples.map(({ js }) => js.pagePath)),
    ...commonCases.map(item => item.guidePath),
  ]);
  await checkInventory(skillRoot, "assets", skillFiles, "skill asset");
  await checkInventory(resolvedRoot, "docs/catalog", catalogFiles, "catalog file");

  const renderers = buildRenderers({ javascriptAuthoring, packageContract });
  const { libraries, customPacks, icons } = await discoverLibrariesAndPacks(resolvedRoot);

  return {
    root: resolvedRoot,
    families,
    categories,
    commonCases,
    renderers,
    libraries,
    customPacks,
    counts: {
      categories: categories.length,
      jsRoutes: declaredTypes.size,
      commonCases: commonCases.length,
      renderers: renderers.length,
      libraries: libraries.length,
      customPacks: customPacks.length,
    },
    internal: { skillFiles, icons },
  };
}

export function buildDocsCatalogPayload(data) {
  return {
    schemaVersion: 1,
    title: "Locus Draw Diagram Catalog",
    counts: data.counts,
    families: data.families,
    categories: data.categories,
    commonCases: data.commonCases,
    renderers: data.renderers,
    libraries: data.libraries,
    customPacks: data.customPacks,
  };
}

export async function renderDocsCatalog(data, {
  root = data.root ?? REPO_ROOT,
  resources = catalogResources(data, "docs"),
} = {}) {
  const payload = buildDocsCatalogPayload(data);
  const catalogJson = `${JSON.stringify(payload, null, 2).normalize("NFC")}\n`;
  const templatePath = join(resolve(root), "scripts/skill-catalog/docs-catalog.html");
  const template = await readUtf8Lf(templatePath);
  const slots = { CATALOG_DATA: payload, CATALOG_RESOURCES: resources };
  for (const name of Object.keys(slots)) {
    if (!template.includes(`/* ${name} */`)) throw new Error(`Missing ${name} placeholder in ${templatePath}`);
  }
  // Replace both slots in one pass. Embedded sources can themselves contain a slot or </script>.
  const indexHtml = template.replace(/\/\* (CATALOG_DATA|CATALOG_RESOURCES) \*\//g,
    (_, name) => JSON.stringify(slots[name]).replaceAll("<", "\\u003c")).normalize("NFC");
  return { payload, catalogJson, indexHtml };
}

async function writeAtomic(targetPath, content) {
  await mkdir(dirname(targetPath), { recursive: true });
  const tempDir = await mkdtemp(join(dirname(targetPath), ".draw-catalog-"));
  try {
    const staged = join(tempDir, basename(targetPath));
    await writeFile(staged, content, "utf8");
    await rename(staged, targetPath);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function generateDocsCatalog({
  root = REPO_ROOT,
  outDir,
  check = false,
} = {}) {
  const resolvedRoot = resolve(root);
  const targetDir = outDir ? resolve(outDir) : join(resolvedRoot, "docs/catalog");
  const data = await collectCatalogData({ root: resolvedRoot });
  const { payload, catalogJson, indexHtml } = await renderDocsCatalog(data, { root: resolvedRoot });

  const outputs = [
    ["README.md", renderIndex(data)],
    ["catalog.json", catalogJson],
    ["index.html", indexHtml],
  ];

  if (check) {
    const drifts = [];
    for (const [filename, expected] of outputs) {
      const targetPath = join(targetDir, filename);
      if (!existsSync(targetPath)) {
        drifts.push(`${toPosix(relative(resolvedRoot, targetPath))}: missing generated file`);
        continue;
      }
      const actual = await readUtf8Lf(targetPath);
      if (actual !== expected) {
        drifts.push(`${toPosix(relative(resolvedRoot, targetPath))}: generated content is stale`);
      }
    }
    if (drifts.length) {
      throw new Error(
        `Diagram catalog check failed:\n- ${drifts.join("\n- ")}\nRun "npm run catalog:generate" to refresh docs/catalog/.`,
      );
    }
  } else {
    for (const [filename, content] of outputs) {
      await writeAtomic(join(targetDir, filename), content);
    }
  }

  return {
    outDir: targetDir,
    counts: payload.counts,
    files: outputs.map(([filename]) => join(targetDir, filename)),
  };
}

export function resolveDefaultReportOutput(root = REPO_ROOT) {
  const resolvedRoot = resolve(root);
  try {
    const reportRoot = JSON.parse(
      execFileSync("locus", ["report", "root", "--root", resolvedRoot, "--json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    ).report_root;
    if (typeof reportRoot === "string" && reportRoot.length > 0) {
      return join(reportRoot, "catalog.html");
    }
  } catch {
    // Fall back to checkout-local .reports/catalog.html when locus is unavailable.
  }
  return join(resolvedRoot, ".reports/catalog.html");
}

export async function generateStandaloneCatalog({
  root = REPO_ROOT,
  outputPath,
  withDemos = false,
} = {}) {
  const resolvedRoot = resolve(root);
  const output = outputPath ? resolve(outputPath) : resolveDefaultReportOutput(resolvedRoot);
  const data = await collectCatalogData({ root: resolvedRoot });
  const bundle = await collectCatalogFiles(data, { withDemos });
  const { indexHtml } = await renderDocsCatalog(data, { resources: embedFiles(data, bundle) });
  await writeAtomic(output, indexHtml);
  return { output, counts: data.counts };
}
