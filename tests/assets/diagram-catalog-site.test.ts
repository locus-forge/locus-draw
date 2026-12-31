import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, it } from "vitest";
import { checkCatalogSite, generateCatalogSite, parseCatalogArgs } from "../../scripts/build-skill-catalog.mjs";

const root = mkdtempSync(join(tmpdir(), "draw-catalog-site-"));
const site = join(root, "site");
const options = { outDir: site };
const executablePath = [process.env.CHROMIUM_PATH, chromium.executablePath()]
  .find((file) => file && existsSync(file));

beforeAll(async () => {
  await generateCatalogSite(options);
}, 30_000);

afterAll(() => rmSync(root, { recursive: true, force: true }));

it("keeps the public v1 index, serves relative URLs and excludes working directories", async () => {
  expect(parseCatalogArgs(["--site"])).toMatchObject({ mode: "site", withDemos: true });
  expect(parseCatalogArgs(["--check-site"])).toMatchObject({ mode: "check-site", withDemos: true });
  expect(() => parseCatalogArgs(["--site", "--standalone"])).toThrow(/Conflicting modes/);
  expect(() => parseCatalogArgs(["--check-site", "--out", "foo.html"])).toThrow(/--standalone/);
  expect(() => parseCatalogArgs(["--site", "--out-dir"])).toThrow(/requires/);
  await checkCatalogSite(options);
  const catalog = JSON.parse(readFileSync(join(site, "catalog.json"), "utf8"));
  expect(catalog).toEqual(JSON.parse(readFileSync(join(import.meta.dirname, "../../docs/catalog/catalog.json"), "utf8")));
  const html = readFileSync(join(site, "index.html"), "utf8");
  const match = /id="catalog-resources">([\s\S]*?)<\/script>/.exec(html)!;
  const resources = JSON.parse(match[1]);
  expect(resources.mode).toBe("site");
  for (const [path, url] of Object.entries(resources.urls)) {
    if (path.startsWith("skills/locus-draw/assets/")) expect(path).toMatch(/\.(mjs|png|excalidraw|svg)$/);
    if (path.endsWith("fragment.svg")) expect(url).toBe("./downloads/fragment.svg.txt");
  }
  expect(resources.demos).toHaveLength(2);
  expect(resources.offline).toBe("./downloads/catalog-offline.html");
  expect(resources.github).toMatch(/^https:\/\/github\.com\/locus-forge\/locus-draw\/blob\/[0-9a-f]+\/$/);
  for (const url of [...Object.values(resources.urls), resources.offline] as string[]) {
    expect(url).toMatch(/^\.\/(assets|scenes|guides|libraries|interactive|downloads|sources)\//);
    expect(url).not.toContain("..");
    expect(existsSync(join(site, url)), url).toBe(true);
  }
  expect(html).not.toContain("data:image/png;base64,");
  expect(existsSync(join(site, ".reports"))).toBe(false);
});

it("detects altered resources and refuses to replace a folder containing unrelated files", async () => {
  const path = join(site, "interactive/ablation-comparison.html");
  const original = readFileSync(path);
  writeFileSync(path, "changed");
  try {
    await expect(checkCatalogSite(options)).rejects.toThrow(/Stale catalog site file: interactive/);
  } finally {
    writeFileSync(path, original);
  }
  const extra = join(site, "local-notes.txt");
  writeFileSync(extra, "unpublished");
  try {
    await expect(checkCatalogSite(options)).rejects.toThrow(/Unexpected file or link/);
    await expect(generateCatalogSite(options)).rejects.toThrow(/Unexpected file or link/);
    expect(readFileSync(extra, "utf8")).toBe("unpublished");
  } finally {
    rmSync(extra);
  }
  await generateCatalogSite(options);
  await checkCatalogSite(options);
});

async function exerciseDemos(page: Page) {
  const section = page.locator(".live-example");
  await section.waitFor();
  expect(await section.locator("iframe").getAttribute("sandbox")).toBe("allow-scripts");
  for (const [name, node, title] of [
    ["Ablation Comparison (ADR-015)", "exp-vol-damp-015", "Volatility-damped breadth weight"],
    ["Platform Release Roadmap", "t-gantt-lib", "Prioritized Gantt Kit"],
  ]) {
    const tab = section.getByRole("button", { name, exact: true });
    if (await tab.getAttribute("aria-pressed") !== "true") await tab.click();
    const frame = section.frameLocator("iframe");
    await frame.locator(`[data-locus-hit="node:${node}"][data-ld-clickable="true"]`).click();
    await frame.locator(".ld-drawer-title").filter({ hasText: title }).waitFor();
    await frame.locator('[data-ld-zoom="in"]').first().click();
    expect(await frame.locator('[data-ld-zoom="fit"]').first().getAttribute("aria-pressed")).toBe("false");
  }
}

it.skipIf(!executablePath)("opens both interactive examples under a project subpath and from the offline download", async () => {
  // CI exercises its actual Pages artifact, including the offline download.
  const published = process.env.DRAW_CATALOG_TEST_SITE ? resolve(process.env.DRAW_CATALOG_TEST_SITE) : site;
  const errors: string[] = [];
  const mime = { ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };
  const server = createServer((request, response) => {
    const path = /^\/locus-draw\/([\w./-]*)$/.exec(request.url ?? "")?.[1];
    if (path !== undefined && !path.split("/").includes("..")) {
      const file = join(published, path || "index.html");
      if (existsSync(file)) {
        response.writeHead(200, { "Content-Type": mime[extname(file)] ?? "text/plain; charset=utf-8" });
        response.end(readFileSync(file));
        return;
      }
    }
    errors.push(request.url ?? "missing URL");
    response.writeHead(404).end();
  });
  const browser = await chromium.launch({ executablePath });
  try {
    await new Promise<void>((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No address for catalog test");
    const base = `http://127.0.0.1:${address.port}/locus-draw/`;
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(7_000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(/^https?:/, (route) => {
      const url = route.request().url();
      if (url.startsWith(base)) return route.continue();
      errors.push(url);
      return route.abort();
    });
    await page.goto(base);
    await page.locator("#output").selectOption("live");
    expect(await page.locator("#view .card").count()).toBe(3);
    await page.locator('#view a[href="#renderer-html-svg"]').click();
    await exerciseDemos(page);
    await page.goto(base + "#sequence");
    const example = page.locator(".scene-card");
    // Single unified 1:1 interactive HTML diagram with floating popover & click-outside dismissal
    const seqFrame = example.frameLocator("iframe.scene-interactive-frame");
    const seqNode = seqFrame.locator('[data-locus-hit][data-ld-clickable="true"]').first();
    await seqNode.click();
    const seqPopover = seqFrame.locator('.ld-drawer[data-ld-popover="true"]');
    await seqPopover.waitFor({ state: "visible" });
    await seqFrame.locator("svg.ld-svg").click({ position: { x: 6, y: 6 } });
    expect(await seqPopover.isHidden()).toBe(true);
    // Primary prompt-first band visible; raw source/downloads inside collapsed disclosure
    expect(await example.locator(".prompt-area").inputValue()).toContain("Use the locus-draw skill");
    await example.locator(".tech-disclosure > summary").click();
    await example.locator(".source-inline").filter({ hasText: "sequence.interaction" }).waitFor();
    const [source] = await Promise.all([
      page.waitForEvent("download"),
      example.getByRole("link", { name: "Source (.mjs)", exact: true }).click(),
    ]);
    expect(source.suggestedFilename()).toBe("sequence-draw-code.mjs");
    expect(readFileSync(await source.path(), "utf8")).toContain("buildDiagramSpec");
    // Multi-example categories with shared slug (#pyramid: Pyramid vs Quantitative funnel) render distinct 1:1 scenes
    await page.goto(base + "#pyramid");
    const pyramidFrames = page.locator(".scene-card iframe.scene-interactive-frame");
    expect(await pyramidFrames.count()).toBe(2);
    const pyramidSrcs = await pyramidFrames.evaluateAll((els) => els.map((el) => el.getAttribute("src")));
    expect(new Set(pyramidSrcs).size).toBe(2);
    expect(pyramidSrcs[0]).toContain("interactive/scenes/pyramid.html");
    expect(pyramidSrcs[1]).toContain("interactive/scenes/pyramid-funnel.html");
    await page.goto(base + "#pattern-fragment");
    await page.locator(".tech-disclosure > summary").click();
    const [fragment] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download SVG", exact: true }).click(),
    ]);
    expect(fragment.suggestedFilename()).toBe("fragment.svg");
    expect(readFileSync(await fragment.path(), "utf8")).toContain("<svg");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download offline catalog" }).click(),
    ]);
    const file = join(root, "disconnected.html");
    await download.saveAs(file);
    await page.unrouteAll({ behavior: "wait" });
    await page.context().setOffline(true);
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) errors.push(request.url());
    });
    await page.goto(pathToFileURL(file).href + "#renderer-html-svg");
    await exerciseDemos(page);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
    server.close();
  }
});
