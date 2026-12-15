import { Parser, HtmlRenderer } from "commonmark";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(fileURLToPath(new URL("../../", import.meta.url)));
export const GENERATED_DOCS_CATALOG_PATHS = Object.freeze([
  "docs/catalog/README.md",
  "docs/catalog/catalog.json",
  "docs/catalog/index.html",
]);

const PNG_HEADER = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const ASSET_NAME = Object.freeze({ plantuml: "plantuml.puml", js: "draw-code.mjs" });
const ROUTE_DIR = Object.freeze({ plantuml: "diagrams-plantuml", js: "diagrams-js" });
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

function slugifyHeading(heading) {
  return heading
    .toLowerCase()
    .replace(/[`'"’]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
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

function assertPng(bytes, label) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_HEADER)) {
    throw new Error(`Invalid PNG header for ${label}`);
  }
  return bytes;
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

function readSection(page, title, level = 2) {
  const hashes = "#".repeat(level);
  const heading = `${hashes} ${title}\n`;
  const start = page.indexOf(heading);
  if (start < 0) throw new Error(`Missing guide section: ${title}`);
  const rest = page.slice(start + heading.length);
  const boundary = new RegExp(`\\n#{1,${level}} `, "u");
  return rest.split(boundary, 1)[0].trim();
}

const FILE_EXTENSION_SUFFIX = /\.(?:ts|tsx|js|mjs|cjs|json|md|png|svg|puml|excalidraw|html|css)$/i;

function extractJsApiHints(sourceText, proseText = "") {
  const hints = new Set();
  for (const match of sourceText.matchAll(/\b(layout\.[a-z][A-Za-z0-9_]*)\s*\(/g)) {
    if (!FILE_EXTENSION_SUFFIX.test(match[1])) hints.add(match[1]);
  }
  for (const match of sourceText.matchAll(/\b(diagram\.flow)\s*\(/g)) hints.add(match[1]);
  for (const match of sourceText.matchAll(/\b(AssetRegistry\.[a-z][A-Za-z0-9_]*)\s*\(/g)) {
    hints.add(match[1]);
  }
  for (const match of sourceText.matchAll(/\b(scene\.(?:write|export|writeHtml|toHtml|renderHtml|embedSvg))\s*\(/g)) {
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
  for (const match of proseText.matchAll(/`((?:layout|AssetRegistry)\.[a-z][A-Za-z0-9_]*|diagram\.flow|scene\.(?:write|export|writeHtml|toHtml|renderHtml|embedSvg)|buildDiagramSpec|nodeCard|fitCard|connectRouted|inspectSceneQuality|renderSceneHtml|toHtmlFragment|toHtmlDocument|bindingsFrom[A-Za-z0-9_]+)(?:\([^`]*\))?`/g)) {
    if (!FILE_EXTENSION_SUFFIX.test(match[1])) hints.add(match[1]);
  }
  return uniqueSorted([...hints]);
}

function extractPlantumlApiHints(sourceText) {
  const hints = new Set();
  const start = sourceText.match(/^@start([a-z]+)/m);
  if (start) hints.add(`@start${start[1]}`);
  for (const match of sourceText.matchAll(/^!include\s+<([^>]+)>/gm)) {
    hints.add(`<${match[1]}>`);
  }
  if (/^!include\s+.*draw-style\.iuml/m.test(sourceText)) hints.add("draw-style.iuml");
  if (/LM_[A-Za-z]+/.test(sourceText)) hints.add("legacy LM_*");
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
  if (commands.length !== 1 || !commands[0][1].includes(`$skill_dir/${source}"`)) {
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

function checkLinks(page, path, asset, source, { column, reference, hasScene = true }) {
  const link = value => toPosix(relative(dirname(path), `skills/locus-draw/${value}`));
  const rows = page.split("\n");
  const labels = row => row.slice(2, -2).split(" | ");
  const tables = rows.filter((row, i) => row.startsWith("| ") && labels(row).includes(column)
    && rows[i + 1]?.startsWith("| ---"));
  if (tables.length !== 1) throw new Error(`Missing or duplicate ${column} table in ${path}`);
  const headers = labels(tables[0]);
  const index = headers.indexOf(column);
  const row = rows.indexOf(tables[0]);
  const previews = labels(rows[row + 2] ?? "");
  const downloads = labels(rows[row + 3] ?? "");
  if (new Set(headers).size !== headers.length || previews.length !== headers.length
      || downloads.length !== headers.length || !previews[index]?.startsWith("![")) {
    throw new Error(`Invalid ${column} comparison in ${path}`);
  }
  requireOne(previews[index], `](${link(asset)}.png)`, path);
  const required = [`[Source](${link(source)})`, `[PNG](${link(asset)}.png)`];
  if (hasScene) required.push(`[Scene](${link(asset)}.excalidraw)`);
  if (reference) required.push(`[Reference](../../../${reference})`);
  if (asset.startsWith("assets/examples/svg-reuse/")) required.push(`[SVG](${link(asset)}.svg)`);
  for (const token of required) {
    requireOne(downloads[index], token, path);
    requireOne(page, token, path);
  }
}

async function readType(root, route, slug, source, sourceText, reference) {
  const pagePath = `docs/catalog/types/${slug}.md`;
  const page = await readReaderPage(root, pagePath);
  const name = route === "js" ? "JavaScript" : "PlantUML";
  requireOne(page, `\n## ${name}\n`, pagePath);
  const section = readSection(page, name);
  requireOne(section, `[Syntax and limits](../../../${reference})`, pagePath);
  walkSource(readSection(section, "Walk through the source", 3), sourceText, pagePath);
  const stems = [basename(source).split(".")[0]];
  if (route === "js" && slug === "pyramid") stems.push("funnel");
  const builds = [...section.matchAll(/^### (.+) build$/gm)];
  if (builds.length !== stems.length) throw new Error(`Wrong variant count in ${pagePath}`);
  return stems.map((stem, i) => {
    const label = builds[i][1];
    const command = commandFor(readSection(section, label + " build", 3), source, pagePath);
    if (command.includes("--funnel") !== (stem === "funnel")) throw new Error(`Wrong command in ${pagePath}`);
    const table = (i ? section : page.split("\n## ")[0]);
    checkLinks(table, pagePath, `assets/types/${slug}/${stem}`, source, { column: i ? label : name, reference });
    return { stem, label, pagePath, command, section };
  });
}

async function readPatterns(root, skillRoot, sources, images, scenes) {
  const patterns = [];
  const topics = [
    ["common-cases", null, "Common cases"],
    ["examples", "starters", "Compatibility starters"],
    ["examples/presentation-profiles", "profiles", "Card presentations"],
    ["examples/svg-reuse", "svg-reuse", "SVG reuse"],
  ];
  for (const [folder, topic, group] of topics) {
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
      const filename = key === "minimal-js" ? "minimal.mjs"
        : key === "minimal" && topic === "starters" ? "minimal.puml"
        : files.includes(`${key}.mjs`) ? `${key}.mjs` : `${key}.puml`;
      const sourceSkillPath = `${dir}/${filename}`;
      const pngSkillPath = `${asset}.png`;
      const sceneSkillPath = topic === "starters" ? undefined : `${asset}.excalidraw`;
      checkLinks(section, guidePath, asset, sourceSkillPath, {
        column: filename.endsWith(".mjs") ? "JavaScript" : "PlantUML", hasScene: Boolean(sceneSkillPath),
      });
      const command = commandFor(section, sourceSkillPath, guidePath);
      const source = await readUtf8Lf(join(skillRoot, sourceSkillPath));
      sources.set(sourceSkillPath, source);
      images.set(pngSkillPath, assertPng(await readFile(join(skillRoot, pngSkillPath)), pngSkillPath));
      if (sceneSkillPath) {
        const scene = await readUtf8Lf(join(skillRoot, sceneSkillPath));
        parseExcalidrawScene(scene, sceneSkillPath);
        scenes.set(sceneSkillPath, scene);
      }
      const js = filename.endsWith(".mjs");
      const apiHints = js ? extractJsApiHints(source) : extractPlantumlApiHints(source);
      const tags = [slugifyHeading(group), js ? "js" : "plantuml", key];
      if (patterns.some(item => item.key === key)) throw new Error(`Duplicate pattern ${key}`);
      patterns.push({
        key, name, group, description, guidePath, guideAnchor: topic ? slugifyHeading(name) : "",
        guideMarkdown: "# " + section, filename, sourceSkillPath, pngSkillPath, sceneSkillPath,
        sourcePath: `skills/locus-draw/${sourceSkillPath}`, pngPath: `skills/locus-draw/${pngSkillPath}`,
        scenePath: sceneSkillPath && `skills/locus-draw/${sceneSkillPath}`,
        command, writesPng: !js || /scene\.export\(/.test(source), supportsHtmlExport: js,
        apiHints, tags, searchText: [key, name, group, description, ...apiHints, ...tags].join(" ").toLowerCase(),
      });
    }
  }
  for (const file of await readdir(join(skillRoot, "assets"), { recursive: true })) {
    const path = `assets/${toPosix(file)}`;
    if (/\.(?:png|excalidraw|puml|mjs)$/.test(path) &&
        !["assets/locus-map.puml", "assets/common-cases/measure.mjs"].includes(path) &&
        !sources.has(path) && !images.has(path) && !scenes.has(path)) {
      throw new Error(`Unassociated skill asset ${path}`);
    }
  }
  return patterns;
}

function renderIndex(data) {
  const lines = [
    "---",
    "title: Diagram examples",
    "type: index",
    "status: active",
    "updated: \"2026-12-12T00:22:24Z\"",
    "source_commit: \"6e8809319cca\"",
    "update_event: \"sync\"",
    "context: \"changes=XL files=371 task=T-26\"",
    "description: \"Find paired sources, editable scenes, previews and commands by reader question.\"",
    "---",
    "",
    "# Diagram examples", "",
    "Choose a question to compare editable Draw outputs. Each page links to its source, preview, technical guidance and rebuild commands.", "",
    "[Common cases](#common-cases) · [Card presentations](profiles.md) · [Compatibility starters](starters.md) · [SVG reuse](svg-reuse.md) · [Documentation](../index.md)", "",
  ];
  for (const family of data.families) {
    lines.push(`## ${family}`, "", "| Diagram | What to look for |", "| --- | --- |");
    for (const cat of data.categories.filter(c => c.family === family)) {
      const names = new Map();
      for (const ex of cat.examples) {
        const label = ex.slug.startsWith("c4-") ? `C4 ${ex.label}` : ex.label;
        if (!names.has(ex.slug)) names.set(ex.slug, `[${label}](types/${ex.slug}.md)`);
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


function buildRenderers({ javascriptAuthoring, transferGuide, packageContract }) {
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

  const nativeSection = readSection(transferGuide, "Native PNG");
  const nativeIntro = normalizeInlineMarkdown(nativeSection.split(/\n\n+/)[0] ?? "");

  const renderers = [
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
      kind: "Official Excalidraw renderer",
      summary: `${exportIntro} Supports scene.write() for editable .excalidraw scenes and scene.export(outDir, { svg: true }) or locus-draw build for verified PNG, SVG, and diagnostics.`,
      guidePath: "skills/locus-draw/references/diagrams-js/authoring.md",
      guideAnchor: "export-a-scene-and-png",
      contractPath: packageContract ? "docs/contracts/package.md" : undefined,
      themes: ["handwritten", "default", "draw"],
      bullets: [
        "Writes editable .excalidraw JSON scenes with scene.write(path).",
        "Exports verified scene.png, optional scene.svg ({ svg: true }), and diagnostics.json via scene.export(outDir).",
        "Transfers ordinary PlantUML sources to editable Excalidraw scenes with locus-draw build.",
      ],
      apiHints: uniqueSorted(["scene.write", "scene.export", "locus-draw build", "scene.embedSvg", "inspectSceneQuality"]),
      tags: ["renderer", "excalidraw", "png", "svg", "diagnostics", "transfer"],
    },
    {
      key: "native-plantuml",
      name: "Native PlantUML PNG/SVG",
      kind: "PlantUML CLI",
      summary: nativeIntro,
      guidePath: "skills/locus-draw/references/diagrams-plantuml/authoring.md",
      guideAnchor: "native-png",
      contractPath: packageContract ? "docs/contracts/package.md" : undefined,
      themes: ["plantuml", "draw-style.iuml"],
      bullets: [
        "Renders PlantUML diagrams directly via plantuml -tpng or plantuml -tsvg.",
        "Shares the same .puml sources as the Draw transfer route.",
      ],
      apiHints: uniqueSorted(["plantuml -tpng", "plantuml -tsvg", "locus-draw style add", "draw-style.iuml"]),
      tags: ["renderer", "plantuml", "native", "png", "svg"],
    },
  ];

  return renderers.map((item) => ({
    ...item,
    searchText: [
      item.key,
      item.name,
      item.kind,
      item.summary,
      ...item.themes,
      ...item.bullets,
      ...item.apiHints,
      ...item.tags,
    ]
      .join(" ")
      .toLowerCase(),
  }));
}

async function discoverLibrariesAndPacks(root) {
  const customRoot = join(root, "examples/custom-libraries");
  const libraries = [];
  const customPacks = [];
  if (!existsSync(customRoot)) return { libraries, customPacks };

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
          sampleAssets = assets.slice(0, 8).map((asset) => {
            const assetAbs = resolveContainedPath(
              packDir,
              asset.filename,
              `${packRelDir}/manifest.json asset "${asset.id}"`,
            );
            return {
              id: asset.id,
              label: asset.label ?? asset.name ?? asset.id,
              path: toPosix(relative(root, assetAbs)),
            };
          });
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
      record.searchText = [
        record.key,
        record.name,
        record.description,
        ...packs.flatMap((p) => [p.name, p.description, ...p.groups]),
        ...themes.flatMap((t) => [t.name, t.summary]),
        ...components.flatMap((c) => [c.name, c.kind, c.summary, ...c.props.map((p) => p.name)]),
        ...examples.flatMap((e) => [e.name, e.summary]),
        ...apiHints,
        ...tags,
      ]
        .join(" ")
        .toLowerCase();
      libraries.push(record);
    } else if (existsSync(manifestJsonPath)) {
      const packManifest = JSON.parse(await readUtf8Lf(manifestJsonPath));
      const assets = Array.isArray(packManifest.assets) ? packManifest.assets : [];
      const packName = packManifest.pack ?? entry.name;
      const groups = uniqueSorted(assets.map((asset) => asset.group ?? "").filter(Boolean));
      const sampleAssets = assets.slice(0, 8).map((asset) => {
        const assetAbs = resolveContainedPath(
          dir,
          asset.filename,
          `${relDir}/manifest.json asset "${asset.id}"`,
        );
        return {
          id: asset.id,
          label: asset.label ?? asset.name ?? asset.id,
          path: toPosix(relative(root, assetAbs)),
        };
      });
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

  return { libraries, customPacks };
}

function createGuideRenderer() {
  const parser = new Parser();
  const renderer = new HtmlRenderer({ safe: true });
  return function renderGuide(markdown) {
    const document = parser.parse(markdown);
    const walker = document.walker();
    const references = [];
    let event;
    while ((event = walker.next())) {
      if (event.entering && ["link", "image"].includes(event.node.type)) {
        references.push(event.node);
      }
    }
    for (const node of references.reverse()) {
      while (node.firstChild) node.insertBefore(node.firstChild);
      node.unlink();
    }
    return { markdown, html: renderer.render(document) };
  };
}

export async function collectCatalogData({ root = REPO_ROOT } = {}) {
  const resolvedRoot = resolve(root);
  const skillRoot = join(resolvedRoot, "skills/locus-draw");
  const refsRoot = join(skillRoot, "references");
  const readUtf8 = readUtf8Lf;

  const diagramTypesMarkdown = await readUtf8(join(refsRoot, "composition-types/index.md"));
  const transferGuide = await readUtf8(join(refsRoot, "diagrams-plantuml/authoring.md"));
  const javascriptAuthoring = await readUtf8(join(refsRoot, "diagrams-js/authoring.md"));
  const packageContract = existsSync(join(resolvedRoot, "docs/contracts/package.md"))
    ? await readUtf8(join(resolvedRoot, "docs/contracts/package.md"))
    : "";

  const categories = [];
  const families = [];
  const declaredRoutes = { plantuml: new Set(), js: new Set() };
  const routeGuidesMarkdown = new Map();
  const sourcesByPath = new Map();
  const pngBytesByPath = new Map();
  const sceneTextByPath = new Map();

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
    if (!currentFamily || !heading || cells.length !== 4) {
      throw new Error(`Invalid composition-types/index.md row: ${line}`);
    }
    const [, key, rawName] = heading;
    const name = rawName.trim();
    const readerQuestion = normalizeInlineMarkdown(cells[1]);
    if (!readerQuestion) {
      throw new Error(`Missing reader question for category ${key} in composition-types/index.md`);
    }

    const cases = new Map();
    const categoryWhenToUse = [];
    const categoryApiHints = new Set();
    const routesPresent = new Set();

    for (const [route, rawCell] of [
      ["plantuml", cells[2].trim()],
      ["js", cells[3].replace(/ \|$/, "").trim()],
    ]) {
      if (rawCell === "—") continue;
      routesPresent.add(route);

      for (const refLink of rawCell.split(" · ")) {
        const refMatch = /^\[([^\]]+)\]\(\.\.\/(diagrams-plantuml|diagrams-js)\/type-([a-z0-9-]+)\.md\)$/.exec(refLink.trim());
        if (!refMatch || refMatch[2] !== ROUTE_DIR[route]) {
          throw new Error(`Unexpected route link for ${name}: ${refLink}`);
        }
        const [, linkLabel, routeDir, slug] = refMatch;
        const relRefPath = `${routeDir}/type-${slug}.md`;
        declaredRoutes[route].add(`type-${slug}.md`);

        const guideAbsPath = join(refsRoot, relRefPath);
        const guideRepoPath = `skills/locus-draw/references/${relRefPath}`;
        const doc = await readUtf8(guideAbsPath);
        routeGuidesMarkdown.set(relRefPath, doc);

        const whenToUseRaw = readSection(doc, "When to use it");
        const whenToUse = normalizeInlineMarkdown(whenToUseRaw);
        if (!whenToUse) throw new Error(`Empty "When to use it" section in ${guideRepoPath}`);
        if (!categoryWhenToUse.includes(whenToUse)) categoryWhenToUse.push(whenToUse);

        const limitsRaw = readSection(doc, "Limits");
        const limits = normalizeInlineMarkdown(limitsRaw);
        const assetDir = join(skillRoot, "assets/types", slug);
        const filename = ASSET_NAME[route];
        const sourceSkillPath = `assets/types/${slug}/${filename}`;
        const sourceRepoPath = `skills/locus-draw/${sourceSkillPath}`;
        const sourceText = await readUtf8(join(assetDir, filename));
        sourcesByPath.set(sourceSkillPath, sourceText);

        const routeApiHints =
          route === "js"
            ? extractJsApiHints(sourceText, `${whenToUseRaw}\n${limitsRaw}`)
            : extractPlantumlApiHints(sourceText);
        for (const hint of routeApiHints) categoryApiHints.add(hint);

        const versions = await readType(resolvedRoot, route, slug, sourceSkillPath, sourceText, guideRepoPath);
        routeGuidesMarkdown.set(relRefPath, doc + "\n" + versions[0].section);
        for (const { stem, label, command, pagePath } of versions) {
          const caseKey = stem === "funnel" ? slug + "/funnel" : slug;
          if (!cases.has(caseKey)) {
            const display = ["PlantUML", "JavaScript"].includes(linkLabel) ? name : linkLabel;
            cases.set(caseKey, { slug, stem, label: slug === "pyramid" ? label : display });
          }
          const example = cases.get(caseKey);
          if (example[route]) throw new Error(`Duplicate route for ${slug}/${route}`);
          const pngSkillPath = `assets/types/${slug}/${stem}.png`;
          const sceneSkillPath = `assets/types/${slug}/${stem}.excalidraw`;
          const pngRepoPath = `skills/locus-draw/${pngSkillPath}`;
          const sceneRepoPath = `skills/locus-draw/${sceneSkillPath}`;

          const pngBytes = assertPng(await readFile(join(assetDir, `${stem}.png`)), pngRepoPath);
          const sceneText = await readUtf8(join(assetDir, `${stem}.excalidraw`));
          parseExcalidrawScene(sceneText, sceneRepoPath);

          pngBytesByPath.set(pngSkillPath, pngBytes);
          sceneTextByPath.set(sceneSkillPath, sceneText);

          example[route] = {
            slug,
            stem: `${slug}-${stem}`,
            filename,
            guideRelPath: relRefPath,
            guidePath: guideRepoPath,
            pagePath,
            sourceSkillPath,
            sourcePath: sourceRepoPath,
            pngSkillPath,
            pngPath: pngRepoPath,
            sceneSkillPath,
            scenePath: sceneRepoPath,
            command,
            whenToUse,
            limits,
            apiHints: routeApiHints,
          };
        }
      }
    }

    if (!cases.size || categories.some((item) => item.key === key)) {
      throw new Error(`Invalid or duplicate category in composition-types/index.md: ${key}`);
    }

    const routes = [...routesPresent].sort((a, b) => (a === "plantuml" ? -1 : b === "plantuml" ? 1 : 0));
    const supportsHtmlExport = routesPresent.has("js");
    const examples = [...cases.values()];
    const primaryPngPath =
      examples[0]?.js?.pngPath ?? examples[0]?.plantuml?.pngPath ?? "";
    const apiHints = uniqueSorted([...categoryApiHints]);
    const tags = uniqueSorted([
      key,
      slugifyHeading(currentFamily),
      ...routes,
      ...(routes.length === 1 && routes[0] === "js" ? ["js-only"] : []),
      ...(routes.length === 1 && routes[0] === "plantuml" ? ["plantuml-only"] : []),
      ...(routes.length === 2 ? ["dual-route"] : []),
      ...(supportsHtmlExport ? ["html-svg"] : []),
      ...examples.map((ex) => ex.slug),
    ]);

    const combinedWhenToUse = categoryWhenToUse.join(" ");
    const preferredWhenToUse =
      examples.find((ex) => ex.js?.whenToUse && !/native PlantUML/i.test(ex.js.whenToUse))?.js
        ?.whenToUse ??
      categoryWhenToUse[0] ??
      readerQuestion;
    const combinedLimits = uniqueSorted(
      examples.flatMap((ex) => [ex.js?.limits ?? "", ex.plantuml?.limits ?? ""]),
    ).join(" ");

    categories.push({
      key,
      name,
      family: currentFamily,
      readerQuestion,
      whenToUse: preferredWhenToUse,
      routes,
      supportsHtmlExport,
      primaryPngPath,
      apiHints,
      tags,
      examples,
      searchText: [
        key,
        name,
        currentFamily,
        readerQuestion,
        combinedWhenToUse,
        combinedLimits,
        ...examples.map((ex) => ex.label),
        ...apiHints,
        ...tags,
      ]
        .join(" ")
        .toLowerCase(),
    });
  }

  if (!categories.length) throw new Error("Empty diagram type catalog.");

  // Ensure every type-*.md file under references/diagrams-plantuml and references/diagrams-js is declared in composition-types/index.md.
  for (const route of ["plantuml", "js"]) {
    const routeDir = ROUTE_DIR[route];
    const onDisk = (await readdir(join(refsRoot, routeDir)))
      .filter((file) => file.startsWith("type-") && file.endsWith(".md"))
      .sort((a, b) => a.localeCompare(b, "en"));
    const declared = [...declaredRoutes[route]].sort((a, b) => a.localeCompare(b, "en"));
    if (onDisk.length !== declared.length || onDisk.some((file, index) => file !== declared[index])) {
      throw new Error(
        `Route reference mismatch for ${route}: disk has ${onDisk.length} files, composition-types/index.md declares ${declared.length}.`,
      );
    }
  }

  const commonCases = await readPatterns(resolvedRoot, skillRoot, sourcesByPath, pngBytesByPath, sceneTextByPath);

  const renderers = buildRenderers({ javascriptAuthoring, transferGuide, packageContract });
  const { libraries, customPacks } = await discoverLibrariesAndPacks(resolvedRoot);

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
      plantumlRoutes: declaredRoutes.plantuml.size,
      jsRoutes: declaredRoutes.js.size,
      commonCases: commonCases.length,
      renderers: renderers.length,
      libraries: libraries.length,
      customPacks: customPacks.length,
    },
    internal: {
      transferGuide,
      routeGuidesMarkdown,
      sourcesByPath,
      pngBytesByPath,
      sceneTextByPath,
    },
  };
}

export function buildDocsCatalogPayload(data) {
  return {
    schemaVersion: 1,
    title: "Locus Draw Diagram Catalog",
    counts: data.counts,
    families: data.families,
    categories: data.categories.map((cat) => ({
      key: cat.key,
      name: cat.name,
      family: cat.family,
      readerQuestion: cat.readerQuestion,
      whenToUse: cat.whenToUse,
      routes: cat.routes,
      supportsHtmlExport: cat.supportsHtmlExport,
      primaryPngPath: cat.primaryPngPath,
      apiHints: cat.apiHints,
      tags: cat.tags,
      examples: cat.examples.map((ex) => ({
        slug: ex.slug,
        label: ex.label,
        ...(ex.plantuml
          ? {
              plantuml: {
                guidePath: ex.plantuml.guidePath,
                pagePath: ex.plantuml.pagePath,
                sourcePath: ex.plantuml.sourcePath,
                pngPath: ex.plantuml.pngPath,
                scenePath: ex.plantuml.scenePath,
                command: ex.plantuml.command,
                whenToUse: ex.plantuml.whenToUse,
                limits: ex.plantuml.limits,
              },
            }
          : {}),
        ...(ex.js
          ? {
              js: {
                guidePath: ex.js.guidePath,
                pagePath: ex.js.pagePath,
                sourcePath: ex.js.sourcePath,
                pngPath: ex.js.pngPath,
                scenePath: ex.js.scenePath,
                command: ex.js.command,
                whenToUse: ex.js.whenToUse,
                limits: ex.js.limits,
              },
            }
          : {}),
      })),
    })),
    commonCases: data.commonCases.map((item) => ({
      key: item.key,
      name: item.name,
      group: item.group,
      description: item.description,
      guidePath: item.guidePath,
      guideAnchor: item.guideAnchor,
      sourcePath: item.sourcePath,
      pngPath: item.pngPath,
      scenePath: item.scenePath,
      command: item.command,
      writesPng: item.writesPng,
      supportsHtmlExport: item.supportsHtmlExport,
      apiHints: item.apiHints,
      tags: item.tags,
    })),
    renderers: data.renderers.map(({ searchText: _omit, ...rest }) => rest),
    libraries: data.libraries.map(({ searchText: _omit, ...rest }) => rest),
    customPacks: data.customPacks,
  };
}

export async function renderDocsCatalog(data, { root = REPO_ROOT } = {}) {
  const payload = buildDocsCatalogPayload(data);
  const catalogJson = `${JSON.stringify(payload, null, 2).normalize("NFC")}\n`;
  const templatePath = join(resolve(root), "scripts/skill-catalog/docs-catalog.html");
  const template = await readUtf8Lf(templatePath);
  const embeddedJson = JSON.stringify(payload).normalize("NFC").replaceAll("<", "\\u003c");
  if (!template.includes("/* CATALOG_DATA */")) {
    throw new Error(`Missing /* CATALOG_DATA */ placeholder in ${templatePath}`);
  }
  const indexHtml = template.replace("/* CATALOG_DATA */", () => embeddedJson).normalize("NFC");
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
  withPlantuml = false,
  plantumlCommand = process.env.LOCUS_DRAW_PLANTUML || "plantuml",
} = {}) {
  const resolvedRoot = resolve(root);
  const output = outputPath ? resolve(outputPath) : resolveDefaultReportOutput(resolvedRoot);
  const data = await collectCatalogData({ root: resolvedRoot });
  const renderGuide = createGuideRenderer();
  const { transferGuide, routeGuidesMarkdown, sourcesByPath, pngBytesByPath, sceneTextByPath } =
    data.internal;

  const nativeGuide = renderGuide(
    "# Native PNG\n\n" + readSection(transferGuide, "Native PNG"),
  );
  const guides = {};
  for (const [relPath, markdown] of routeGuidesMarkdown) {
    guides[relPath] = renderGuide(markdown);
  }
  const sources = Object.fromEntries(sourcesByPath.entries());

  const categories = [];
  // Keep compatibility starters available without inventing a saved scene.
  for (const item of data.commonCases) {
    const guideKey = `common-cases/${item.key}`;
    guides[guideKey] = renderGuide(item.guideMarkdown);
    categories.push({
      key: `pattern-${item.key}`,
      name: item.name,
      family: "Authoring patterns",
      description: item.description,
      apiHints: item.apiHints,
      searchText: item.searchText,
      examples: [
        {
          label: item.name,
          [item.filename.endsWith(".mjs") ? "js" : "draw"]: {
            sourcePath: item.sourceSkillPath,
            guide: guideKey,
            guideDisplayPath: item.guidePath + (item.guideAnchor ? `#${item.guideAnchor}` : ""),
            filename: item.filename,
            stem: item.key,
            command: item.command,
            png: pngBytesByPath.get(item.pngSkillPath).toString("base64"),
            scene: sceneTextByPath.get(item.sceneSkillPath),
            writesPng: item.writesPng,
          },
        },
      ],
    });
  }

  for (const cat of data.categories) {
    const examples = [];
    for (const ex of cat.examples) {
      const entry = { label: ex.label };
      if (ex.plantuml) {
        const p = ex.plantuml;
        entry.draw = {
          sourcePath: p.sourceSkillPath,
          guide: p.guideRelPath,
          guideDisplayPath: p.guidePath,
          filename: p.filename,
          stem: p.stem,
          command: p.command,
          png: pngBytesByPath.get(p.pngSkillPath).toString("base64"),
          scene: sceneTextByPath.get(p.sceneSkillPath),
        };
        if (withPlantuml) {
          const assetDir = join(resolvedRoot, "skills/locus-draw/assets/types", p.slug);
          const nativeBytes = assertPng(
            execFileSync(plantumlCommand, ["--no-error-image", "-tpng", "-pipe"], {
              cwd: assetDir,
              input: sourcesByPath.get(p.sourceSkillPath),
              maxBuffer: 16 * 1024 * 1024,
              timeout: 60_000,
            }),
            `${p.slug}-native`,
          );
          entry.native = {
            sourcePath: p.sourceSkillPath,
            guide: p.guideRelPath,
            guideDisplayPath: p.guidePath,
            filename: p.filename,
            stem: `${p.slug}-native`,
            png: nativeBytes.toString("base64"),
            command: `plantuml --no-error-image -tpng -pipe < ${p.filename} > ${p.slug}-native.png`,
          };
        }
      }
      if (ex.js) {
        const j = ex.js;
        entry.js = {
          sourcePath: j.sourceSkillPath,
          guide: j.guideRelPath,
          guideDisplayPath: j.guidePath,
          filename: j.filename,
          stem: j.stem,
          command: j.command,
          png: pngBytesByPath.get(j.pngSkillPath).toString("base64"),
          scene: sceneTextByPath.get(j.sceneSkillPath),
        };
      }
      examples.push(entry);
    }

    categories.push({
      key: cat.key,
      name: cat.name,
      family: cat.family,
      description: cat.readerQuestion,
      whenToUse: cat.whenToUse,
      apiHints: cat.apiHints,
      searchText: cat.searchText,
      examples,
    });
  }

  const templatePath = join(resolvedRoot, "scripts/skill-catalog/comparison.html");
  const template = await readUtf8Lf(templatePath);
  const payload = JSON.stringify({
    withPlantuml,
    counts: data.counts,
    categories,
    sources,
    guides,
    nativeGuide,
    renderers: data.renderers,
    libraries: data.libraries,
    customPacks: data.customPacks,
  })
    .normalize("NFC")
    .replaceAll("<", "\\u003c");

  if (!template.includes("/* CATALOG_DATA */")) {
    throw new Error(`Missing /* CATALOG_DATA */ placeholder in ${templatePath}`);
  }
  await writeAtomic(
    output,
    template.replace("/* CATALOG_DATA */", () => payload).normalize("NFC"),
  );

  return {
    output,
    withPlantuml,
    counts: data.counts,
  };
}
