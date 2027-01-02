import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  GENERATED_DOCS_CATALOG_PATHS,
  collectCatalogData,
  generateDocsCatalog,
  generateStandaloneCatalog,
  parseCatalogArgs,
} from "../../scripts/build-skill-catalog.mjs";

const REPO_ROOT = resolve(import.meta.dirname, "../..");
const temporaryRoots: string[] = [];

function temporaryRoot(prefix = "diagram-catalog-"): string {
  const root = mkdtempSync(join(tmpdir(), prefix));
  temporaryRoots.push(root);
  return root;
}

function createFixtureCheckout(): string {
  const root = temporaryRoot("diagram-catalog-fixture-");
  for (const rel of [
    "skills/locus-draw",
    "examples/custom-libraries",
    "scripts/skill-catalog",
    "docs/catalog",
    "docs/contracts/package.md",
  ]) {
    cpSync(join(REPO_ROOT, rel), join(root, rel), { recursive: true });
  }
  return root;
}

function readCatalogBlock(html: string, id: string) {
  const marker = `<script type="application/json" id="${id}">`;
  const start = html.indexOf(marker);
  expect(start, id).toBeGreaterThan(-1);
  return JSON.parse(html.slice(start + marker.length, html.indexOf("</script>", start)));
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("diagram catalog generation", () => {
  it("reproduces the JS catalog from the installed examples and reader guides", async () => {
    const outDir = temporaryRoot();
    const first = await generateDocsCatalog({ root: REPO_ROOT, outDir });
    const secondOutDir = temporaryRoot();
    await generateDocsCatalog({ root: REPO_ROOT, outDir: secondOutDir });

    expect(first.counts.categories).toBe(56);
    expect(first.counts.jsRoutes).toBe(59);
    expect(first.counts.commonCases).toBeGreaterThanOrEqual(11);
    expect(first.counts.renderers).toBe(2);
    expect(first.counts.libraries).toBeGreaterThanOrEqual(1);
    expect(first.counts.customPacks).toBeGreaterThanOrEqual(5);

    for (const relPath of GENERATED_DOCS_CATALOG_PATHS) {
      const filename = relPath.split("/").pop()!;
      const committed = readFileSync(join(REPO_ROOT, relPath), "utf8");
      const generatedFirst = readFileSync(join(outDir, filename), "utf8");
      const generatedSecond = readFileSync(join(secondOutDir, filename), "utf8");
      expect(generatedFirst).toBe(committed);
      expect(generatedSecond).toBe(generatedFirst);
      expect(committed).not.toContain("data:image/png;base64,");
    }
  });

  it("extracts rich English metadata, API hints, common cases, HTML/SVG renderer, and custom packs", async () => {
    const catalog = JSON.parse(
      readFileSync(join(REPO_ROOT, "docs/catalog/catalog.json"), "utf8"),
    );

    expect(catalog.schemaVersion).toBe(1);
    expect(catalog.categories).toHaveLength(56);

    for (const cat of catalog.categories) {
      expect(cat.readerQuestion.trim().length, `${cat.key} readerQuestion`).toBeGreaterThan(10);
      expect(cat.whenToUse.trim().length, `${cat.key} whenToUse`).toBeGreaterThan(10);
      // The summary renders inline code and plain text, without a Markdown table parser.
      expect(cat.whenToUse, cat.key).not.toMatch(/\|\s*:?-{3,}:?\s*\|/);
      expect(existsSync(join(REPO_ROOT, cat.primaryPngPath)), `${cat.key} primaryPngPath`).toBe(true);
      expect(cat.routes).toEqual(["js"]);
      for (const example of cat.examples) {
        expect(Object.keys(example).sort()).toEqual(["js", "label", "slug"]);
        expect(example.js.sourcePath).toBe(`skills/locus-draw/assets/types/${example.slug}/draw-code.mjs`);
        expect(example.js.guidePath).toBe(`skills/locus-draw/references/diagrams-js/type-${example.slug}.md`);
        for (const path of ["guidePath", "sourcePath", "pngPath", "scenePath", "pagePath"]) {
          expect(existsSync(join(REPO_ROOT, example.js[path])), example.js[path]).toBe(true);
        }
        expect(example.js.command).toContain(`node "$skill_dir/assets/types/${example.slug}/draw-code.mjs"`);
      }
    }
    const types = catalog.categories.flatMap((cat) => cat.examples);
    expect(types).toHaveLength(60);
    expect(new Set(types.map((example) => example.js.sourcePath)).size).toBe(59);
    expect(types.filter((example) => example.slug === "pyramid").map((example) => example.label))
      .toEqual(["Ranked pyramid", "Quantitative funnel"]);

    const roadmap = catalog.categories.find((c: { key: string }) => c.key === "roadmap-tree");
    expect(roadmap.apiHints).toContain("layout.roadmapTree");

    const fileTree = catalog.categories.find((c: { key: string }) => c.key === "file-tree");
    expect(fileTree).toBeDefined();
    expect(fileTree.apiHints).toContain("layout.indentedTree");
    expect(fileTree.apiHints).toContain("layout.calloutRail");
    expect(fileTree.apiHints).not.toContain("layout.ts");

    const timelineTree = catalog.categories.find((c: { key: string }) => c.key === "timeline-tree");
    expect(timelineTree).toBeDefined();
    expect(timelineTree.apiHints).toContain("layout.timelineTree");

    const commonKeys = catalog.commonCases.map((c: { key: string }) => c.key);
    expect(commonKeys).toEqual(
      expect.arrayContaining([
        "compact-tree-open-leaf",
        "countable-set-overlap",
        "grouped-sum-trace",
        "horizontal-tree",
        "indented-task-tree",
        "offset-routing",
        "recorded-workflow-route",
        "review-build",
        "slim-annotated-tree",
        "wbs-task-tree",
        "windowed-badges",
        "minimal-js",
        "fragment",
        "reuse",
      ]),
    );
    for (const quantitativeKey of ["grouped-sum-trace", "countable-set-overlap"]) {
      const entry = catalog.commonCases.find((c: { key: string }) => c.key === quantitativeKey);
      expect(entry?.writesPng, quantitativeKey).toBe(true);
    }

    for (const cc of catalog.commonCases) {
      expect(cc.name.trim().length, `${cc.key} name`).toBeGreaterThan(2);
      expect(cc.description.trim().length, `${cc.key} description`).toBeGreaterThan(10);
      expect(existsSync(join(REPO_ROOT, cc.guidePath)), `${cc.key} guidePath`).toBe(true);
      expect(existsSync(join(REPO_ROOT, cc.sourcePath)), `${cc.key} sourcePath`).toBe(true);
      expect(existsSync(join(REPO_ROOT, cc.pngPath)), `${cc.key} pngPath`).toBe(true);
      expect(cc.sourcePath).toMatch(/\.mjs$/);
      if (cc.group === "Starter") expect(cc.scenePath).toBeUndefined();
      else expect(existsSync(join(REPO_ROOT, cc.scenePath)), `${cc.key} scenePath`).toBe(true);
      expect(cc.description.endsWith(":")).toBe(false);
    }

    const composition = catalog.commonCases.find((cc) => cc.key === "compose");
    expect(composition.sourcePath).toBe("skills/locus-draw/assets/examples/composition/compose.mjs");
    expect(composition.modulePaths).toEqual(["folders", "settings", "seat"].map(
      name => `skills/locus-draw/assets/examples/composition/${name}.mjs`,
    ));
    const reuse = catalog.commonCases.find((cc) => cc.key === "reuse");
    expect(reuse.supportsHtmlExport).toBe(true);
    expect(reuse.apiHints).toContain("scene.embedSvgData");
    expect(catalog.renderers.map((renderer) => renderer.key)).toEqual(["html-svg", "excalidraw-export"]);
    const htmlRenderer = catalog.renderers.find((r: { key: string }) => r.key === "html-svg");
    expect(htmlRenderer).toBeDefined();
    expect(htmlRenderer.summary.endsWith(":")).toBe(false);
    expect(htmlRenderer.apiHints).toEqual(
      expect.arrayContaining(["scene.writeHtml", "scene.toHtml", "scene.renderHtml"]),
    );
    for (const renderer of catalog.renderers) {
      expect(existsSync(join(REPO_ROOT, renderer.guidePath))).toBe(true);
      if (renderer.contractPath) expect(existsSync(join(REPO_ROOT, renderer.contractPath))).toBe(true);
    }

    const football = catalog.libraries.find((l: { key: string }) => l.key === "football-tactics");
    expect(football).toBeDefined();
    expect(football.components.map((c: { name: string }) => c.name)).toEqual(
      expect.arrayContaining(["drawPitch", "playerCard", "tacticNoteCard", "passLink"]),
    );
    expect(football.packs[0].assetCount).toBe(17);
    expect(existsSync(join(REPO_ROOT, football.manifestPath))).toBe(true);
    expect(existsSync(join(REPO_ROOT, football.guidancePath))).toBe(true);
    expect(existsSync(join(REPO_ROOT, football.readmePath))).toBe(true);
    for (const comp of football.components) expect(existsSync(join(REPO_ROOT, comp.module))).toBe(true);
    for (const theme of football.themes) expect(existsSync(join(REPO_ROOT, theme.module))).toBe(true);
    for (const ex of football.examples) expect(existsSync(join(REPO_ROOT, ex.path))).toBe(true);
    for (const asset of football.packs[0].sampleAssets) {
      expect(existsSync(join(REPO_ROOT, asset.path))).toBe(true);
    }

    const packKeys = catalog.customPacks.map((p: { key: string }) => p.key);
    expect(packKeys).toEqual(
      expect.arrayContaining([
        "business-pack",
        "health-pack",
        "humanities-pack",
        "science-pack",
        "travel-pack",
      ]),
    );
    for (const pack of catalog.customPacks) {
      expect(existsSync(join(REPO_ROOT, pack.manifestPath))).toBe(true);
      if (pack.readmePath) expect(existsSync(join(REPO_ROOT, pack.readmePath))).toBe(true);
      for (const asset of pack.sampleAssets) expect(existsSync(join(REPO_ROOT, asset.path))).toBe(true);
    }
    // Verify D–Z custom pack keywords are not truncated alphabetically.
    const businessPack = catalog.customPacks.find((p: { key: string }) => p.key === "business-pack");
    const travelPack = catalog.customPacks.find((p: { key: string }) => p.key === "travel-pack");
    const sciencePack = catalog.customPacks.find((p: { key: string }) => p.key === "science-pack");
    expect(businessPack.keywords).toEqual(expect.arrayContaining(["roadmap", "hiring", "subscription"]));
    expect(travelPack.keywords).toEqual(expect.arrayContaining(["flight", "hotel", "passport"]));
    expect(sciencePack.keywords).toEqual(expect.arrayContaining(["dna", "quantum", "telescope", "wavelength"]));

    const html = readFileSync(join(REPO_ROOT, "docs/catalog/index.html"), "utf8");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("Locus Draw Diagram Catalog");
    expect(html).not.toMatch(/\p{Script=Cyrillic}/u);
    const embeddedMatch = /<script type="application\/json" id="catalog-data">\s*([\s\S]*?)\s*<\/script>/.exec(html);
    expect(embeddedMatch).not.toBeNull();
    expect(embeddedMatch![1]).not.toContain("</script>");
    expect(JSON.parse(embeddedMatch![1])).toEqual(catalog);
  });

  it("produces identical LF output when markdown and templates use Windows CRLF line endings", async () => {
    const crlfFixture = createFixtureCheckout();
    for (const rel of [
      "skills/locus-draw/references/composition-types/index.md",
      "skills/locus-draw/references/diagrams-js/type-file-tree.md",
      "docs/catalog/types/sequence.md",
      "skills/locus-draw/references/diagrams-js/tree-authoring.md",
      "skills/locus-draw/references/diagrams-js/authoring.md",
      "scripts/skill-catalog/docs-catalog.html",
    ]) {
      const target = join(crlfFixture, rel);
      const lf = readFileSync(target, "utf8").replace(/\r\n?/g, "\n");
      writeFileSync(target, lf.replace(/\n/g, "\r\n"), "utf8");
    }

    const outDir = temporaryRoot("diagram-catalog-crlf-");
    await generateDocsCatalog({ root: crlfFixture, outDir });
    expect(readFileSync(join(outDir, "catalog.json"), "utf8")).toBe(
      readFileSync(join(REPO_ROOT, "docs/catalog/catalog.json"), "utf8"),
    );
    expect(readFileSync(join(outDir, "index.html"), "utf8")).toBe(
      readFileSync(join(REPO_ROOT, "docs/catalog/index.html"), "utf8"),
    );
    await expect(generateDocsCatalog({ root: crlfFixture, check: true })).resolves.toMatchObject({
      counts: { categories: 56 },
    });
  });

  it("validates committed docs/catalog with --check and detects stale output or source drift", async () => {
    await expect(
      generateDocsCatalog({ root: REPO_ROOT, check: true }),
    ).resolves.toMatchObject({
      counts: { categories: 56 },
    });

    // 1. Stale catalog.json detected
    const staleFixture = createFixtureCheckout();
    writeFileSync(join(staleFixture, "docs/catalog/catalog.json"), "{}\n", "utf8");
    await expect(
      generateDocsCatalog({ root: staleFixture, check: true }),
    ).rejects.toThrow(/generated content is stale/i);

    // 2. Missing index.html detected
    const missingFixture = createFixtureCheckout();
    rmSync(join(missingFixture, "docs/catalog/index.html"));
    await expect(
      generateDocsCatalog({ root: missingFixture, check: true }),
    ).rejects.toThrow(/missing generated file/i);

    // 3. Added common-case pattern triggers drift failure
    const commonCaseFixture = createFixtureCheckout();
    const casesDir = join(commonCaseFixture, "skills/locus-draw/assets/common-cases");
    cpSync(join(casesDir, "offset-routing.mjs"), join(casesDir, "new-demo-pattern.mjs"));
    cpSync(join(casesDir, "offset-routing.png"), join(casesDir, "new-demo-pattern.png"));
    cpSync(join(casesDir, "offset-routing.excalidraw"), join(casesDir, "new-demo-pattern.excalidraw"));
    await expect(
      generateDocsCatalog({ root: commonCaseFixture, check: true }),
    ).rejects.toThrow(/new-demo-pattern/i);

    // 4. Modified Library v1 manifest triggers drift failure
    const libFixture = createFixtureCheckout();
    const libPath = join(libFixture, "examples/custom-libraries/football-tactics/library.json");
    const libJson = JSON.parse(readFileSync(libPath, "utf8"));
    libJson.description = "Updated tactical library description";
    writeFileSync(libPath, `${JSON.stringify(libJson, null, 2)}\n`, "utf8");
    await expect(
      generateDocsCatalog({ root: libFixture, check: true }),
    ).rejects.toThrow(/generated content is stale/i);
  });

  it("embeds every JS example, preview, exported SVG and available scene for offline use", async () => {
    const outDir = temporaryRoot("diagram-catalog-standalone-");
    const outFile = join(outDir, "catalog-offline.html");
    const result = await generateStandaloneCatalog({
      root: REPO_ROOT,
      outputPath: outFile,
    });

    expect(result.output).toBe(outFile);
    const html = readFileSync(outFile, "utf8");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("Locus Draw Diagram Catalog");
    expect(html).not.toMatch(/\p{Script=Cyrillic}/u);
    expect(html).toContain("data:image/png;base64,");
    expect(html).toContain("compact-tree-open-leaf");
    expect(html).toContain("football-tactics");
    expect(html).toContain("scene.writeHtml");

    // T3 sizes its frame to the content. A height tied to that viewport causes a resize loop.
    const styles = html.split("<style>")[1].split("</style>")[0];
    expect(styles).not.toMatch(/\d+(?:d|l|s)?vh\b/);
    const docs = readFileSync(join(REPO_ROOT, "docs/catalog/index.html"), "utf8");
    const catalog = readCatalogBlock(html, "catalog-data");
    expect(catalog).toEqual(readCatalogBlock(docs, "catalog-data"));
    const resources = readCatalogBlock(html, "catalog-resources");
    const local = readCatalogBlock(docs, "catalog-resources");
    expect(local).toMatchObject({ mode: "docs", urls: {}, texts: {} });
    expect(resources.mode).toBe("standalone");
    expect(resources.icons).toEqual(local.icons);
    const original = (path: string) => readFileSync(join(REPO_ROOT, path), "utf8").replace(/\r\n?/g, "\n");
    const bytes = (path: string) => Buffer.from(resources.urls[path].split(",")[1], "base64");

    const examples = catalog.categories.flatMap((category) => category.examples.map((example) => example.js));
    for (const entry of [...examples, ...catalog.commonCases]) {
      expect(resources.texts[entry.sourcePath], entry.sourcePath).toBe(original(entry.sourcePath));
      for (const path of entry.modulePaths ?? []) {
        expect(resources.texts[path], path).toBe(original(path));
      }
      expect(bytes(entry.pngPath).equals(readFileSync(join(REPO_ROOT, entry.pngPath))), entry.pngPath).toBe(true);
      if (entry.scenePath) {
        expect(bytes(entry.scenePath).toString(), entry.scenePath).toBe(original(entry.scenePath));
      }
      if (entry.svgPath) expect(bytes(entry.svgPath).toString()).toBe(original(entry.svgPath));
      if (entry.pagePath) {
        const guide = resources.guides[entry.pagePath];
        expect(guide).toContain("<h1");
        expect(guide).toContain('<tr><th scope="row">1');
        expect(guide).not.toContain("| Lines |");
      }
    }
    expect(catalog.commonCases.filter((item) => !item.scenePath).map((item) => item.key)).toEqual(["minimal-js"]);
    expect(catalog.commonCases.filter((item) => item.svgPath).map((item) => item.key)).toEqual(["fragment", "reuse"]);
    for (const entry of [...examples, ...catalog.commonCases, ...catalog.renderers]) {
      expect(resources.texts[entry.guidePath]).toBe(original(entry.guidePath));
      if (entry.guideAnchor) expect(resources.guides[entry.guidePath]).toContain(`data-section="${entry.guideAnchor}"`);
    }
    for (const library of catalog.libraries) {
      expect(resources.texts[library.manifestPath]).toBe(original(library.manifestPath));
      for (const example of library.examples) expect(resources.texts[example.path]).toBe(original(example.path));
    }
    for (const pack of [...catalog.customPacks, ...catalog.libraries.flatMap((lib) => lib.packs)]) {
      const icons = resources.icons[pack.manifestPath];
      expect(icons).toHaveLength(pack.assetCount);
      expect(pack.sampleAssets).toHaveLength(Math.min(8, icons.length));
      for (const icon of icons) {
        expect(bytes(icon.path).equals(readFileSync(join(REPO_ROOT, icon.path))), icon.path).toBe(true);
      }
    }
  });

  it("keeps script delimiters inert and rejects unsafe icons beyond the samples before replacing a report", async () => {
    const root = createFixtureCheckout();
    const outputPath = join(root, "catalog.html");
    const readme = "examples/custom-libraries/football-tactics/README.md";
    const markup = '</script><script>alert("test")</script> /* CATALOG_RESOURCES */';
    appendFileSync(join(root, readme), "\n\n" + markup);
    await generateStandaloneCatalog({ root, outputPath });
    const html = readFileSync(outputPath, "utf8");
    expect(html).not.toContain(markup);
    const resources = readCatalogBlock(html, "catalog-resources");
    expect(resources.texts[readme]).toContain(markup);
    expect(resources.guides[readme]).not.toMatch(/<script|<img|<a /i);

    const icons = resources.icons["examples/custom-libraries/business-pack/manifest.json"];
    writeFileSync(join(root, icons.at(-1).path), '<svg viewBox="0 0 10 10" onload="bad()"></svg>');
    await expect(generateStandaloneCatalog({ root, outputPath })).rejects.toThrow(/Invalid catalog SVG/);
    expect(readFileSync(outputPath, "utf8") === html).toBe(true);
  });

  it("validates and embeds icon filenames with mixed-case extensions without renaming them", async () => {
    const root = createFixtureCheckout();
    const outputPath = join(root, "catalog.html");
    const pack = "examples/custom-libraries/football-tactics/packs/football";
    const manifest = join(root, pack, "manifest.json");
    const data = JSON.parse(readFileSync(manifest, "utf8"));
    for (const [name, filename] of [["football_pitch", "pitch.SVG"], ["team_crest", "crest.PnG"]]) {
      const entry = data.assets.find((asset) => asset.id === name);
      cpSync(join(root, pack, entry.filename), join(root, pack, filename));
      entry.filename = filename;
    }
    writeFileSync(manifest, JSON.stringify(data));
    await generateStandaloneCatalog({ root, outputPath });
    const { urls } = readCatalogBlock(readFileSync(outputPath, "utf8"), "catalog-resources");
    expect(urls[`${pack}/pitch.SVG`]).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(urls[`${pack}/crest.PnG`]).toMatch(/^data:image\/png;base64,/);
    writeFileSync(join(root, pack, "crest.PnG"), "bad PNG");
    await expect(generateStandaloneCatalog({ root, outputPath })).rejects.toThrow(/Invalid PNG header/);
    cpSync(join(root, pack, "team_crest.png"), join(root, pack, "crest.PnG"));
    writeFileSync(join(root, pack, "pitch.SVG"), '<svg viewBox="0 0 10 10" onload="bad()"></svg>');
    await expect(generateStandaloneCatalog({ root, outputPath })).rejects.toThrow(/Invalid catalog SVG/);
  });

  it("rejects ambiguous commands, unlinked scenes and unexplained source lines", async () => {
    const root = createFixtureCheckout();
    const path = join(root, "docs/catalog/types/c4-context.md");
    const original = readFileSync(path, "utf8");
    for (const broken of [
      original.replace("## JavaScript build", "## JavaScript build\n\n## Duplicate build"),
      original.replace('node "$skill_dir/', 'echo "$skill_dir/'),
      original.replace("[Scene]", "[Missing]"),
      original.replace(/^\| 1(?:[–-]\d+)? \| .*$/m, ""),
      original.replace("draw-code.png", "missing.png"),
      original.replace(/^!\[C4 Context\].*$/m, "$&\n\n$&"),
      original.replace("diagrams-js/type-c4-context.md", "diagrams-js/type-c4-component.md"),
    ]) {
      expect(broken).not.toEqual(original);
      writeFileSync(path, broken);
      await expect(collectCatalogData({ root })).rejects.toThrow();
    }
  });

  it("rejects broken type links, duplicate declarations and undeclared technical pages", async () => {
    const badTypeRoot = createFixtureCheckout();
    const indexPath = join(badTypeRoot, "skills/locus-draw/references/composition-types/index.md");
    const original = readFileSync(indexPath, "utf8");
    for (const broken of [
      original.replace("../diagrams-js/type-c4-context.md", "diagrams-js/type-c4-context.md"),
      original.replace("../diagrams-js/type-c4-context.md", "../diagrams-js/authoring.md"),
      original.replace("../diagrams-js/type-c4-context.md", "../other/type-c4-context.md"),
    ]) {
      expect(broken).not.toEqual(original);
      writeFileSync(indexPath, broken, "utf8");
      await expect(collectCatalogData({ root: badTypeRoot })).rejects.toThrow(/Unexpected type link/);
    }

    writeFileSync(indexPath, original.replace("type-c4-context.md", "type-c4-component.md"));
    await expect(collectCatalogData({ root: badTypeRoot })).rejects.toThrow(/Duplicate diagram type/);

    const extraTypeRoot = createFixtureCheckout();
    writeFileSync(
      join(extraTypeRoot, "skills/locus-draw/references/diagrams-js/type-unlisted.md"),
      "# Unlisted\n",
      "utf8",
    );
    await expect(collectCatalogData({ root: extraTypeRoot })).rejects.toThrow(
      /Type reference mismatch/,
    );
  });

  it("rejects orphaned assets, walkthroughs and generated files after removing an example", async () => {
    const root = createFixtureCheckout();
    const extra = join(root, "skills/locus-draw/assets/types/sequence/unused.source");
    writeFileSync(extra, "Old source");
    await expect(collectCatalogData({ root })).rejects.toThrow(/Unassociated skill asset .*unused.source/);
    rmSync(extra);
    for (const file of ["types/unused.md", "unused.html"]) {
      const path = join(root, "docs/catalog", file);
      writeFileSync(path, "Unlisted content");
      await expect(collectCatalogData({ root })).rejects.toThrow(/Unassociated catalog file .*unused/);
      rmSync(path);
    }
  });

  it("parses CLI modes and runs --check cleanly via subprocess", async () => {
    expect(parseCatalogArgs(["--docs"])).toMatchObject({ mode: "docs", withDemos: false });
    expect(parseCatalogArgs(["--check"])).toMatchObject({ mode: "check", withDemos: false });
    expect(parseCatalogArgs(["--standalone"])).toMatchObject({ mode: "standalone", withDemos: false });
    expect(parseCatalogArgs(["--standalone", "--with-demos"])).toMatchObject({ mode: "standalone", withDemos: true });
    expect(parseCatalogArgs([])).toMatchObject({ mode: "standalone", withDemos: true });
    expect(parseCatalogArgs(["custom.html"])).toMatchObject({
      mode: "standalone",
      outputPath: "custom.html",
      withDemos: true,
    });
    expect(() => parseCatalogArgs(["--docs", "--check"])).toThrow(/Conflicting modes/);
    expect(() => parseCatalogArgs(["--docs", "out.html"])).toThrow(/only valid in --standalone/);
    expect(() => parseCatalogArgs(["--docs", "--with-demos"])).toThrow(/only valid in --standalone/);
    expect(() => parseCatalogArgs(["--standalone", "--unknown"])).toThrow(/Unknown option/);
    expect(() => parseCatalogArgs(["--out-dir", "--check"])).toThrow(/--out-dir requires/);

    const stdout = execFileSync(
      process.execPath,
      [join(REPO_ROOT, "scripts/build-skill-catalog.mjs"), "--check"],
      { encoding: "utf8" },
    );
    expect(stdout).toContain("Validated docs catalog (56 categories");

    // Also verify collectCatalogData works directly
    const data = await collectCatalogData({ root: REPO_ROOT });
    expect(data.categories).toHaveLength(56);
  });
});
