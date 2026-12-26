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
    expect(await view.locator(".route-card").count()).toBe(1);
    await page.locator("#back-to-grid").click();
    await page.locator("#clear-search").click();
    await page.locator("#route").selectOption("both");
    expect(await view.locator('a[href="#file-tree"]').count()).toBe(0);
    await view.locator('a[href="#sequence"]').click();
    expect(await view.locator(".route-card").count()).toBe(2);
    await view.locator(".preview-btn").first().click();
    await page.locator("#zoom-image").evaluate((image: HTMLImageElement) => image.decode());
    await page.locator("#zoom-close").click();
    const transfer = view.locator('[data-route="draw"]');
    expect(await transfer.locator(".source-inline").textContent()).toContain("@startuml");
    await transfer.getByRole("button", { name: "Walkthrough", exact: true }).click();
    expect(await page.locator("#viewer-body .guide-prose").textContent()).toContain("Walk through the source");
    await page.locator("#viewer-close").click();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      view.locator('[download$=".excalidraw"]').first().click(),
    ]);
    const scene = JSON.parse(readFileSync(await download.path(), "utf8"));
    expect(scene.type).toBe("excalidraw");
    expect(scene.elements.length).toBeGreaterThan(0);

    await page.goto(url + "#pattern-minimal");
    await view.locator(".detail-head").getByRole("heading", { name: "Shop context in PlantUML", exact: true }).waitFor();
    expect(await view.locator('[download$=".excalidraw"]').count()).toBe(0);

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
    await view.getByRole("button", { name: "JavaScript", exact: true }).click();
    expect(await view.locator(".route-card:visible").count()).toBe(1);
    expect(await view.locator(".route-card:visible").getAttribute("data-route")).toBe("js");
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
