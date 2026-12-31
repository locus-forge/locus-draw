import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { HtmlRenderer, Parser } from "commonmark";

const PNG_HEADER = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function slugifyHeading(heading) {
  return heading
    .toLowerCase()
    .replace(/[`'"’]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

export function assertPng(bytes, label) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_HEADER)) {
    throw new Error(`Invalid PNG header for ${label}`);
  }
  return bytes;
}

export function catalogResources(data, mode) {
  return {
    mode,
    base: mode === "docs" ? "../../" : "",
    urls: {},
    texts: {},
    guides: {},
    icons: data.internal.icons,
    demos: [],
    interactiveScenes: {},
  };
}

// Render prose as safe, portable HTML. The original Markdown stays available for download.
// A relative Markdown link would resolve against the viewer instead of the source page.
function renderGuide(markdown, path) {
  let body = markdown.replace(/^---\n[\s\S]*?\n---\n/, "");
  if (path.startsWith("docs/catalog/")) {
    // The surrounding card already provides the picture, downloads and navigation.
    body = body.replace(/^\[Diagram examples\]\([^)]+\)\n\n/gm, "")
      .replace(/^!\[.+\]\([^)]+\.png\)\n\n\[Source\].+\n\n/gm, "");
  }
  const document = new Parser().parse(body);
  const walker = document.walker();
  const references = [];
  let event;
  while ((event = walker.next())) {
    if (event.entering && ["link", "image"].includes(event.node.type)) references.push(event.node);
  }
  for (const node of references.reverse()) {
    while (node.firstChild) node.insertBefore(node.firstChild);
    node.unlink();
  }
  const lines = body.split("\n");
  const renderer = new HtmlRenderer({ safe: true });
  renderer.attrs = (node) => node.type === "heading"
    ? [["data-section", slugifyHeading(lines[node.sourcepos[0][0] - 1].replace(/^#+\s+/, ""))]]
    : [];
  const html = renderer.render(document);
  if (!path.startsWith("docs/catalog/types/")) return html;

  // CommonMark leaves the walkthrough table in a paragraph. Only wrap validated
  // line ranges and text that has already passed through the safe renderer.
  return html.replace(/<p>\| Lines \| What they do \|\n\| --- \| --- \|\n([\s\S]*?)<\/p>/g, (_, rows) => {
    const lines = rows.replace(/^\| (\d+(?:[–-]\d+)?) \| (.+) \|$/gm, '<tr><th scope="row">$1</th><td>$2</td></tr>');
    return "<table><thead><tr><th>Lines</th><th>What they do</th></tr></thead><tbody>" + lines + "</tbody></table>";
  });
}

// Execute only these reviewed examples, never an arbitrary command from a manifest.
const LIVE_EXAMPLES = [
  "examples/custom-libraries/experiment-card/examples/ablation-comparison.mjs",
  "examples/custom-libraries/prioritized-gantt/examples/platform-release-gantt.mjs",
];

async function buildDemos(data, files) {
  const temp = await mkdtemp(join(tmpdir(), "draw-catalog-demos-"));
  try {
    const demos = [];
    for (const sourcePath of LIVE_EXAMPLES) {
      const example = data.libraries.flatMap((lib) => lib.examples).find((item) => item.path === sourcePath);
      if (!example || !files.has(sourcePath)) throw new Error(`Missing catalog demo: ${sourcePath}`);
      const filename = basename(sourcePath, ".mjs") + ".html";
      const htmlPath = "interactive/" + filename;
      const output = join(temp, filename);
      execFileSync(process.execPath, [sourcePath, output], { cwd: data.root, timeout: 30_000 });
      const html = await readFile(output, "utf8");
      if (!html.includes('class="ld-data"') || !html.includes("<svg") || !html.includes("<script>")) {
        throw new Error(`Expected an interactive Draw document from ${sourcePath}`);
      }
      files.set(htmlPath, html);
      demos.push({ name: example.name, sourcePath, htmlPath, command: `node ${sourcePath} ${filename}` });
    }
    return demos;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

function extractInteractiveSceneBindings(raw, sourcePath) {
  const active = Array.isArray(raw?.elements) ? raw.elements.filter((e) => !e.isDeleted) : [];
  const shapes = active.filter((e) => ["rectangle", "ellipse", "diamond"].includes(e.type) && e.width >= 28 && e.height >= 20);
  const texts = active.filter((e) => e.type === "text" && typeof e.text === "string" && e.text.trim());
  const bindings = [];
  const details = [];
  const usedIds = new Set();
  let idx = 0;

  // Prefer smaller leaf cards before huge background container frames, while skipping tiny icon sub-shapes.
  const orderedShapes = [...shapes].sort((a, b) => (a.width * a.height) - (b.width * b.height));
  for (const s of orderedShapes) {
    if (usedIds.has(s.id)) continue;
    const sharedGroupIds = Array.isArray(s.groupIds) ? s.groupIds : [];
    const groupShapes = sharedGroupIds.length
      ? active.filter((e) => !usedIds.has(e.id) && ["rectangle", "ellipse", "diamond"].includes(e.type) && Array.isArray(e.groupIds) && e.groupIds.some((g) => sharedGroupIds.includes(g)))
      : [s];
    const anchorShape = groupShapes.reduce((best, cur) => ((cur.width * cur.height) > (best.width * best.height) ? cur : best), s);
    let ownedTexts = texts.filter((t) =>
      !usedIds.has(t.id) && (
        t.containerId === anchorShape.id ||
        t.containerId === s.id ||
        (sharedGroupIds.length > 0 && Array.isArray(t.groupIds) && t.groupIds.some((g) => sharedGroupIds.includes(g)))
      ),
    );
    if (!ownedTexts.length && anchorShape.width >= 40 && anchorShape.height >= 24 && anchorShape.width <= 460 && anchorShape.height <= 260) {
      ownedTexts = texts.filter((t) => {
        if (usedIds.has(t.id)) return false;
        const cx = t.x + (t.width || 0) / 2;
        const cy = t.y + (t.height || 0) / 2;
        return cx >= anchorShape.x - 4 && cx <= anchorShape.x + anchorShape.width + 4 && cy >= anchorShape.y - 4 && cy <= anchorShape.y + anchorShape.height + 4;
      });
    }
    if (!ownedTexts.length) continue;
    const sorted = [...ownedTexts].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = sorted.map((t) => t.text.replace(/\s+/g, " ").trim()).filter(Boolean);
    if (!lines.length) continue;

    let kindLabel;
    let title;
    const rest = [];
    for (const line of lines) {
      if (!kindLabel && /^«[^»]+»$/.test(line)) kindLabel = line.slice(1, -1);
      else if (!title) title = line;
      else rest.push(line);
    }
    if (!title) title = kindLabel || lines[0];
    const elementIds = [...new Set([...groupShapes.map((gs) => gs.id), ...sorted.map((t) => t.id)])];
    elementIds.forEach((eid) => usedIds.add(eid));

    const id = `el-${++idx}`;
    bindings.push({
      target: { kind: "node", id },
      title,
      elementIds,
      anchorId: anchorShape.id,
      ...(kindLabel ? { kindLabel } : {}),
    });
    details.push({
      target: { kind: "node", id },
      summary: rest[0] || title,
      details: rest.length ? rest.join(" — ") : `Diagram element (${anchorShape.type}).`,
      ...(kindLabel ? { kindLabel } : {}),
      sources: [sourcePath],
    });
  }
  return { bindings, details };
}

async function buildInteractiveScenes(data, files) {
  const { renderSceneHtml, toHtmlDocument } = await import("../../dist/html/index.js");
  const interactiveScenes = {};
  const seen = new Set();
  const entries = [
    ...data.categories.flatMap((cat) =>
      cat.examples.map((ex) => ({
        slug: ex.slug,
        title: cat.examples.length > 1 ? `${cat.name} · ${ex.label}` : cat.name,
        scenePath: ex.js.scenePath,
        sourcePath: ex.js.sourcePath,
      })),
    ),
    ...data.commonCases
      .filter((item) => Boolean(item.scenePath))
      .map((item) => ({
        slug: `pattern-${item.key}`,
        title: item.name,
        scenePath: item.scenePath,
        sourcePath: item.sourcePath,
      })),
  ];

  for (const entry of entries) {
    if (!entry.scenePath || seen.has(entry.scenePath) || !files.has(entry.scenePath)) continue;
    seen.add(entry.scenePath);
    const raw = JSON.parse(files.get(entry.scenePath));
    const { bindings, details } = extractInteractiveSceneBindings(raw, entry.sourcePath);
    const sceneLike = {
      elements: raw.elements,
      toSnapshot: () => raw,
      getBindings: () => [],
      getObjectDetails: () => [],
      getElementMeta: () => undefined,
      getReadingStart: () => undefined,
    };
    const stem = basename(entry.scenePath, ".excalidraw");
    const sceneKey = stem === "draw-code" || stem === entry.slug ? entry.slug : `${entry.slug}-${stem}`;
    const instanceId = `scene-${sceneKey.replace(/[^A-Za-z0-9_-]+/g, "-")}`.slice(0, 64);
    const rendered = renderSceneHtml(sceneLike, {
      id: instanceId,
      title: entry.title,
      theme: "sketch",
      sketchPalette: "paper",
      bindings,
      details,
      autoBindings: false,
    });
    const page = rendered.artifact.pages[0];
    const html = toHtmlDocument(rendered.artifact, {
      instanceId,
      target: "t3",
      layout: "popover",
      zoom: true,
      legend: false,
    });
    const htmlPath = `interactive/scenes/${sceneKey}.html`;
    if (files.has(htmlPath)) {
      throw new Error(`Duplicate interactive scene path: ${htmlPath} (${entry.scenePath})`);
    }
    files.set(htmlPath, html);
    interactiveScenes[entry.scenePath] = {
      htmlPath,
      width: Math.round(page.width),
      height: Math.round(page.height),
      clickableCount: bindings.length,
    };
  }
  return interactiveScenes;
}

// Only package files identified by catalog entries. Never copy a checkout directory wholesale.
export async function collectCatalogFiles(data, { withDemos = false, withInteractiveScenes = false } = {}) {
  const { sanitizeSvgForSymbol } = await import("../../dist/html/sanitize.js");
  const root = await realpath(data.root);
  const files = new Map();
  const guides = {};
  const paths = new Set();
  for (const [path, content] of data.internal.skillFiles) {
    files.set(`skills/locus-draw/${path}`, content);
    paths.add(`skills/locus-draw/${path}`);
  }
  for (const category of data.categories) {
    for (const { js } of category.examples) paths.add(js.guidePath).add(js.pagePath);
  }
  for (const item of data.commonCases) paths.add(item.guidePath);
  for (const renderer of data.renderers) paths.add(renderer.guidePath).add(renderer.contractPath);
  for (const library of data.libraries) {
    paths.add(library.guidancePath);
    for (const entry of [...library.components, ...library.themes]) paths.add(entry.module);
    for (const example of library.examples) paths.add(example.path);
  }
  for (const item of [...data.libraries, ...data.customPacks]) paths.add(item.manifestPath).add(item.readmePath);
  for (const [manifestPath, icons] of Object.entries(data.internal.icons)) {
    paths.add(manifestPath);
    for (const icon of icons) paths.add(icon.path);
  }
  paths.delete(undefined);
  for (const path of paths) {
    const fullPath = join(root, path);
    if (path.split("/").some((part) => !part || part === "." || part === "..") || await realpath(fullPath) !== fullPath) {
      throw new Error(`Expected an ordinary catalog file inside the checkout: ${path}`);
    }
    if (files.has(path)) continue;
    const extension = extname(path).toLowerCase();
    if (extension === ".png") {
      files.set(path, assertPng(await readFile(fullPath), path));
      continue;
    }
    const text = (await readFile(fullPath, "utf8")).replace(/\r\n?/g, "\n");
    if (extension === ".svg") {
      const svg = sanitizeSvgForSymbol(text);
      if (!svg.ok) throw new Error(`Invalid catalog SVG ${path}: ${svg.reason}`);
    }
    if (extension === ".md") guides[path] = renderGuide(text, path);
    files.set(path, text);
  }
  const demos = withDemos ? await buildDemos(data, files) : [];
  const interactiveScenes = withInteractiveScenes ? await buildInteractiveScenes(data, files) : {};
  return { files, guides, demos, interactiveScenes };
}

const embeddedTypes = {
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".excalidraw": "application/json",
};

export function embedFiles(data, { files, guides, demos, interactiveScenes = {} }) {
  const resources = catalogResources(data, "standalone");
  resources.guides = guides;
  resources.demos = demos;
  resources.interactiveScenes = interactiveScenes;
  for (const [path, content] of files) {
    const mime = embeddedTypes[extname(path).toLowerCase()];
    if (mime) resources.urls[path] = `data:${mime};base64,${Buffer.from(content).toString("base64")}`;
    else resources.texts[path] = content;
  }
  return resources;
}
