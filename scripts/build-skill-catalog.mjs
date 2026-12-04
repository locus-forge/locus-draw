import { Parser, HtmlRenderer } from "commonmark";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const skill = join(root, "skills/locus-draw");
const refs = join(skill, "references");
const text = (path) => readFile(path, "utf8");
const assetName = { plantuml: "plantuml.puml", js: "draw-code.mjs" };
const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const plantuml = process.env.LOCUS_DRAW_PLANTUML || "plantuml";

function png(bytes, name) {
  if (!bytes.subarray(0, 8).equals(pngHeader)) throw new Error(`Invalid PNG for ${name}`);
  return bytes.toString("base64");
}

function section(page, title) {
  const heading = `## ${title}\n`;
  const start = page.indexOf(heading);
  if (start < 0) throw new Error(`Missing guide section: ${title}`);
  return page
    .slice(start + heading.length)
    .split(/\n## /, 1)[0]
    .trim();
}

// Read the same category rows, reference slugs and run sections that ship to authors.
const catalog = await text(join(refs, "diagram-types.md"));
const descriptions = JSON.parse(await text(join(root, "scripts/skill-catalog/descriptions.ru.json")));
const parser = new Parser();
const renderer = new HtmlRenderer({ safe: true });

function guide(markdown) {
  const document = parser.parse(markdown);
  const walker = document.walker();
  const references = [];
  let event;
  while ((event = walker.next())) {
    if (event.entering && ["link", "image"].includes(event.node.type)) references.push(event.node);
  }
  // The offline report offers the actual assets itself. Keep the text of package-relative links.
  for (const node of references.reverse()) {
    while (node.firstChild) node.insertBefore(node.firstChild);
    node.unlink();
  }
  return { markdown, html: renderer.render(document) };
}

const nativeGuide = guide(
  "# Native PNG\n\n" + section(await text(join(refs, "transfer.md")), "Native PNG"),
);
const guides = {};
const sources = {};
const categories = [];
let family;
for (const line of catalog.split("\n")) {
  if (line.startsWith("## ")) family = line.slice(3).trim();
  if (!line.startsWith('| <a id="')) continue;
  const cells = line.split(" | ");
  const heading = /^\| <a id="([^"]+)"><\/a>(.+)$/.exec(cells[0]);
  if (!family || !heading || cells.length !== 4) throw new Error(`Invalid catalog row: ${line}`);
  const [, key, name] = heading;
  const cases = new Map();

  for (const [route, cell] of [
    ["plantuml", cells[2]],
    ["js", cells[3].replace(/ \|$/, "")],
  ]) {
    if (cell === "—") continue;
    for (const refLink of cell.split(" · ")) {
      const ref = /^\[([^\]]+)\]\((plantuml|js)\/type-([a-z0-9-]+)\.md\)$/.exec(refLink);
      if (!ref || ref[2] !== route) throw new Error(`Unexpected route for ${name}: ${refLink}`);
      const [, label, , slug] = ref;
      const refPath = `${route}/type-${slug}.md`;
      const doc = await text(join(refs, refPath));
      const run = section(doc, "Run the example");
      const shell = /```sh\n([\s\S]*?)\n```/.exec(run)?.[1];
      if (!shell) throw new Error(`Missing command in ${refPath}`);
      guides[refPath] = guide(doc);

      const directory = join(skill, "assets/types", slug);
      const filename = assetName[route];
      const sourcePath = `assets/types/${slug}/${filename}`;
      const source = await text(join(directory, filename));
      sources[sourcePath] = source;
      const sceneLinks = [
        ...run.matchAll(/\]\(\.\.\/\.\.\/assets\/types\/([a-z0-9-]+)\/([a-z0-9-]+)\.excalidraw\)/g),
      ];
      if (!sceneLinks.length) throw new Error(`Missing scene in ${refPath}`);
      const commands = shell.split("\n").filter((line) => /^node\s/.test(line));
      if (route === "js" && sceneLinks.length > 1 && commands.length !== sceneLinks.length) {
        throw new Error(`Each JS variant in ${refPath} needs its own documented command.`);
      }
      for (const [index, [, linkedSlug, stem]] of sceneLinks.entries()) {
        if (linkedSlug !== slug) throw new Error(`Unexpected example folder in ${refPath}`);
        const caseKey = index === 0 ? slug : `${slug}/${stem}`;
        if (!cases.has(caseKey)) cases.set(caseKey, { label: index === 0 ? label : stem });
        const example = cases.get(caseKey);
        const command =
          route === "js" && commands.length > 1
            ? shell
                .split("\n")
                .filter((line) => !commands.includes(line) || line === commands[index])
                .join("\n")
            : shell;
        const common = { sourcePath, guide: refPath, filename };
        const bytes = await readFile(join(directory, stem + ".png"));
        const scene = await text(join(directory, stem + ".excalidraw"));
        if (!JSON.parse(scene).elements?.length) throw new Error(`Empty scene in ${refPath}`);
        example[route === "js" ? "js" : "draw"] = {
          ...common,
          command,
          stem: `${slug}-${stem}`,
          png: png(bytes, stem),
          scene,
        };
        if (route === "plantuml") {
          const native = execFileSync(plantuml, ["--no-error-image", "-tpng", "-pipe"], {
            cwd: directory,
            input: source,
            maxBuffer: 16 * 1024 * 1024,
            timeout: 60_000,
          });
          example.native = {
            ...common,
            stem: `${slug}-native`,
            png: png(native, slug),
            command: `plantuml --no-error-image -tpng -pipe < ${filename} > ${slug}-native.png`,
          };
        }
      }
    }
  }
  if (!cases.size || categories.some((item) => item.key === key))
    throw new Error(`Invalid category: ${key}`);
  categories.push({
    key,
    name,
    family,
    description: descriptions[key] || "",
    examples: [...cases.values()],
  });
}
if (!categories.length) throw new Error("Empty diagram type catalog.");

