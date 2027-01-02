import { existsSync } from "node:fs";
import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Scene } from "../../src/authoring/scene.js";
import { toHtmlDocument, toHtmlFragment } from "../../src/html/index.js";

const executablePath = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((file) => file && existsSync(file));

function buildAnnotatedArtifact(id = "popover-demo", opts: { longDetails?: boolean } = {}) {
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

  const longMarkdown = [
    "Validates requests before calling Inventory. See [API Spec](https://example.com/api-spec).",
    ...Array.from({ length: 18 }, (_, i) => `Paragraph ${i + 1}: Detailed operational note about reservation locking, idempotency keys, retry windows, and audit trails.`),
  ].join("\n\n");

  return scene.renderHtml({
    id,
    title: "Popover Demo",
    details: [
      {
        target: { kind: "node", id: "api" },
        summary: "Orchestrates seat holds and confirmations",
        details: opts.longDetails ? longMarkdown : "Validates requests before calling Inventory.",
        ...(opts.longDetails ? { detailsFormat: "commonmark-v1" as const } : {}),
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
  let sharedBrowser: Browser | null = null;

  beforeAll(async () => {
    if (executablePath) {
      sharedBrowser = await chromium.launch({ executablePath });
    }
  });

  afterAll(async () => {
    await sharedBrowser?.close();
    sharedBrowser = null;
  });

  it("emits popover layout attributes, dialog semantics, drag grip, resize handles, and floating CSS", () => {
    const artifact = buildAnnotatedArtifact();
    const html = toHtmlDocument(artifact, { layout: "popover", target: "standalone" });

    expect(html).toContain('data-ld-layout="popover"');
    expect(html).toContain("ld-page-popover");
    expect(html).toContain('role="dialog" aria-modal="false" data-ld-popover="true"');
    expect(html).toContain('.ld-root[data-ld-layout="popover"] .ld-drawer');
    expect(html).toContain('"layout":"popover"');
    expect(html).toContain('class="ld-popover-grip"');
    for (const dir of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
      expect(html).toContain(`data-ld-resize="${dir}"`);
    }
  });

  it("omits popover grip and resize handles for stacked, split-right, and non-interactive renders", () => {
    const artifact = buildAnnotatedArtifact();
    const stacked = toHtmlDocument(artifact, { layout: "stacked", target: "standalone" });
    const split = toHtmlDocument(artifact, { layout: "split-right", target: "standalone" });
    const staticPopover = toHtmlDocument(artifact, {
      layout: "popover",
      target: "standalone",
      interactive: false,
      initialSelection: "api",
    });

    for (const html of [stacked, split, staticPopover]) {
      expect(html).not.toContain('class="ld-popover-grip"');
      expect(html).not.toContain('data-ld-resize="');
    }
    expect(staticPopover).not.toMatch(/<script(?![^>]*type="application\/json")/);
    expect(staticPopover).toContain('role="dialog" aria-modal="false" data-ld-popover="true"');
  });

  it.skipIf(!executablePath)(
    "opens a floating popover on element click and closes on outside click, Escape, blur, and close button",
    async () => {
      const artifact = buildAnnotatedArtifact();
      const html = toHtmlDocument(artifact, { layout: "popover", target: "standalone" });
      const page = await sharedBrowser!.newPage({ viewport: { width: 1024, height: 760 } });
      try {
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

        // 8. Re-open and dispatch window blur -> closes popover
        await apiHit.click();
        await popover.waitFor({ state: "visible" });
        await page.evaluate(() => window.dispatchEvent(new Event("blur")));
        expect(await popover.isHidden()).toBe(true);
      } finally {
        await page.close();
      }
    },
  );

  it.skipIf(!executablePath)(
    "drags via header grip with viewport clamping, prevents click-through, and preserves scrolling, height max, and links",
    async () => {
      const artifact = buildAnnotatedArtifact("popover-drag", { longDetails: true });
      const html = toHtmlDocument(artifact, { layout: "popover", target: "standalone" });
      const page = await sharedBrowser!.newPage({ viewport: { width: 1024, height: 760 } });
      try {
        await page.setContent(html, { waitUntil: "domcontentloaded" });

        const popover = page.locator('.ld-drawer[data-ld-popover="true"]');
        const grip = popover.locator(".ld-popover-grip");
        const body = popover.locator(".ld-drawer-body");
        const apiHit = page.locator('[data-locus-hit="node:api"][data-ld-clickable="true"]');

        await apiHit.click();
        await popover.waitFor({ state: "visible" });
        expect(await grip.isVisible()).toBe(true);

        // Default max-height (420px) is preserved and body scrolls internally
        const initialBox = (await popover.boundingBox())!;
        expect(initialBox.height).toBeLessThanOrEqual(421);
        const scrollInfo = await body.evaluate((el) => ({
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        }));
        expect(scrollInfo.scrollHeight).toBeGreaterThan(scrollInfo.clientHeight);

        // Scrolling and clicking/focusing links inside content work without starting a drag
        await body.evaluate((el) => { el.scrollTop = 90; });
        expect(await body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

        const bodyBox = (await body.boundingBox())!;
        await page.mouse.move(bodyBox.x + 24, bodyBox.y + 24);
        await page.mouse.down();
        await page.mouse.move(bodyBox.x + 120, bodyBox.y + 90, { steps: 5 });
        await page.mouse.up();
        const afterBodyDrag = (await popover.boundingBox())!;
        expect(Math.abs(afterBodyDrag.x - initialBox.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(afterBodyDrag.y - initialBox.y)).toBeLessThanOrEqual(1);

        await body.evaluate((el) => { el.scrollTop = 0; });
        const link = body.locator('a[href="https://example.com/api-spec"]');
        await link.focus();
        expect(await link.evaluate((el) => document.activeElement === el)).toBe(true);
        const linkClicked = await link.evaluate((el) => {
          let seen = false;
          el.addEventListener("click", (ev) => {
            ev.preventDefault();
            seen = true;
          }, { once: true });
          (el as HTMLElement).click();
          return seen;
        });
        expect(linkClicked).toBe(true);
        expect(await popover.isVisible()).toBe(true);

        // Drag via grip to a new position
        const gripBox = (await grip.boundingBox())!;
        const startX = gripBox.x + gripBox.width / 2;
        const startY = gripBox.y + gripBox.height / 2;
        await page.mouse.move(startX, startY);
        await page.mouse.down();
        await page.mouse.move(startX + 180, startY + 95, { steps: 8 });
        await page.mouse.up();

        expect(await popover.isVisible()).toBe(true);
        const movedBox = (await popover.boundingBox())!;
        expect(movedBox.x).toBeGreaterThan(initialBox.x + 140);
        expect(movedBox.y).toBeGreaterThan(initialBox.y + 60);

        // Drag far beyond bottom-right viewport edge -> stays clamped inside viewport,
        // and releasing outside the clamped popover does not click through or close it
        let outsideClicks = 0;
        await page.exposeFunction("__ldRecordOutsideClick", () => { outsideClicks += 1; });
        await page.evaluate(() => {
          document.querySelector(".ld-doc-title")?.addEventListener("click", () => {
            (window as unknown as { __ldRecordOutsideClick: () => void }).__ldRecordOutsideClick();
          });
        });
        const gripBox2 = (await grip.boundingBox())!;
        await page.mouse.move(gripBox2.x + gripBox2.width / 2, gripBox2.y + gripBox2.height / 2);
        await page.mouse.down();
        await page.mouse.move(1400, 1200, { steps: 8 });
        await page.mouse.up();

        expect(await popover.isVisible()).toBe(true);
        const clampedBR = (await popover.boundingBox())!;
        expect(clampedBR.x + clampedBR.width).toBeLessThanOrEqual(1024 - 7);
        expect(clampedBR.y + clampedBR.height).toBeLessThanOrEqual(760 - 7);

        // Drag far past top-left -> stays clamped inside viewport and does not click through
        const gripBox3 = (await grip.boundingBox())!;
        await page.mouse.move(gripBox3.x + gripBox3.width / 2, gripBox3.y + gripBox3.height / 2);
        await page.mouse.down();
        await page.mouse.move(-100, -100, { steps: 8 });
        await page.mouse.up();

        expect(await popover.isVisible()).toBe(true);
        expect(outsideClicks).toBe(0);
        const clampedTL = (await popover.boundingBox())!;
        expect(clampedTL.x).toBeGreaterThanOrEqual(7);
        expect(clampedTL.y).toBeGreaterThanOrEqual(7);

        // Genuine outside click on an uncovered area immediately after dragging still closes the popover
        await page.mouse.click(900, 30);
        expect(await popover.isHidden()).toBe(true);
      } finally {
        await page.close();
      }
    },
  );

  it.skipIf(!executablePath)(
    "supports edge and corner resizing with safe viewport clamping, narrowed viewport clamping, and retained chosen width across selections",
    async () => {
      const artifact = buildAnnotatedArtifact("popover-resize", { longDetails: true });
      const html = toHtmlDocument(artifact, { layout: "popover", target: "standalone" });
      const page = await sharedBrowser!.newPage({ viewport: { width: 1024, height: 760 } });
      try {
        await page.setContent(html, { waitUntil: "domcontentloaded" });

        const popover = page.locator('.ld-drawer[data-ld-popover="true"]');
        const apiHit = page.locator('[data-locus-hit="node:api"][data-ld-clickable="true"]');
        const invHit = page.locator('[data-locus-hit="node:inv"][data-ld-clickable="true"]');

        await apiHit.click();
        await popover.waitFor({ state: "visible" });
        const startBox = (await popover.boundingBox())!;

        // 1. Right-edge ("e") resize widens popover
        const eHandle = popover.locator('[data-ld-resize="e"]');
        const eBox = (await eHandle.boundingBox())!;
        await page.mouse.move(eBox.x + eBox.width / 2, eBox.y + eBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(eBox.x + eBox.width / 2 + 160, eBox.y + eBox.height / 2, { steps: 6 });
        await page.mouse.up();

        expect(await popover.isVisible()).toBe(true);
        const afterEast = (await popover.boundingBox())!;
        expect(afterEast.width).toBeGreaterThan(startBox.width + 130);
        const chosenWidth = afterEast.width;

        // 2. Corner ("se") resize changes both width and height and clamps to viewport
        const seHandle = popover.locator('[data-ld-resize="se"]');
        const seBox = (await seHandle.boundingBox())!;
        await page.mouse.move(seBox.x + seBox.width / 2, seBox.y + seBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(1400, 1100, { steps: 8 });
        await page.mouse.up();

        expect(await popover.isVisible()).toBe(true);
        const clampedSE = (await popover.boundingBox())!;
        expect(clampedSE.x + clampedSE.width).toBeLessThanOrEqual(1024 - 7);
        expect(clampedSE.y + clampedSE.height).toBeLessThanOrEqual(760 - 7);
        expect(clampedSE.height).toBeGreaterThan(startBox.height + 40);

        // 3. Left-edge ("w") resize narrows from the left while anchoring right edge,
        // and sets an explicit chosen width (~520px) for retention testing
        const wHandle = popover.locator('[data-ld-resize="w"]');
        const wBox = (await wHandle.boundingBox())!;
        const targetDelta = clampedSE.width - 520;
        await page.mouse.move(wBox.x + wBox.width / 2, wBox.y + wBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(wBox.x + wBox.width / 2 + targetDelta, wBox.y + wBox.height / 2, { steps: 6 });
        await page.mouse.up();

        const afterWest = (await popover.boundingBox())!;
        expect(Math.abs((afterWest.x + afterWest.width) - (clampedSE.x + clampedSE.width))).toBeLessThanOrEqual(2);
        expect(Math.abs(afterWest.width - 520)).toBeLessThanOrEqual(6);
        const retainedWidth = afterWest.width;

        // 4. Switching selection retains chosen width and resets height back within default 420px max
        await invHit.click();
        expect(await popover.isVisible()).toBe(true);
        expect(await popover.locator(".ld-drawer-title").textContent()).toBe("Inventory");
        const invBox = (await popover.boundingBox())!;
        expect(Math.abs(invBox.width - retainedWidth)).toBeLessThanOrEqual(2);
        expect(invBox.height).toBeLessThanOrEqual(421);

        // Switching back to long-content node still keeps chosen width and respects 420px max height
        await apiHit.click();
        const apiBox2 = (await popover.boundingBox())!;
        expect(Math.abs(apiBox2.width - retainedWidth)).toBeLessThanOrEqual(2);
        expect(apiBox2.height).toBeLessThanOrEqual(421);

        // 5. Narrowing viewport safely clamps popover inside the narrowed width without overflow
        await page.setViewportSize({ width: 400, height: 640 });
        await page.waitForTimeout(60);
        const narrowBox = (await popover.boundingBox())!;
        expect(narrowBox.x).toBeGreaterThanOrEqual(7);
        expect(narrowBox.x + narrowBox.width).toBeLessThanOrEqual(400 - 7);
        expect(narrowBox.width).toBeLessThanOrEqual(400 - 14);

        // Switching selection while narrowed stays safely clamped
        await invHit.click();
        const narrowInvBox = (await popover.boundingBox())!;
        expect(narrowInvBox.x).toBeGreaterThanOrEqual(7);
        expect(narrowInvBox.x + narrowInvBox.width).toBeLessThanOrEqual(400 - 7);

        // 6. Widening viewport back restores the retained chosen width
        await page.setViewportSize({ width: 1024, height: 760 });
        await page.waitForTimeout(60);
        const restoredBox = (await popover.boundingBox())!;
        expect(Math.abs(restoredBox.width - retainedWidth)).toBeLessThanOrEqual(2);
        expect(chosenWidth).toBeGreaterThan(startBox.width);

        // 7. Top-left ("nw") corner resize clamps safely at top-left viewport bounds while anchoring bottom-right
        const beforeNW = (await popover.boundingBox())!;
        const nwHandle = popover.locator('[data-ld-resize="nw"]');
        const nwBox = (await nwHandle.boundingBox())!;
        await page.mouse.move(nwBox.x + nwBox.width / 2, nwBox.y + nwBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(-80, -80, { steps: 6 });
        await page.mouse.up();

        expect(await popover.isVisible()).toBe(true);
        const afterNW = (await popover.boundingBox())!;
        expect(afterNW.x).toBeGreaterThanOrEqual(7);
        expect(afterNW.y).toBeGreaterThanOrEqual(7);
        expect(Math.abs((afterNW.x + afterNW.width) - (beforeNW.x + beforeNW.width))).toBeLessThanOrEqual(2);
        expect(Math.abs((afterNW.y + afterNW.height) - (beforeNW.y + beforeNW.height))).toBeLessThanOrEqual(2);
      } finally {
        await page.close();
      }
    },
  );

  it.skipIf(!executablePath)(
    "keeps non-interactive popover static without grab cursor or drag movement",
    async () => {
      const artifact = buildAnnotatedArtifact("popover-static");
      const html = toHtmlDocument(artifact, {
        layout: "popover",
        target: "standalone",
        interactive: false,
        initialSelection: "api",
      });
      const page = await sharedBrowser!.newPage({ viewport: { width: 1024, height: 760 } });
      try {
        await page.setContent(html, { waitUntil: "domcontentloaded" });
        const popover = page.locator('.ld-drawer[data-ld-popover="true"]');
        await popover.waitFor({ state: "visible" });
        const header = popover.locator(".ld-drawer-header");
        expect(await header.evaluate((el) => getComputedStyle(el).cursor)).not.toBe("grab");

        const before = (await popover.boundingBox())!;
        const headerBox = (await header.boundingBox())!;
        await page.mouse.move(headerBox.x + 20, headerBox.y + headerBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(headerBox.x + 160, headerBox.y + 80, { steps: 5 });
        await page.mouse.up();
        const after = (await popover.boundingBox())!;
        expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
      } finally {
        await page.close();
      }
    },
  );

  it.skipIf(!executablePath)(
    "closes the first diagram popover when clicking a node in a second popover diagram on the same page",
    async () => {
      const f1 = toHtmlFragment(buildAnnotatedArtifact("first"), { instanceId: "first", layout: "popover", target: "t3" });
      const f2 = toHtmlFragment(buildAnnotatedArtifact("second"), { instanceId: "second", layout: "popover", target: "t3" });
      const page = await sharedBrowser!.newPage({ viewport: { width: 1024, height: 900 } });
      try {
        await page.setContent(`<!doctype html><html><body>${f1}${f2}</body></html>`, { waitUntil: "domcontentloaded" });
        const p1 = page.locator('[data-ld-instance="first"] .ld-drawer');
        const p2 = page.locator('[data-ld-instance="second"] .ld-drawer');
        await page.locator('[data-ld-instance="first"] [data-locus-hit="node:api"]').click();
        await p1.waitFor({ state: "visible" });
        await page.locator('[data-ld-instance="second"] [data-locus-hit="node:inv"]').click();
        await p2.waitFor({ state: "visible" });
        expect(await p1.isHidden()).toBe(true);
      } finally {
        await page.close();
      }
    },
  );
});
