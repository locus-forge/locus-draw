import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { expect, it } from "vitest";
import { generateStandaloneCatalog } from "../../scripts/build-skill-catalog.mjs";

const executablePath = [process.env.CHROMIUM_PATH, chromium.executablePath()]
  .find((file) => file && existsSync(file));

it.skipIf(!executablePath)("browses a single offline catalog with no checkout or network access", async () => {
  const dir = mkdtempSync(join(tmpdir(), "draw-catalog-viewer-"));
  const outputPath = join(dir, "examples.html");
  const browser = await chromium.launch({ executablePath });
  try {
    await generateStandaloneCatalog({ outputPath });
    const context = await browser.newContext({ offline: true, acceptDownloads: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const url = pathToFileURL(outputPath).href;
    page.on("request", (request) => {
      if (!request.url().startsWith(url) && /^(file|https?):/.test(request.url())) errors.push(request.url());
    });
    page.setDefaultTimeout(5_000);
    await page.goto(url);
    const view = page.locator("#view");
    expect(await page.locator("#kind-tabs button").count()).toBe(5);
    expect(await page.locator("#back-to-grid").isVisible()).toBe(false);
    await view.locator(".card-thumb img").evaluateAll(async (images: HTMLImageElement[]) => {
      for (const image of images) image.loading = "eager";
      await Promise.all(images.map((image) => image.decode()));
    });
    expect(await view.locator(".card-thumb > img").evaluateAll((images) =>
      images.filter((image) => image.getBoundingClientRect().bottom > image.parentElement!.getBoundingClientRect().bottom)
        .map((image) => image.getAttribute("alt")),
    )).toEqual([]);
    await page.locator("#search").fill("layout.indentedTree");
    await view.locator('a[href="#file-tree"]').click();
    expect(await view.locator(".scene-card").count()).toBe(1);
    await page.locator("#back-to-grid").click();
    await page.locator("#clear-search").click();
    await page.getByLabel("Output", { exact: true }).selectOption("scene");
    expect(await view.locator('a[href="#file-tree"]').count()).toBe(1);
    expect(await view.locator('a[href="#pattern-minimal-js"]').count()).toBe(0);
    await page.locator("#output").selectOption("html");
    expect(await view.locator('a[href="#pattern-reuse"]').count()).toBe(1);
    expect(await view.locator('a[href="#pattern-minimal-js"]').count()).toBe(1);
    await view.locator('a[href="#sequence"]').click();
    expect(await view.locator(".scene-card").count()).toBe(1);
    await view.locator(".preview-btn").first().click();
    await page.locator("#zoom-image").evaluate((image: HTMLImageElement) => image.decode());
    await page.locator("#zoom-close").click();
    const example = view.locator(".scene-card");
    expect(await example.locator(".source-inline").textContent()).toContain("sequence.interaction");
    const [source] = await Promise.all([
      page.waitForEvent("download"),
      example.getByRole("button", { name: "Source (.mjs)", exact: true }).click(),
    ]);
    expect(source.suggestedFilename()).toBe("sequence-draw-code.mjs");
    expect(readFileSync(await source.path(), "utf8")).toContain("buildDiagramSpec");
    await example.getByRole("button", { name: "Walkthrough", exact: true }).click();
    expect(await page.locator("#viewer-body .guide-prose").textContent()).toContain("Walk through the source");
    const rows = page.locator("#viewer-body table tbody tr");
    expect(await rows.count()).toBeGreaterThan(5);
    expect(await rows.first().locator("th").textContent()).toBe("1");
    expect(await rows.first().locator("td").textContent()).toContain("strict template builder");
    await page.locator("#viewer-close").click();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      view.locator('[download$=".excalidraw"]').first().click(),
    ]);
    const scene = JSON.parse(readFileSync(await download.path(), "utf8"));
    expect(scene.type).toBe("excalidraw");
    expect(scene.elements.length).toBeGreaterThan(0);

    await page.goto(url + "#pattern-minimal-js");
    await view.locator(".detail-head").getByRole("heading", { name: "Shop context in JavaScript", exact: true }).waitFor();
    expect(await view.locator('[download$=".excalidraw"]').count()).toBe(0);

    await page.goto(url + "#pattern-compose");
    await view.getByRole("heading", { name: "One PNG from several JavaScript files" }).first().waitFor();
    for (const file of ["compose.mjs", "folders.mjs", "settings.mjs", "seat.mjs"]) {
      const name = file === "compose.mjs" ? "Source (.mjs)" : file;
      const [moduleFile] = await Promise.all([
        page.waitForEvent("download"),
        example.getByRole("button", { name, exact: true }).click(),
      ]);
      expect(moduleFile.suggestedFilename()).toBe(file);
      const original = readFileSync(join("skills/locus-draw/assets/examples/composition", file), "utf8");
      expect(readFileSync(await moduleFile.path(), "utf8")).toBe(original.replace(/\r\n/g, "\n"));
    }

    await page.goto(url + "#pattern-reuse");
    await view.getByRole("heading", { name: "Place the fragment twice" }).first().waitFor();
    expect(await view.getByText("HTML/SVG compatible").count()).toBe(1);
    const [svg] = await Promise.all([
      page.waitForEvent("download"),
      view.getByRole("link", { name: "Download SVG" }).click(),
    ]);
    expect(svg.suggestedFilename()).toBe("reuse.svg");
    expect(readFileSync(await svg.path(), "utf8")).toContain("<svg");

    await page.goto(url + "#pack-business-pack");
    await view.locator(".icon-gallery img").first().waitFor();
    expect(await view.locator(".icon-gallery img").count()).toBe(64);
    await view.locator(".icon-gallery img").last().evaluate((image: HTMLImageElement) => image.decode());
    await view.getByRole("button", { name: "product-teams (16)" }).click();
    expect(await view.locator(".icon-gallery img").count()).toBe(16);
    await view.getByRole("searchbox").fill("hiring");
    expect(await view.locator(".icon-gallery img").count()).toBe(1);
    const [icon] = await Promise.all([
      page.waitForEvent("download"),
      view.getByRole("link", { name: "Download SVG" }).click(),
    ]);
    expect(icon.suggestedFilename()).toBe("hiring.svg");
    expect(readFileSync(await icon.path(), "utf8")).toContain("<svg");
    await page.goto(url + "#library-football-tactics");
    await view.locator('img[alt="Team Crest"]').waitFor();
    await view.locator('img[alt="Team Crest"]').evaluate((image: HTMLImageElement) => image.decode());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url + "#renderer-html-svg");
    await view.getByRole("heading", { name: "Self-contained HTML/SVG renderer" }).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.goto(url + "#sequence");
    await view.getByRole("heading", { name: "Sequence", exact: true }).waitFor();
    expect(await view.locator(".scene-card:visible").count()).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.goto(url + "#pyramid");
    await view.getByRole("heading", { name: "Quantitative funnel", exact: true }).waitFor();
    expect(await view.locator(".scene-card:visible").count()).toBe(2);
    expect(await view.locator(".scene-card").last().locator(".command-pre").textContent()).toContain("--funnel");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