const typeCount = categories.length;
const connectorStem = "offset-routing";
const connectorPath = `assets/common-cases/${connectorStem}`;
const connectorSource = `${connectorPath}.mjs`;
const connectorGuide = "common-cases.md";
sources[connectorSource] = await text(join(skill, connectorSource));
guides[connectorGuide] = guide(
  "# JavaScript connections\n\n" + section(await text(join(refs, connectorGuide)), "JavaScript connections"),
);
const connectorScene = await text(join(skill, `${connectorPath}.excalidraw`));
categories.unshift({
  key: connectorStem,
  name: "Offset connectors",
  family: "Authoring examples",
  description: "Compare a direct diagonal, the default shallow curve, and a rounded orthogonal route between identical ports.",
  examples: [{ js: {
    sourcePath: connectorSource,
    guide: connectorGuide,
    filename: `${connectorStem}.mjs`,
    stem: connectorStem,
    command: `node ${connectorStem}.mjs out/${connectorStem}`,
    png: png(await readFile(join(skill, `${connectorPath}.png`)), connectorStem),
    scene: connectorScene,
    writesPng: true,
  } }],
});

const output = process.argv[2]
  ? resolve(process.argv[2])
  : join(
      JSON.parse(
        execFileSync("locus", ["report", "root", "--root", root, "--json"], { encoding: "utf8" }),
      ).report_root,
      "catalog.html",
    );
const template = await text(join(root, "scripts/skill-catalog/comparison.html"));
const payload = JSON.stringify({ categories, sources, guides, nativeGuide }).replaceAll("<", "\\u003c");
await mkdir(dirname(output), { recursive: true });
const temporary = await mkdtemp(join(dirname(output), ".draw-catalog-"));
try {
  const staged = join(temporary, basename(output));
  await writeFile(
    staged,
    template.replace("/* CATALOG_DATA */", () => payload),
  );
  await rename(staged, output);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
console.log(`${typeCount} diagram categories and 1 authoring example: ${output}`);
