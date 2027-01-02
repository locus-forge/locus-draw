import { existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { assertSafeRenderedSvg, layout, Scene, type TimelineTreeSpec } from "../../src/index.js";

const executablePath = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((path) => path && existsSync(path));

function dataFrom(html: string): {
  objects: Record<string, Record<string, unknown>>;
  adjacency: Record<string, string[]>;
  branches: Record<string, string[]>;
  edgeEndpoints?: Record<string, string[]>;
} {
  const match = /<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(html);
  expect(match).toBeTruthy();
  return JSON.parse(match![1]);
}

function svgFrom(html: string): string {
  const match = /<svg\b[\s\S]*?<\/svg>/.exec(html);
  expect(match).toBeTruthy();
  return match![0];
}

function buildTimelineScene(): Scene {
  const spec: TimelineTreeSpec = {
    branches: [
      { id: "main", label: "Release", color: "#1971c2", style: "chain" },
      { id: "search", label: "Search", color: "#2f9e44", style: "chain" },
      { id: "hostile", label: '<svg onload="window.__xss=3">Branch', color: "#e03131", style: "chain" },
    ],
    nodes: [
      {
        id: "seed",
        title: "Kickoff specification",
        code: "SPEC-01",
        kind: "Milestone",
        status: "done",
        branch: "main",
        time: "W1",
        summary: "Baseline query plan frozen",
      },
      {
        id: "exp",
        title: "Batch index rollout",
        code: "EXP-14",
        kind: "Experiment",
        status: "active",
        branch: "search",
        time: "W2",
        parents: ["seed"],
        summary: "Cut p95 lookup latency in half",
        details: "Validated on **10% traffic** with zero regressions.",
        tags: ["latency", "search"],
        links: [
          { label: "Design doc", href: "https://example.com/rfc/14" },
          { label: "Metrics section", href: "#metrics-14" },
          { label: "Plain HTTP", href: "http://example.com/insecure" },
          { label: "JS link", href: "javascript:alert(1)" },
          { label: "Data link", href: "data:text/html,<script>alert(1)</script>" },
          { label: "Creds link", href: "https://user:pass@example.com/private" },
        ],
      },
      {
        id: "hostile",
        title: '<img src=x onerror="window.__xss=1">Hostile <title>',
        code: "<script>window.__xss=2</script>",
        kind: "<b>Kind</b>",
        status: "inconclusive",
        branch: "hostile",
        time: "W2",
        parents: ["seed"],
        summary: "Summary <script>window.__xss=4</script>",
        details: "Safe **note** <script>window.__xss=5</script> and [bad](javascript:alert(1))",
        tags: ['<img src=x onerror="window.__xss=6">tag'],
        links: [
          { label: "<script>window.__xss=7</script>Safe", href: "https://example.com/safe" },
          { label: "Evil", href: "javascript:window.__xss=8" },
          { label: "Bad anchor", href: '#bad" onclick="window.__xss=9' },
        ],
      },
      {
        id: "ship",
        title: "Production cutover",
        code: "REL-03",
        kind: "Release",
        status: "accepted",
        branch: "main",
        time: "W3",
        parents: ["exp"],
        summary: "Enabled for all traffic",
      },
    ],
    axis: { mode: "slice" },
  };

  const scene = new Scene({ target: "t3-html" });
  layout.timelineTree(scene, spec);
  return scene;
}

describe("timelineTree HTML popover parity", () => {
  it("exports semantic metadata, https/#anchor links, and DAG adjacency via Scene.toHtml({ layout: 'popover' }) with no separate details", () => {
    const html = buildTimelineScene().toHtml({ layout: "popover" });
    assertSafeRenderedSvg(svgFrom(html));
    expect(html).toContain('data-ld-layout="popover"');
    expect(html).toContain('data-ld-popover="true"');

    const data = dataFrom(html);
    const exp = data.objects["node:exp"];
    expect(exp).toMatchObject({
      title: "Batch index rollout",
      code: "EXP-14",
      kindLabel: "Experiment",
      statusLabel: "active",
      breadcrumb: ["Search"],
      summary: "Cut p95 lookup latency in half",
      tags: ["latency", "search"],
      links: [
        { label: "Design doc", href: "https://example.com/rfc/14" },
        { label: "Metrics section", href: "#metrics-14" },
      ],
    });

    const detailsHtml = String(exp.detailsHtml ?? "");
    expect(detailsHtml).toContain("<strong>10% traffic</strong>");
    expect(detailsHtml).toContain(
      '<a href="https://example.com/rfc/14" target="_blank" rel="noopener noreferrer">Design doc</a>',
    );
    expect(detailsHtml).toContain('<a href="#metrics-14">Metrics section</a>');
    expect(detailsHtml).not.toContain("http://example.com/insecure");
    expect(detailsHtml).not.toContain("javascript:");
    expect(detailsHtml).not.toContain("data:text/html");
    expect(detailsHtml).not.toContain("user:pass@example.com");

    expect(data.adjacency["node:exp"]).toEqual(expect.arrayContaining(["node:seed", "node:ship"]));
    const edgePairs = Object.values(data.edgeEndpoints ?? {});
    expect(edgePairs).toContainEqual(["node:seed", "node:exp"]);
    expect(edgePairs).toContainEqual(["node:exp", "node:ship"]);
    expect(Object.keys(data.branches)).toHaveLength(0);
  });

  it("renders hostile inputs strictly as escaped text with no injected markup or unsafe links", () => {
    const html = buildTimelineScene().toHtml({ layout: "popover" });
    assertSafeRenderedSvg(svgFrom(html));

    expect(html).not.toContain('<img src=x onerror="window.__xss=1">');
    expect(html).not.toContain("<script>window.__xss=");
    expect(html).not.toContain('onload="window.__xss=3"');
    expect(html).not.toContain('onclick="window.__xss=9');
    expect(html).not.toContain("javascript:window.__xss=8");

    const data = dataFrom(html);
    const hostile = data.objects["node:hostile"];
    expect(hostile.links).toEqual([
      { label: "<script>window.__xss=7</script>Safe", href: "https://example.com/safe" },
    ]);
    const hostileHtml = String(hostile.detailsHtml ?? "");
    expect(hostileHtml).toContain("<strong>note</strong>");
    expect(hostileHtml).toContain("&lt;script&gt;window.__xss=5&lt;/script&gt;");
    expect(hostileHtml).toContain("&lt;script&gt;window.__xss=7&lt;/script&gt;Safe");
    expect(hostileHtml).not.toMatch(/href="javascript:/i);
  });

  it.skipIf(!executablePath)(
    "displays hover code badge, full popover drawer fields, safe links, neighbor titles, and inert hostile text in Chromium",
    async () => {
      const html = buildTimelineScene().toHtml({ layout: "popover" });
      const browser = await chromium.launch({ executablePath });
      try {
        const page = await browser.newPage({ viewport: { width: 1024, height: 760 } });
        await page.setContent(html, { waitUntil: "domcontentloaded" });

        const expHit = page.locator('[data-locus-hit="node:exp"]');
        const tooltip = page.getByRole("tooltip");
        const popover = page.locator('.ld-drawer[data-ld-popover="true"]');

        await expHit.hover();
        await tooltip.waitFor({ state: "visible" });
        expect(await tooltip.locator(".ld-tooltip-title").textContent()).toBe("Batch index rollout");
        expect(await tooltip.locator(".ld-tooltip-code").isVisible()).toBe(true);
        expect(await tooltip.locator(".ld-tooltip-code").textContent()).toBe("EXP-14");
        expect(await tooltip.locator(".ld-tooltip-meta").textContent()).toBe("Experiment · active");
        expect(await tooltip.locator(".ld-tooltip-summary").textContent()).toBe(
          "Cut p95 lookup latency in half",
        );

        await expHit.click();
        await popover.waitFor({ state: "visible" });
        expect(await popover.locator(".ld-drawer-breadcrumb").textContent()).toBe("Search");
        expect(await popover.locator(".ld-drawer-title").textContent()).toBe("Batch index rollout");
        expect(await popover.locator(".ld-drawer-code").isVisible()).toBe(true);
        expect(await popover.locator(".ld-drawer-code").textContent()).toBe("EXP-14");
        expect(await popover.locator(".ld-drawer-kind").textContent()).toBe("Experiment");
        expect(await popover.locator(".ld-drawer-status").textContent()).toBe("active");
        expect(await popover.locator(".ld-drawer-body").textContent()).toContain(
          "Validated on 10% traffic with zero regressions.",
        );
        expect(await popover.locator(".ld-resources .ld-badge").allTextContents()).toEqual([
          "latency",
          "search",
        ]);
        const links = await popover.locator(".ld-resources a").evaluateAll((anchors) =>
          anchors.map((a) => ({
            text: a.textContent,
            href: a.getAttribute("href"),
            target: a.getAttribute("target"),
            rel: a.getAttribute("rel"),
          })),
        );
        expect(links).toEqual([
          {
            text: "Design doc",
            href: "https://example.com/rfc/14",
            target: "_blank",
            rel: "noopener noreferrer",
          },
          {
            text: "Metrics section",
            href: "#metrics-14",
            target: null,
            rel: null,
          },
        ]);

        const connections = popover.locator("details.ld-connections");
        await connections.locator("summary").click();
        expect(await connections.locator("li").allTextContents()).toEqual([
          "← Kickoff specification",
          "→ Production cutover",
        ]);

        // Summary-only node shows its summary inside the drawer body and lists full outgoing neighbor titles.
        await page.keyboard.press("Escape");
        await page.locator('[data-locus-hit="node:seed"]').click();
        await popover.waitFor({ state: "visible" });
        expect(await popover.locator(".ld-drawer-body").textContent()).toContain(
          "Baseline query plan frozen",
        );
        const seedConnections = popover.locator("details.ld-connections");
        await seedConnections.locator("summary").click();
        expect(await seedConnections.locator("li").allTextContents()).toEqual(
          expect.arrayContaining([
            "→ Batch index rollout",
            '→ <img src=x onerror="window.__xss=1">Hostile <title>',
          ]),
        );

        // Hostile inputs remain inert text with zero injected elements or script execution.
        await page.keyboard.press("Escape");
        const hostileHit = page.locator('[data-locus-hit="node:hostile"]');
        await hostileHit.hover();
        await tooltip.waitFor({ state: "visible" });
        expect(await tooltip.locator(".ld-tooltip-code").textContent()).toBe(
          "<script>window.__xss=2</script>",
        );

        await hostileHit.click();
        await popover.waitFor({ state: "visible" });
        expect(await popover.locator(".ld-drawer-title").textContent()).toBe(
          '<img src=x onerror="window.__xss=1">Hostile <title>',
        );
        expect(await popover.locator(".ld-drawer-code").textContent()).toBe(
          "<script>window.__xss=2</script>",
        );
        expect(await popover.locator(".ld-drawer-breadcrumb").textContent()).toBe(
          '<svg onload="window.__xss=3">Branch',
        );
        expect(await popover.locator(".ld-resources .ld-badge").allTextContents()).toEqual([
          '<img src=x onerror="window.__xss=6">tag',
        ]);
        expect(
          await popover.locator(".ld-resources a").evaluateAll((anchors) =>
            anchors.map((a) => ({ text: a.textContent, href: a.getAttribute("href") })),
          ),
        ).toEqual([
          { text: "<script>window.__xss=7</script>Safe", href: "https://example.com/safe" },
        ]);
        expect(await popover.locator("img, script").count()).toBe(0);
        expect(await tooltip.locator("img, script").count()).toBe(0);
        expect(await page.evaluate(() => (window as unknown as { __xss?: unknown }).__xss)).toBeUndefined();

        const resources = new Scene({ target: "html" });
        layout.dotNode(resources, [50, 50], {
          id: "refs", title: "References", tags: ["alpha", "beta"],
          links: [{ label: "RFC", href: "https://example.com/rfc" }],
        });
        await page.setContent(resources.toHtml({ layout: "popover" }));
        await page.locator('[data-locus-hit="node:refs"]').hover();
        expect(await page.locator(".ld-tooltip-summary").innerText()).toBe("alpha beta RFC");
      } finally {
        await browser.close();
      }
    },
  );
});
