import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join } from "node:path";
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
    native: {},
    icons: data.internal.icons,
    demos: [],
  };
}

// Render prose as safe, portable HTML. The original Markdown stays available for download.
// A relative Markdown link would resolve against the viewer instead of the source page.
function renderGuide(markdown) {
  const body = markdown.replace(/^---\n[\s\S]*?\n---\n/, "");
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
  return renderer.render(document);
}

export function nativePreviews(data) {
  const native = {};
  const { guidePath, guideAnchor } = data.renderers.find((renderer) => renderer.key === "native-plantuml");
  for (const category of data.categories) {
    for (const { plantuml, slug } of category.examples) {
      if (!plantuml || native[plantuml.sourcePath]) continue;
      const { sourcePath } = plantuml;
      const pngPath = `native-plantuml/${slug}-native.png`;
      native[sourcePath] = {
        pngPath,
        command: `plantuml --no-error-image -tpng -pipe < ${basename(sourcePath)} > ${basename(pngPath)}`,
        guidePath,
        guideAnchor,
      };
    }
  }
  return native;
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

// Only package files identified by catalog entries. Never copy a checkout directory wholesale.
export async function collectCatalogFiles(data, {
  withPlantuml = false,
  plantumlCommand = process.env.LOCUS_DRAW_PLANTUML || "plantuml",
  withDemos = false,
} = {}) {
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
    for (const example of category.examples) {
      for (const route of [example.plantuml, example.js]) {
        if (route) paths.add(route.guidePath).add(route.pagePath);
      }
    }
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
    if (extension === ".md") guides[path] = renderGuide(text);
    files.set(path, text);
  }
  const demos = withDemos ? await buildDemos(data, files) : [];
  const native = withPlantuml ? nativePreviews(data) : {};
  for (const [sourcePath, { pngPath }] of Object.entries(native)) {
    const bytes = execFileSync(plantumlCommand, ["--no-error-image", "-tpng", "-pipe"], {
      cwd: join(data.root, dirname(sourcePath)),
      input: files.get(sourcePath),
      maxBuffer: 16 * 1024 * 1024,
      timeout: 60_000,
    });
    files.set(pngPath, assertPng(bytes, pngPath));
  }
  return { files, guides, native, demos };
}

const embeddedTypes = {
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".excalidraw": "application/json",
};

export function embedFiles(data, { files, guides, native, demos }) {
  const resources = catalogResources(data, "standalone");
  resources.guides = guides;
  resources.native = native;
  resources.demos = demos;
  for (const [path, content] of files) {
    const mime = embeddedTypes[extname(path).toLowerCase()];
    if (mime) resources.urls[path] = `data:${mime};base64,${Buffer.from(content).toString("base64")}`;
    else resources.texts[path] = content;
  }
  return resources;
}
