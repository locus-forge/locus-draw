import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { Scene } from "../../src/authoring/scene.js";
import { toHtmlDocument, toHtmlFragment, type HtmlDiagramArtifact } from "../../src/html/index.js";

const executablePath = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((file) => file && existsSync(file));

function buildZoomArtifact(id = "zoom-demo", width = 1200, height = 600): HtmlDiagramArtifact {
  const scene = new Scene({ target: "t3-html", seed: 17 });
  const frame = scene.rect(0, 0, width, height, { color: "#4e5563" });
  const leftBox = scene.rect(60, 80, 220, 80, { color: "#1b4ea8" });
  const leftText = scene.text(80, 108, "Ingress", { size: 16, textRole: "title" });
  scene
    .group([leftBox, leftText])
    .withBindingTarget(leftBox)
    .withSemanticId({ kind: "node", id: "ingress", title: "Ingress", role: "default" });

  const rightBox = scene.rect(width - 300, height - 180, 220, 80, { color: "#15803d" });
  const rightText = scene.text(width - 280, height - 152, "Storage", { size: 16, textRole: "title" });
  scene
    .group([rightBox, rightText])
    .withBindingTarget(rightBox)
    .withSemanticId({ kind: "node", id: "storage", title: "Storage", role: "added" });

  scene.arrow([[280, 120], [width - 300, height - 140]]);
  void frame;

  return scene.renderHtml({
    id,
    title: `Diagram ${id}`,
    details: [
      {
        target: { kind: "node", id: "ingress" },
        summary: "Entry gateway",
        details: "Handles incoming requests.",
      },
      {
        target: { kind: "node", id: "storage" },
        summary: "Persistent store",
        details: "Stores durable state.",
      },
    ],
  }).artifact;
}

