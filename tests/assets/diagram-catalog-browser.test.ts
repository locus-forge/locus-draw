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
    // Upfront install hero, sibling switcher, Drafting Studio palette, and accessibility invariants
    expect(await page.locator("#install-hero").isVisible()).toBe(true);
    expect(await page.locator('.switcher a[href="https://locus-forge.github.io/locus-draw-puml/"]').count()).toBe(1);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim().toLowerCase())).toBe("#1b4ea8");
    expect(await page.evaluate(() => {
      const levels = [...document.querySelectorAll("h1,h2,h3,h4")].map((h) => Number(h.tagName[1]));
      for (let i = 1; i < levels.length; i++) if (levels[i] > levels[i - 1] + 1) return false;
      return true;
    })).toBe(true);
    expect(await page.locator(".card-thumb[onclick]").count()).toBe(0);
    expect(await page.locator("#kind-tabs button").count()).toBe(5);
    expect(await page.locator("#back-to-grid").isVisible()).toBe(false);
    expect(await page.locator("#view .card .btn-primary").first().textContent()).toBe("Copy prompt");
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
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("H2");
    expect(await page.locator(".sidebar").isVisible()).toBe(true);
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
    // Prompt-first band is visible by default while raw source/CLI starts collapsed
    expect(await example.locator(".prompt-area").inputValue()).toContain("Use the locus-draw skill");
    expect(await example.locator(".tech-disclosure").evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
    await example.locator(".tech-disclosure > summary").click();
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
    await view.locator(".tech-disclosure > summary").click();
    expect(await view.locator('[download$=".excalidraw"]').count()).toBe(0);

    await page.goto(url + "#pattern-compose");
    await view.getByRole("heading", { name: "One PNG from several JavaScript files" }).first().waitFor();
    await example.locator(".tech-disclosure > summary").click();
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
    await view.locator(".tech-disclosure > summary").click();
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
    await view.locator(".scene-card").last().locator(".tech-disclosure > summary").click();
    expect(await view.locator(".scene-card").last().locator(".command-pre").textContent()).toContain("--funnel");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // Mobile primary and disclosure controls meet 44px touch-target minimum
    const mobileHeights = await page.evaluate(() => {
      const selectors = [
        ".sidebar-head",
        "#search",
        "#family",
        "#output",
        "#toggle-theme",
        "#toggle-install",
        ".tab.compact",
        ".hero-sibling",
        ".scene-card .btn-primary",
        ".scene-card .prompt-check",
        ".scene-card .tech-disclosure > summary",
        ".detail-meta summary",
      ];
      return selectors.map((sel) => {
        const el = document.querySelector(sel);
        return { sel, height: el ? Math.round(el.getBoundingClientRect().height) : 0 };
      });
    });
    for (const item of mobileHeights) expect(item.height, item.sel).toBeGreaterThanOrEqual(44);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
