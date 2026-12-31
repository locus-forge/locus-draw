import { existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { Scene } from "../../src/authoring/scene.js";
import { toHtmlDocument, toHtmlFragment } from "../../src/html/index.js";

const executablePath = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((file) => file && existsSync(file));

function buildAnnotatedArtifact(id = "popover-demo") {
  const scene = new Scene({ target: "t3-html", seed: 42 });
  const apiRect = scene.rect(40, 60, 180, 64, { color: "#1b4ea8" });
  const apiText = scene.text(54, 78, "Reservation API", { size: 15, textRole: "title" });
  scene
    .group([apiRect, apiText])
    .withBindingTarget(apiRect)
    .withSemanticId({ kind: "node", id: "api", title: "Reservation API", role: "primary" });

  const invRect = scene.rect(300, 60, 180, 64, { color: "#4e5563" });
  const invText = scene.text(314, 78, "Inventory", { size: 15, textRole: "title" });
  scene
    .group([invRect, invText])
    .withBindingTarget(invRect)
    .withSemanticId({ kind: "node", id: "inv", title: "Inventory", role: "secondary" });

  scene.arrow([[220, 92], [300, 92]]);

  return scene.renderHtml({
    id,
    title: "Popover Demo",
    details: [
      {
        target: { kind: "node", id: "api" },
        summary: "Orchestrates seat holds and confirmations",
        details: "Validates requests before calling Inventory.",
        sources: ["src/api/reservations.ts:42"],
      },
      {
        target: { kind: "node", id: "inv" },
        summary: "Owns seat lock state",
        details: "Returns a temporary hold token to Reservation API.",
        sources: ["src/inventory/hold.ts:19"],
      },
    ],
  }).artifact;
}

describe("popover layout and click-outside dismissal", () => {
  it("emits popover layout attributes, dialog semantics, and floating CSS", () => {
    const artifact = buildAnnotatedArtifact();
    const html = toHtmlDocument(artifact, { layout: "popover", target: "standalone" });

    expect(html).toContain('data-ld-layout="popover"');
    expect(html).toContain("ld-page-popover");
    expect(html).toContain('role="dialog" aria-modal="false" data-ld-popover="true"');
    expect(html).toContain('.ld-root[data-ld-layout="popover"] .ld-drawer');
    expect(html).toContain('"layout":"popover"');
  });

  it.skipIf(!executablePath)(
    "opens a floating popover on element click and closes on outside click, Escape, and close button",
    async () => {
      const artifact = buildAnnotatedArtifact();
      const html = toHtmlDocument(artifact, { layout: "popover", target: "standalone" });
      const browser = await chromium.launch({ executablePath });
      try {
        const page = await browser.newPage({ viewport: { width: 1024, height: 760 } });
        await page.setContent(html, { waitUntil: "domcontentloaded" });

        const popover = page.locator('.ld-drawer[data-ld-popover="true"]');
        expect(await popover.isHidden()).toBe(true);

        // 1. Click node -> floating popover opens with note & source
        const apiHit = page.locator('[data-locus-hit="node:api"][data-ld-clickable="true"]');
        await apiHit.click();
        await popover.waitFor({ state: "visible" });
        expect(await popover.locator(".ld-drawer-title").textContent()).toBe("Reservation API");
        expect(await popover.locator(".ld-drawer-body").textContent()).toContain("Validates requests");
        expect(await popover.locator(".ld-source-pill").textContent()).toBe("src/api/reservations.ts:42");
        expect(await popover.evaluate((el) => getComputedStyle(el).position)).toBe("absolute");

        // 2. Clicking inside the popover keeps it open
        await popover.locator(".ld-drawer-body").click();
        expect(await popover.isVisible()).toBe(true);

        // 3. Clicking another clickable node switches popover content cleanly
        const invHit = page.locator('[data-locus-hit="node:inv"][data-ld-clickable="true"]');
        await invHit.click();
        expect(await popover.isVisible()).toBe(true);
        expect(await popover.locator(".ld-drawer-title").textContent()).toBe("Inventory");

        // 4. Clicking outside on the page header closes the popover
        await page.locator(".ld-doc-title").click();
        expect(await popover.isHidden()).toBe(true);
        expect(await invHit.evaluate((el) => el.classList.contains("ld-active"))).toBe(false);

        // 5. Re-open and click blank canvas area inside SVG -> closes popover
        await apiHit.click();
        await popover.waitFor({ state: "visible" });
        await page.locator("svg.ld-svg").click({ position: { x: 8, y: 8 } });
        expect(await popover.isHidden()).toBe(true);

        // 6. Re-open and press Escape -> closes popover and restores focus to trigger
        await apiHit.click();
        await popover.waitFor({ state: "visible" });
        await page.keyboard.press("Escape");
        expect(await popover.isHidden()).toBe(true);
        expect(await page.evaluate(() => document.activeElement?.getAttribute("data-locus-hit"))).toBe("node:api");

        // 7. Re-open and click close button -> closes popover and restores focus
        await invHit.click();
        await popover.waitFor({ state: "visible" });
        await popover.locator(".ld-drawer-close").click();
        expect(await popover.isHidden()).toBe(true);
        expect(await page.evaluate(() => document.activeElement?.getAttribute("data-locus-hit"))).toBe("node:inv");
      } finally {
        await browser.close();
      }
    },
  );

  it.skipIf(!executablePath)(
    "closes the first diagram popover when clicking a node in a second popover diagram on the same page",
    async () => {
      const f1 = toHtmlFragment(buildAnnotatedArtifact("first"), { instanceId: "first", layout: "popover", target: "t3" });
      const f2 = toHtmlFragment(buildAnnotatedArtifact("second"), { instanceId: "second", layout: "popover", target: "t3" });
      const browser = await chromium.launch({ executablePath });
      try {
        const page = await browser.newPage({ viewport: { width: 1024, height: 900 } });
        await page.setContent(`<!doctype html><html><body>${f1}${f2}</body></html>`, { waitUntil: "domcontentloaded" });
        const p1 = page.locator('[data-ld-instance="first"] .ld-drawer');
        const p2 = page.locator('[data-ld-instance="second"] .ld-drawer');
        await page.locator('[data-ld-instance="first"] [data-locus-hit="node:api"]').click();
        await p1.waitFor({ state: "visible" });
        await page.locator('[data-ld-instance="second"] [data-locus-hit="node:inv"]').click();
        await p2.waitFor({ state: "visible" });
        expect(await p1.isHidden()).toBe(true);
      } finally {
        await browser.close();
      }
    },
  );
});