async function withHtmlServer(
  routes: Record<string, string>,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server: Server = createServer((req, res) => {
    const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    const html = routes[pathname];
    if (!html) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

describe("smooth cursor-anchored zoom, live readout, keyboard shortcuts, and persistence", () => {
  it("renders live zoom percent button across layouts and omits all zoom controls when zoom is false", () => {
    const artifact = buildZoomArtifact("markup-check");
    for (const layout of ["stacked", "split-right", "popover"] as const) {
      const html = toHtmlDocument(artifact, { layout, target: "standalone" });
      expect(html).toContain('class="ld-tb-btn ld-tb-round ld-tb-zoom-pct"');
      expect(html).toContain('data-ld-zoom="reset"');
      expect(html).toContain(">100%</button>");
      expect(html).toContain('data-ld-zoom="in"');
      expect(html).toContain('data-ld-zoom="out"');
      expect(html).toContain('data-ld-zoom="fit"');
      expect(html).toContain('data-ld-zoom="actual"');
    }

    const noZoom = toHtmlDocument(artifact, { zoom: false, target: "standalone" });
    expect(noZoom.match(/<button[^>]*data-ld-zoom=/g) ?? []).toHaveLength(0);
    expect(noZoom).not.toContain('class="ld-tb-zoom"');
    expect(noZoom).not.toContain('class="ld-tb-btn ld-tb-round ld-tb-zoom-pct"');
    expect(noZoom).toContain("data-ld-theme-toggle");
  });

  it.skipIf(!executablePath)(
    "anchors wheel zoom at the cursor with proportional exponential scaling for ctrlKey, metaKey, and altKey",
    async () => {
      const html = toHtmlDocument(buildZoomArtifact("anchor-demo"), { target: "standalone" });
      const browser = await chromium.launch({ executablePath });
      try {
        const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
        await page.setContent(html, { waitUntil: "domcontentloaded" });

        const stage = page.locator(".ld-stage");
        const svg = page.locator("svg.ld-svg");
        const pctBtn = page.locator('[data-ld-zoom="reset"]');

        expect(await pctBtn.textContent()).toBe("100%");

        // Plain wheel without modifier must NOT preventDefault and must NOT zoom
        const plainResult = await stage.evaluate((el) => {
          const ev = new WheelEvent("wheel", {
            deltaY: -120,
            clientX: 300,
            clientY: 200,
            bubbles: true,
            cancelable: true,
          });
          el.dispatchEvent(ev);
          return {
            defaultPrevented: ev.defaultPrevented,
            viewBox: el.querySelector("svg.ld-svg")!.getAttribute("viewBox"),
          };
        });
        expect(plainResult.defaultPrevented).toBe(false);
        expect(await pctBtn.textContent()).toBe("100%");

        // Helper to map viewport (clientX, clientY) to SVG user-space point via real browser CTM
        const svgPointAt = async (clientX: number, clientY: number) =>
          svg.evaluate(
            (el, pt) => {
              const svgEl = el as SVGSVGElement;
              const ctm = svgEl.getScreenCTM()!.inverse();
              const domPt = new DOMPoint(pt.x, pt.y).matrixTransform(ctm);
              const vb = (svgEl.getAttribute("viewBox") || "").split(/\s+/).map(Number);
              return { x: domPt.x, y: domPt.y, vb };
            },
            { x: clientX, y: clientY },
          );

        const rect = (await svg.boundingBox())!;
        // Off-center cursor at upper-right quadrant (78% across, 24% down)
        const cursor1 = {
          x: rect.x + rect.width * 0.78,
          y: rect.y + rect.height * 0.24,
        };
        const before1 = await svgPointAt(cursor1.x, cursor1.y);

        // Trackpad pinch / ctrlKey wheel must be non-passive (preventDefault works) and anchor at cursor1
        const ctrlPrevented = await stage.evaluate(
          (el, pt) => {
            const ev = new WheelEvent("wheel", {
              deltaY: -200,
              ctrlKey: true,
              clientX: pt.x,
              clientY: pt.y,
              bubbles: true,
              cancelable: true,
            });
            el.dispatchEvent(ev);
            return ev.defaultPrevented;
          },
          cursor1,
        );
        expect(ctrlPrevented).toBe(true);

        const after1 = await svgPointAt(cursor1.x, cursor1.y);
        expect(after1.vb[2]).toBeCloseTo(before1.vb[2] / Math.exp(200 * 0.0025), 0);
        // The SVG point directly under cursor1 remains pinned (sub-unit accuracy)
        expect(Math.abs(after1.x - before1.x)).toBeLessThan(1.5);
        expect(Math.abs(after1.y - before1.y)).toBeLessThan(1.5);
        // Confirm it shifted off-center (not center-anchored)
        const centerX = before1.vb[0] + (before1.vb[2] - after1.vb[2]) / 2;
        expect(after1.vb[0]).toBeGreaterThan(centerX + 40);
        expect(await pctBtn.textContent()).toBe(`${Math.round(Math.exp(200 * 0.0025) * 100)}%`);

        // Second cursor-anchored wheel at lower-left quadrant (22% across, 76% down) using metaKey
        const cursor2 = {
          x: rect.x + rect.width * 0.22,
          y: rect.y + rect.height * 0.76,
        };
        const before2 = await svgPointAt(cursor2.x, cursor2.y);
        const metaPrevented = await stage.evaluate(
          (el, pt) => {
            const ev = new WheelEvent("wheel", {
              deltaY: -100,
              metaKey: true,
              clientX: pt.x,
              clientY: pt.y,
              bubbles: true,
              cancelable: true,
            });
            el.dispatchEvent(ev);
            return ev.defaultPrevented;
          },
          cursor2,
        );
        expect(metaPrevented).toBe(true);
        const after2 = await svgPointAt(cursor2.x, cursor2.y);
        expect(Math.abs(after2.x - before2.x)).toBeLessThan(1.5);
        expect(Math.abs(after2.y - before2.y)).toBeLessThan(1.5);

        // Reset by clicking the live percent button
        await pctBtn.click();
        expect(await pctBtn.textContent()).toBe("100%");
        expect(await page.locator('[data-ld-zoom="fit"]').getAttribute("aria-pressed")).toBe("true");
        const afterReset = await svgPointAt(cursor1.x, cursor1.y);
        expect(afterReset.vb[2]).toBeCloseTo(before1.vb[2], 1);

        // Exponential proportionality with altKey: two -60 ticks equal one -120 tick, and +120 returns to 100%
        const altPrevented = await stage.evaluate(
          (el, pt) => {
            const e1 = new WheelEvent("wheel", {
              deltaY: -60,
              altKey: true,
              clientX: pt.x,
              clientY: pt.y,
              bubbles: true,
              cancelable: true,
            });
            const e2 = new WheelEvent("wheel", {
              deltaY: -60,
              altKey: true,
              clientX: pt.x,
              clientY: pt.y,
              bubbles: true,
              cancelable: true,
            });
            el.dispatchEvent(e1);
            el.dispatchEvent(e2);
            return e1.defaultPrevented && e2.defaultPrevented;
          },
          cursor1,
        );
        expect(altPrevented).toBe(true);
        const afterTwoHalves = await svgPointAt(cursor1.x, cursor1.y);
        expect(afterTwoHalves.vb[2]).toBeCloseTo(before1.vb[2] / Math.exp(120 * 0.0025), 0);
        expect(await pctBtn.textContent()).toBe(`${Math.round(Math.exp(120 * 0.0025) * 100)}%`);

        // Reversing by +120 returns cleanly to 100% Fit
        await stage.evaluate(
          (el, pt) => {
            el.dispatchEvent(
              new WheelEvent("wheel", {
                deltaY: 120,
                altKey: true,
                clientX: pt.x,
                clientY: pt.y,
                bubbles: true,
                cancelable: true,
              }),
            );
          },
          cursor1,
        );
        expect(await pctBtn.textContent()).toBe("100%");
        expect(await stage.getAttribute("data-ld-zoomed")).toBe("false");
      } finally {
        await browser.close();
      }
    },
  );

  it.skipIf(!executablePath)(
    "updates live readout and scopes + - 0 keyboard shortcuts to the active viewer while ignoring inputs",
    async () => {
      const f1 = toHtmlFragment(buildZoomArtifact("first"), {
        instanceId: "first",
        layout: "split-right",
        target: "t3",
      });
      const f2 = toHtmlFragment(buildZoomArtifact("second"), {
        instanceId: "second",
        layout: "popover",
        target: "t3",
      });
      const pageHtml = `<!doctype html><html><body>
        <input id="host-input" type="text" />
        <textarea id="host-textarea"></textarea>
        <div id="host-editable" contenteditable="true"></div>
        ${f1}
        ${f2}
      </body></html>`;

      const browser = await chromium.launch({ executablePath });
      try {
        const page = await browser.newPage({ viewport: { width: 1100, height: 1200 } });
        await page.setContent(pageHtml, { waitUntil: "domcontentloaded" });

        const firstRoot = page.locator('[data-ld-instance="first"]');
        const secondRoot = page.locator('[data-ld-instance="second"]');
        const firstPct = firstRoot.locator('[data-ld-zoom="reset"]');
        const secondPct = secondRoot.locator('[data-ld-zoom="reset"]');

        expect(await firstPct.textContent()).toBe("100%");
        expect(await secondPct.textContent()).toBe("100%");

        // Activate first viewer by clicking its stage, then press + and =
        await firstRoot.locator(".ld-stage").click({ position: { x: 200, y: 120 } });
        await page.keyboard.press("+");
        expect(await firstPct.textContent()).toBe("125%");
        expect(await secondPct.textContent()).toBe("100%");

        await page.keyboard.press("=");
        expect(await firstPct.textContent()).toBe("156%");
        expect(await secondPct.textContent()).toBe("100%");

        // Switch active viewer to second via click, press + twice and - once
        await secondRoot.locator(".ld-stage").click({ position: { x: 200, y: 120 } });
        await page.keyboard.press("+");
        await page.keyboard.press("+");
        expect(await secondPct.textContent()).toBe("156%");
        expect(await firstPct.textContent()).toBe("156%");

        await page.keyboard.press("-");
        expect(await secondPct.textContent()).toBe("125%");
        expect(await firstPct.textContent()).toBe("156%");

        // Typing +-0= in split-right search input must NOT change zoom of either viewer
        const searchInput = firstRoot.locator(".ld-search-input");
        await searchInput.click();
        await page.keyboard.type("+-0=");
        expect(await searchInput.inputValue()).toBe("+-0=");
        expect(await firstPct.textContent()).toBe("156%");
        expect(await secondPct.textContent()).toBe("125%");

        // Typing +-0= in host <input>, <textarea>, and contenteditable must NOT change zoom
        for (const selector of ["#host-input", "#host-textarea", "#host-editable"]) {
          await page.locator(selector).click();
          await page.keyboard.type("+-0=");
          expect(await firstPct.textContent()).toBe("156%");
          expect(await secondPct.textContent()).toBe("125%");
        }

        // Focus a control inside first viewer and press 0 -> resets ONLY first viewer
        await firstRoot.locator('[data-ld-zoom="in"]').focus();
        await page.keyboard.press("0");
        expect(await firstPct.textContent()).toBe("100%");
        expect(await firstRoot.locator('[data-ld-zoom="fit"]').getAttribute("aria-pressed")).toBe("true");
        expect(await secondPct.textContent()).toBe("125%");

        // Clicking live percent button in second resets second to 100%
        await secondPct.click();
        expect(await secondPct.textContent()).toBe("100%");
      } finally {
        await browser.close();
      }
    },
  );

  it.skipIf(!executablePath)(
    "persists zoom per diagram across reloads without contaminating siblings or sibling pages",
    async () => {
      const fAlpha = toHtmlFragment(buildZoomArtifact("alpha"), { instanceId: "alpha", target: "t3" });
      const fBeta = toHtmlFragment(buildZoomArtifact("beta"), { instanceId: "beta", target: "t3" });
      const siblingHtml = `<!doctype html><html><body>${fAlpha}${fBeta}</body></html>`;

      const multiArtifact = buildZoomArtifact("multi");
      multiArtifact.pages.push({ ...multiArtifact.pages[0], id: "page-two" });
      const multiHtml = toHtmlDocument(multiArtifact, { instanceId: "multi", target: "standalone" });

      await withHtmlServer(
        {
          "/siblings": siblingHtml,
          "/multi": multiHtml,
        },
        async (baseUrl) => {
          const browser = await chromium.launch({ executablePath });
          try {
            const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
            await page.goto(`${baseUrl}/siblings`, { waitUntil: "domcontentloaded" });

            const alphaSvg = page.locator('[data-ld-instance="alpha"] svg.ld-svg');
            const alphaStage = page.locator('[data-ld-instance="alpha"] .ld-stage');
            const alphaPct = page.locator('[data-ld-instance="alpha"] [data-ld-zoom="reset"]');
            const betaSvg = page.locator('[data-ld-instance="beta"] svg.ld-svg');
            const betaPct = page.locator('[data-ld-instance="beta"] [data-ld-zoom="reset"]');
            const betaActual = page.locator('[data-ld-instance="beta"] [data-ld-zoom="actual"]');

            const parseVb = async (loc: typeof alphaSvg) =>
              (await loc.getAttribute("viewBox"))!.split(/\s+/).map(Number);

            const alphaOrigVb = await parseVb(alphaSvg);
            const betaOrigVb = await parseVb(betaSvg);
            const alphaRect = (await alphaSvg.boundingBox())!;

            // Cursor-anchored wheel zoom on alpha, leave beta at Fit
            await alphaStage.evaluate(
              (el, pt) => {
                el.dispatchEvent(
                  new WheelEvent("wheel", {
                    deltaY: -220,
                    ctrlKey: true,
                    clientX: pt.x,
                    clientY: pt.y,
                    bubbles: true,
                    cancelable: true,
                  }),
                );
              },
              { x: alphaRect.x + alphaRect.width * 0.72, y: alphaRect.y + alphaRect.height * 0.3 },
            );

            const alphaZoomedVb = await parseVb(alphaSvg);
            const alphaZoomedPct = await alphaPct.textContent();
            expect(alphaZoomedPct).not.toBe("100%");
            expect(await betaPct.textContent()).toBe("100%");

            // Reload page: alpha restores exact zoomed camera; beta stays untouched at 100%
            await page.reload({ waitUntil: "domcontentloaded" });
            const alphaReloadedVb = await parseVb(alphaSvg);
            for (let i = 0; i < 4; i += 1) {
              expect(alphaReloadedVb[i]).toBeCloseTo(alphaZoomedVb[i], 1);
            }
            expect(await alphaPct.textContent()).toBe(alphaZoomedPct);
            expect(await alphaStage.getAttribute("data-ld-zoomed")).toBe("true");
            expect(await parseVb(betaSvg)).toEqual(betaOrigVb);
            expect(await betaPct.textContent()).toBe("100%");

            // Switch beta to 1:1 (actual) and reset alpha to Fit, then reload
            await betaActual.click();
            const betaActualVb = await parseVb(betaSvg);
            const betaActualPct = await betaPct.textContent();
            expect(await betaActual.getAttribute("aria-pressed")).toBe("true");
            await alphaPct.click();
            expect(await alphaPct.textContent()).toBe("100%");

            await page.reload({ waitUntil: "domcontentloaded" });
            expect(await alphaPct.textContent()).toBe("100%");
            expect(await alphaStage.getAttribute("data-ld-zoomed")).not.toBe("true");
            expect(await parseVb(alphaSvg)).toEqual(alphaOrigVb);
            expect(await betaActual.getAttribute("aria-pressed")).toBe("true");
            expect(await betaPct.textContent()).toBe(betaActualPct);
            const betaReloadedVb = await parseVb(betaSvg);
            for (let i = 0; i < 4; i += 1) {
              expect(betaReloadedVb[i]).toBeCloseTo(betaActualVb[i], 1);
            }

            // Multi-page document: zooming page 0 persists without contaminating page 1
            await page.goto(`${baseUrl}/multi`, { waitUntil: "domcontentloaded" });
            const p0 = page.locator('[data-ld-page-index="0"]');
            const p1 = page.locator('[data-ld-page-index="1"]');
            await p0.locator('[data-ld-zoom="in"]').click();
            await p0.locator('[data-ld-zoom="in"]').click();
            expect(await p0.locator('[data-ld-zoom="reset"]').textContent()).toBe("156%");
            expect(await p1.locator('[data-ld-zoom="reset"]').textContent()).toBe("100%");

            await page.reload({ waitUntil: "domcontentloaded" });
            expect(await p0.locator('[data-ld-zoom="reset"]').textContent()).toBe("156%");
            expect(await p1.locator('[data-ld-zoom="reset"]').textContent()).toBe("100%");
          } finally {
            await browser.close();
          }
        },
      );
    },
  );

  it.skipIf(!executablePath)(
    "guards unavailable or throwing localStorage without runtime errors",
    async () => {
      const html = toHtmlDocument(buildZoomArtifact("no-storage"), { target: "standalone" });

      await withHtmlServer({ "/demo": html }, async (baseUrl) => {
        const browser = await chromium.launch({ executablePath });
        try {
          // Case 1: Accessing window.localStorage itself throws SecurityError
          const ctx1 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
          await ctx1.addInitScript(() => {
            Object.defineProperty(window, "localStorage", {
              configurable: true,
              get() {
                throw new DOMException("Storage disabled", "SecurityError");
              },
            });
          });
          const page1 = await ctx1.newPage();
          const errors1: string[] = [];
          page1.on("pageerror", (err) => errors1.push(String(err)));
          await page1.goto(`${baseUrl}/demo`, { waitUntil: "domcontentloaded" });

          const pct1 = page1.locator('[data-ld-zoom="reset"]');
          await page1.locator('[data-ld-zoom="in"]').click();
          expect(await pct1.textContent()).toBe("125%");
          await page1.keyboard.press("+");
          expect(await pct1.textContent()).toBe("156%");
          await page1.locator(".ld-stage").evaluate((el) => {
            el.dispatchEvent(
              new WheelEvent("wheel", {
                deltaY: -100,
                ctrlKey: true,
                clientX: 400,
                clientY: 250,
                bubbles: true,
                cancelable: true,
              }),
            );
          });
          expect(Number((await pct1.textContent())!.replace("%", ""))).toBeGreaterThan(156);
          await pct1.click();
          expect(await pct1.textContent()).toBe("100%");
          expect(errors1).toEqual([]);
          await ctx1.close();

          // Case 2: Corrupted persisted JSON + QuotaExceededError on setItem/removeItem
          const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
          await ctx2.addInitScript(() => {
            const broken = {
              getItem: () => "{corrupted-json",
              setItem: () => {
                throw new DOMException("Quota exceeded", "QuotaExceededError");
              },
              removeItem: () => {
                throw new DOMException("Blocked", "SecurityError");
              },
            };
            Object.defineProperty(window, "localStorage", {
              configurable: true,
              get: () => broken,
            });
          });
          const page2 = await ctx2.newPage();
          const errors2: string[] = [];
          page2.on("pageerror", (err) => errors2.push(String(err)));
          await page2.goto(`${baseUrl}/demo`, { waitUntil: "domcontentloaded" });

          const pct2 = page2.locator('[data-ld-zoom="reset"]');
          expect(await pct2.textContent()).toBe("100%");
          await page2.keyboard.press("+");
          expect(await pct2.textContent()).toBe("125%");
          await page2.keyboard.press("0");
          expect(await pct2.textContent()).toBe("100%");
          expect(errors2).toEqual([]);
          await ctx2.close();
        } finally {
          await browser.close();
        }
      });
    },
  );

  it.skipIf(!executablePath)(
    "disables wheel zoom, keyboard shortcuts, and storage restore when zoom is false",
    async () => {
      const fZoomOn = toHtmlFragment(buildZoomArtifact("enabled"), {
        instanceId: "enabled",
        zoom: true,
        target: "t3",
      });
      const fZoomOff = toHtmlFragment(buildZoomArtifact("disabled"), {
        instanceId: "disabled",
        zoom: false,
        target: "t3",
      });
      const html = `<!doctype html><html><body>${fZoomOn}${fZoomOff}</body></html>`;

      await withHtmlServer({ "/mixed": html }, async (baseUrl) => {
        const browser = await chromium.launch({ executablePath });
        try {
          const ctx = await browser.newContext({ viewport: { width: 1000, height: 1100 } });
          // Pre-seed a saved zoom entry for the zoom:false instance to verify it is ignored
          await ctx.addInitScript(() => {
            try {
              window.localStorage.setItem(
                "locusDraw.zoom.v1:/mixed:disabled:0:page-1",
                JSON.stringify({ v: 1, mode: "custom", x: 100, y: 50, w: 400 }),
              );
            } catch {}
          });
          const page = await ctx.newPage();
          await page.goto(`${baseUrl}/mixed`, { waitUntil: "domcontentloaded" });

          const onRoot = page.locator('[data-ld-instance="enabled"]');
          const offRoot = page.locator('[data-ld-instance="disabled"]');
          const offSvg = offRoot.locator("svg.ld-svg");
          const offStage = offRoot.locator(".ld-stage");

          expect(await offRoot.locator("[data-ld-zoom]").count()).toBe(0);
          const origOffVb = await offSvg.getAttribute("viewBox");
          expect(origOffVb).not.toContain("400 ");

          // Wheel with ctrlKey, metaKey, altKey on zoom:false does NOT preventDefault and does NOT zoom
          for (const mod of ["ctrlKey", "metaKey", "altKey"] as const) {
            const prevented = await offStage.evaluate(
              (el, key) => {
                const ev = new WheelEvent("wheel", {
                  deltaY: -200,
                  [key]: true,
                  clientX: 300,
                  clientY: 200,
                  bubbles: true,
                  cancelable: true,
                });
                el.dispatchEvent(ev);
                return ev.defaultPrevented;
              },
              mod,
            );
            expect(prevented).toBe(false);
            expect(await offSvg.getAttribute("viewBox")).toBe(origOffVb);
          }

          // Clicking the zoom:false viewer makes it active -> pressing + must NOT zoom it OR its zoom:true sibling
          await offStage.click({ position: { x: 200, y: 120 } });
          await page.keyboard.press("+");
          await page.keyboard.press("=");
          expect(await offSvg.getAttribute("viewBox")).toBe(origOffVb);
          expect(await onRoot.locator('[data-ld-zoom="reset"]').textContent()).toBe("100%");

          // Clicking the zoom:true sibling still works normally
          await onRoot.locator(".ld-stage").click({ position: { x: 200, y: 120 } });
          await page.keyboard.press("+");
          expect(await onRoot.locator('[data-ld-zoom="reset"]').textContent()).toBe("125%");
          expect(await offSvg.getAttribute("viewBox")).toBe(origOffVb);

          await ctx.close();
        } finally {
          await browser.close();
        }
      });
    },
  );
});
