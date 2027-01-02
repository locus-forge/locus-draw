import { existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { Scene } from "../../src/authoring/scene.js";
import { toHtmlDocument, toHtmlFragment } from "../../src/html/index.js";

const executablePath = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((path) => path && existsSync(path));

function network() {
  const scene = new Scene({ target: "t3-html" });
  const names = ["Record payment", "Reserve seats", "Send <ticket> confirmation"];
  for (const [i, title] of names.entries()) {
    const shape = scene.ellipse(60 + i * 200, 210, 18, 18);
    scene.group([shape]).withBindingTarget(shape).withSemanticId({
      kind: "node", id: String(i), title, kindLabel: "Operation", statusLabel: "Active",
    });
  }
  scene.rect(0, 0, 560, 440);
  const bindings = [0, 1].map(i => {
    const edge = scene.line([[78 + i * 200, 219], [260 + i * 200, 219]]);
    return {
      target: { kind: "edge" as const, id: String(i) }, title: "Internal edge",
      elementIds: [String(edge.id)], endpoints: { from: String(i), to: String(i + 1) },
    };
  });
  return scene.renderHtml({
    bindings,
    details: [{ target: { kind: "node", id: "1" }, summary: "Keep adjacent seats together. ".repeat(12) }],
  }).artifact;
}

describe("interactive SVG hints and popover neighbors", () => {
  it("replaces native tooltips with page-scoped descriptions only for interactive pages", () => {
    const artifact = network();
    for (const instanceId of ["first", "second"]) {
      const html = toHtmlFragment(artifact, { instanceId, layout: "popover", interactive: true });
      const svg = html.match(/<svg\b[\s\S]*?<\/svg>/)![0];
      expect(svg).not.toMatch(/<title\b/);
      const description = svg.match(/aria-label="Reserve seats"[^>]*aria-describedby="([^"]+)"/)![1];
      expect(description).toContain(instanceId);
      expect(svg).toContain(`<desc id="${description}">Reserve seats\nKeep adjacent seats together.`);
    }
    expect(toHtmlDocument(artifact, { interactive: false })).toContain("<title>Reserve seats\n");
    expect(toHtmlDocument(artifact)).toContain('data-ld-layout="stacked"');
  });

  it.skipIf(!executablePath)("clamps hints, shows metadata and lists full incoming and outgoing titles", async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const page = await browser.newPage({ viewport: { width: 960, height: 750 } });
      await page.setContent(toHtmlDocument(network(), { layout: "popover" }));
      const target = page.locator('[data-locus-hit="node:1"]');
      const tip = page.getByRole("tooltip");
      await target.hover();
      expect((await tip.boundingBox())!.width).toBe(360);
      expect(await tip.locator(".ld-tooltip-title").innerText()).toBe("Reserve seats");
      expect(await tip.locator(".ld-tooltip-meta").innerText()).toBe("Operation · Active");
      expect(await tip.locator(".ld-tooltip-summary").evaluate(el =>
        el.clientHeight <= 2 * parseFloat(getComputedStyle(el).lineHeight) + 1)).toBe(true);
      await target.click();
      const section = page.locator("details.ld-connections");
      expect(await section.getAttribute("open")).toBeNull();
      await section.getByText("Connections").click();
      expect(await section.locator("li").allTextContents()).toEqual([
        "← Record payment", "→ Send <ticket> confirmation",
      ]);
      await page.keyboard.press("Escape");
      await page.locator('[data-locus-hit="node:0"]').click();
      expect(await section.getAttribute("open")).toBeNull();
      expect(await section.locator("li").allTextContents()).toEqual(["→ Reserve seats"]);
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 320, height: 640 });
      await target.hover();
      const bounds = (await page.locator(".ld-stage").boundingBox())!;
      const hint = (await tip.boundingBox())!;
      expect(hint.x).toBeGreaterThanOrEqual(bounds.x);
      expect(hint.x + hint.width).toBeLessThanOrEqual(Math.min(320, bounds.x + bounds.width));
      expect(hint.y + hint.height).toBeLessThanOrEqual(bounds.y + bounds.height);

      // T3 frames use content height, which excludes the absolutely positioned drawer.
      await page.setContent(toHtmlDocument(network(), {
        target: "t3", layout: "popover", initialSelection: "1",
      }));
      const frame = (await page.locator(".ld-page-block").boundingBox())!;
      const drawer = (await page.getByRole("dialog").boundingBox())!;
      expect(drawer.y).toBeGreaterThanOrEqual(frame.y);
      expect(drawer.y + drawer.height).toBeLessThanOrEqual(frame.y + frame.height);
    } finally {
      await browser.close();
    }
  });
});
