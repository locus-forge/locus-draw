import { describe, expect, it } from "vitest";
import {
  assertSafeRenderedSvg,
  compileSvgHtmlArtifact,
  renderSafeCommonMark,
  toHtmlDocument,
  toHtmlFragment,
  type ExternalSvgArtifactInput,
} from "../../src/html/index.js";
import * as rootApi from "../../src/index.js";

function dataScriptsFrom(html: string): any[] {
  return [...html.matchAll(/<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/g)].map((m) =>
    JSON.parse(m[1]),
  );
}

describe("compileSvgHtmlArtifact", () => {
  it("re-exports compileSvgHtmlArtifact, assertSafeRenderedSvg, and renderSafeCommonMark from both /html and root", () => {
    expect(rootApi.compileSvgHtmlArtifact).toBe(compileSvgHtmlArtifact);
    expect(rootApi.assertSafeRenderedSvg).toBe(assertSafeRenderedSvg);
    expect(rootApi.renderSafeCommonMark).toBe(renderSafeCommonMark);
    expect(renderSafeCommonMark("Visit [docs](https://example.com) and `api`.")).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">docs</a>',
    );
    expect(renderSafeCommonMark("Bad [link](javascript:alert(1))")).not.toContain("<a ");
  });

  it("compiles single-box, multi-box, and path-with-labelBoxes hits with areas ordered before nodes and edges", () => {
    const input: ExternalSvgArtifactInput = {
      id: "service-flow",
      title: "Service Interaction",
      pages: [
        {
          id: "overview",
          viewBox: [0, 0, 500, 320],
          minFontSize: 12,
          svg: [
            '<svg viewBox="0 0 10 10" width="10pt" height="10pt" preserveAspectRatio="none">',
            '<g data-locus-object="area:cluster"><rect x="10" y="10" width="480" height="300" fill="#f8fafc"/></g>',
            '<g data-locus-object="node:gateway"><rect x="30" y="40" width="100" height="40" fill="#e0f2fe"/></g>',
            '<g data-locus-object="node:worker"><rect x="320" y="40" width="110" height="40" fill="#dcfce7"/><rect x="320" y="240" width="110" height="40" fill="#dcfce7"/></g>',
            '<g data-locus-object="edge:dispatch"><path d="M130 60L320 60" stroke="#1d4ed8" fill="none"/><text x="190" y="52">enqueue</text></g>',
            "</svg>",
          ].join(""),
          bindings: [
            {
              target: { kind: "node", id: "gateway" },
              title: "API Gateway",
              role: "default",
              kindLabel: "Service",
              hit: { kind: "boxes", boxes: [[30, 40, 100, 40]] },
            },
            {
              target: { kind: "edge", id: "dispatch" },
              title: "Enqueue job",
              role: "changed",
              endpoints: { from: "gateway", to: "worker" },
              hit: {
                kind: "path",
                d: "M130 60L320 60",
                labelBoxes: [[185, 38, 70, 18]],
              },
            },
            {
              target: { kind: "node", id: "worker" },
              title: "Job Worker",
              role: "added",
              parentId: "cluster",
              hit: {
                kind: "boxes",
                boxes: [
                  [320, 40, 110, 40],
                  [320, 240, 110, 40],
                ],
              },
            },
            {
              target: { kind: "area", id: "cluster" },
              title: "Runtime Cluster",
              hit: { kind: "boxes", boxes: [[10, 10, 480, 300]] },
            },
          ],
          details: [
            {
              target: { kind: "node", id: "gateway" },
              summary: "Terminates TLS and validates tokens",
              details: "Routes **authenticated** requests to `worker`.\n\n- Rate limited\n- Retries idempotent calls",
              detailsFormat: "commonmark-v1",
              sources: ["src/gateway.ts", "docs/gateway.md"],
              breadcrumb: ["Platform", "Edge", "Gateway"],
              statusLabel: "Active",
            },
            {
              target: { kind: "node", id: "worker" },
              summary: "Processes queued jobs",
              details: "Runs background tasks with bounded concurrency.",
              sources: ["src/worker.ts"],
            },
            {
              target: { kind: "edge", id: "dispatch" },
              summary: "Async dispatch over queue",
            },
          ],
        },
      ],
    };

    const { artifact, diagnostics } = compileSvgHtmlArtifact(input);
    expect(diagnostics).toEqual([]);
    expect(artifact.format).toBe("locus-draw-html");
    expect(artifact.version).toBe(1);
    expect(artifact.id).toBe("service-flow");
    expect(artifact.title).toBe("Service Interaction");
    expect(artifact.theme).toBe("editorial");
    expect(artifact.resources).toEqual({});
    expect(artifact.pages).toHaveLength(1);

    const page = artifact.pages[0];
    expect(page.id).toBe("overview");
    expect(page.width).toBe(500);
    expect(page.height).toBe(320);
    expect(page.viewBox).toEqual([0, 0, 500, 320]);
    expect(page.minFontSize).toBe(12);
    expect(page.roles).toEqual(["default", "changed", "added"]);
    expect(page.edgeEndpoints).toEqual({
      "edge:dispatch": ["node:gateway", "node:worker"],
    });
    expect(page.adjacency["edge:dispatch"]).toEqual(expect.arrayContaining(["node:gateway", "node:worker"]));
    expect(page.adjacency["node:gateway"]).toEqual(expect.arrayContaining(["edge:dispatch", "node:worker"]));
    expect(page.adjacency["node:worker"]).toEqual(expect.arrayContaining(["edge:dispatch", "node:gateway"]));
    expect(page.branches).toEqual({ "area:cluster": ["node:worker"] });

    // Semantic object details & CommonMark rendering
    const gw = page.objects["node:gateway"];
    expect(gw.summary).toBe("Terminates TLS and validates tokens");
    expect(gw.detailsFormat).toBe("commonmark-v1");
    expect(gw.detailsHtml).toContain("<strong>authenticated</strong>");
    expect(gw.detailsHtml).toContain("<code>worker</code>");
    expect(gw.detailsHtml).toContain("<ul>");
    expect(gw.sources).toEqual(["src/gateway.ts", "docs/gateway.md"]);
    expect(gw.breadcrumb).toEqual(["Platform", "Edge", "Gateway"]);
    expect(gw.kindLabel).toBe("Service");
    expect(gw.statusLabel).toBe("Active");

    // Area hit must appear before node and edge hits inside <g class="ld-hits">
    const hitsMatch = /<g class="ld-hits">([\s\S]*)<\/g><\/svg>$/.exec(page.svg);
    expect(hitsMatch).toBeTruthy();
    const hitsMarkup = hitsMatch![1];
    const hitOrder = [...hitsMarkup.matchAll(/data-locus-hit="([^"]+)"/g)].map((m) => m[1]);
    expect(hitOrder).toEqual(["area:cluster", "node:gateway", "edge:dispatch", "node:worker"]);

    // Single-box hit renders as a <rect>
    expect(hitsMarkup).toMatch(
      /<rect class="ld-hit" data-locus-hit="node:gateway"[^>]*x="30" y="40" width="100" height="40" rx="4" fill="transparent" stroke="transparent"><title>API Gateway\nTerminates TLS and validates tokens<\/title><\/rect>/,
    );

    // Multi-box hit renders as a <g class="ld-hit"> containing multiple <rect> children
    const workerHit = /<g class="ld-hit" data-locus-hit="node:worker"[^>]*data-locus-parent="area:cluster"[^>]*>([\s\S]*?)<\/g>/.exec(
      hitsMarkup,
    );
    expect(workerHit).toBeTruthy();
    expect(workerHit![1]).toContain("<title>Job Worker\nProcesses queued jobs</title>");
    const workerRects = [...workerHit![1].matchAll(/<rect\b[^>]*>/g)];
    expect(workerRects).toHaveLength(2);
    expect(workerRects[0][0]).toContain('y="40"');
    expect(workerRects[1][0]).toContain('y="240"');

    // Path hit renders stroke hit path + outline path + label box rect
    const edgeHit = /<g class="ld-hit" data-locus-hit="edge:dispatch"[^>]*>([\s\S]*?)<\/g>/.exec(hitsMarkup);
    expect(edgeHit).toBeTruthy();
    expect(edgeHit![1]).toContain('d="M130 60L320 60" stroke="transparent" stroke-width="14" pointer-events="stroke" fill="none"');
    expect(edgeHit![1]).toContain('d="M130 60L320 60" class="ld-hit-outline" stroke-width="2" pointer-events="none" fill="none"');
    expect(edgeHit![1]).toContain('<rect x="185" y="38" width="70" height="18" rx="3" fill="transparent" stroke="transparent"/>');
  });

  it("normalizes root <svg> attributes cleanly without duplicating ld-svg or distorting aspect ratio", () => {
    const res1 = compileSvgHtmlArtifact({
      title: "Auth & Billing",
      theme: "t3-adaptive",
      pages: [
        {
          id: "p1",
          viewBox: [10, 20, 400, 250],
          svg: '  \n<svg class="custom-diagram" preserveAspectRatio="none" data-origin="ext"><rect width="10" height="10"/></svg>\n  ',
          bindings: [],
        },
      ],
    });
    const openTag1 = /^<svg[^>]*>/.exec(res1.artifact.pages[0].svg)?.[0] ?? "";
    expect(openTag1).toContain('class="ld-svg custom-diagram"');
    expect(openTag1).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(openTag1).toContain('viewBox="10 20 400 250"');
    expect(openTag1).toContain('width="400"');
    expect(openTag1).toContain('height="250"');
    expect(openTag1).toContain('role="img"');
    expect(openTag1).toContain('aria-label="Auth &amp; Billing"');
    expect(openTag1).toContain('data-origin="ext"');
    expect(openTag1).not.toContain("preserveAspectRatio");

    // Existing ld-svg class, non-"none" preserveAspectRatio, and explicit aria-label are preserved without duplication
    const res2 = compileSvgHtmlArtifact({
      title: "Fallback Title",
      pages: [
        {
          id: "p2",
          viewBox: [0, 0, 200, 100],
          svg: '<svg class="extra ld-svg" preserveAspectRatio="xMidYMid meet" aria-label="Custom &amp; Label"><svg x="0" y="0" width="20" height="20"><rect width="20" height="20"/></svg></svg>',
          bindings: [],
        },
      ],
    });
    const openTag2 = /^<svg[^>]*>/.exec(res2.artifact.pages[0].svg)?.[0] ?? "";
    expect(openTag2).toContain('class="extra ld-svg"');
    expect(openTag2.match(/ld-svg/g)).toHaveLength(1);
    expect(openTag2).toContain('preserveAspectRatio="xMidYMid meet"');
    expect(openTag2).toContain('aria-label="Custom &amp; Label"');
  });

  it("reports diagnostics for stale/duplicate details, duplicate bindings, cyclic/stale parents, stale endpoints, and invalid hit geometry", () => {
    const { artifact, diagnostics } = compileSvgHtmlArtifact({
      pages: [
        {
          id: "diag-page",
          viewBox: [0, 0, 300, 200],
          svg: "<svg><g/></svg>",
          bindings: [
            {
              target: { kind: "node", id: "a" },
              title: "Node A",
              parentId: "b",
              hit: { kind: "boxes", boxes: [[0, 0, 40, 20]] },
            },
            {
              target: { kind: "node", id: "a" },
              title: "Duplicate Node A",
              hit: { kind: "boxes", boxes: [[0, 0, 40, 20]] },
            },
            {
              target: { kind: "node", id: "b" },
              title: "Node B",
              parentId: "a",
              hit: { kind: "boxes", boxes: [] },
            },
            {
              target: { kind: "node", id: "orphan" },
              title: "Orphan",
              parentId: "missing-parent",
              hit: { kind: "boxes", boxes: [[10, 10, -5, 20], [10, 10, 30, 20]] },
            },
            {
              target: { kind: "edge", id: "broken" },
              title: "Broken Edge",
              endpoints: { from: "a", to: "ghost" },
              hit: { kind: "path", d: "   " },
            },
            {
              target: { kind: "edge", id: "bad-label" },
              title: "Bad Label Box",
              hit: { kind: "path", d: "M0 0L10 10", labelBoxes: [[0, 0, 0, 10]] },
            },
          ],
          details: [
            { target: { kind: "node", id: "a" }, summary: "First" },
            { target: { kind: "node", id: "a" }, summary: "Second" },
            { target: { kind: "node", id: "missing" }, summary: "Stale" },
          ],
        },
      ],
    });

    const codes = diagnostics.map((d) => d.code);
    expect(codes).toContain("HTML_DUPLICATE_BINDING");
    expect(codes).toContain("HTML_DUPLICATE_DETAILS");
    expect(codes).toContain("HTML_STALE_DETAILS");
    expect(codes).toContain("HTML_CYCLIC_BINDING_PARENT");
    expect(codes).toContain("HTML_STALE_BINDING_PARENT");
    expect(codes).toContain("HTML_STALE_BINDING_ENDPOINT");
    expect(codes.filter((c) => c === "HTML_INVALID_HIT_GEOMETRY")).toHaveLength(4);

    // Valid box from partially invalid boxes array still renders
    expect(artifact.pages[0].svg).toContain('data-locus-hit="node:orphan"');
    // Empty boxes and empty path do not emit broken hit elements
    expect(artifact.pages[0].svg).not.toContain('data-locus-hit="node:b"');
    expect(artifact.pages[0].svg).not.toContain('data-locus-hit="edge:broken"');
    // Valid path with invalid label box still renders path without invalid rect
    expect(artifact.pages[0].svg).toContain('data-locus-hit="edge:bad-label"');
    // Cyclic parents are removed from branches
    expect(artifact.pages[0].branches).toEqual({});
  });

  it("compiles multi-page external SVG artifacts", () => {
    const { artifact, diagnostics } = compileSvgHtmlArtifact({
      id: "multi-page",
      title: "Two Views",
      pages: [
        {
          id: "context",
          viewBox: [0, 0, 200, 120],
          svg: '<svg><g data-locus-object="node:user"><rect x="10" y="10" width="80" height="40"/></g></svg>',
          bindings: [
            { target: { kind: "node", id: "user" }, title: "User", hit: { kind: "boxes", boxes: [[10, 10, 80, 40]] } },
          ],
          details: [{ target: { kind: "node", id: "user" }, summary: "Calls API" }],
        },
        {
          id: "sequence",
          viewBox: [0, 0, 300, 180],
          svg: '<svg><g data-locus-object="node:db"><rect x="200" y="20" width="80" height="40"/></g></svg>',
          bindings: [
            { target: { kind: "node", id: "db" }, title: "Database", hit: { kind: "boxes", boxes: [[200, 20, 80, 40]] } },
          ],
          details: [{ target: { kind: "node", id: "db" }, summary: "Stores records" }],
        },
      ],
    });

    expect(diagnostics).toEqual([]);
    expect(artifact.pages).toHaveLength(2);
    expect(artifact.pages.map((p) => p.id)).toEqual(["context", "sequence"]);

    const doc = toHtmlDocument(artifact, { layout: "split-right", locale: "en" });
    const payloads = dataScriptsFrom(doc);
    expect(payloads).toHaveLength(2);
    expect(payloads[0].pageId).toBe("context");
    expect(payloads[0].objects["node:user"].title).toBe("User");
    expect(payloads[1].pageId).toBe("sequence");
    expect(payloads[1].objects["node:db"].title).toBe("Database");
  });

  it("rejects malformed root SVGs, invalid viewBoxes, empty pages, and unsafe SVG payloads", () => {
    expect(() =>
      compileSvgHtmlArtifact({ pages: [] }),
    ).toThrow(/at least one page/i);

    expect(() =>
      compileSvgHtmlArtifact({
        pages: [{ id: "p", svg: "<svg><rect/></svg>", viewBox: [0, 0, 0, 100], bindings: [] }],
      }),
    ).toThrow(/viewBox/i);

    expect(() =>
      compileSvgHtmlArtifact({
        pages: [{ id: "p", svg: "<svg><rect/></svg>", viewBox: [0, 0, Number.NaN, 100], bindings: [] }],
      }),
    ).toThrow(/viewBox/i);

    expect(() =>
      compileSvgHtmlArtifact({
        pages: [{ id: "p", svg: "<svg/>", viewBox: [0, 0, 100, 100], bindings: [] }],
      }),
    ).toThrow(/single root <svg>/i);

    expect(() =>
      compileSvgHtmlArtifact({
        pages: [{ id: "p", svg: "<svg><g/></svg><svg><g/></svg>", viewBox: [0, 0, 100, 100], bindings: [] }],
      }),
    ).toThrow(/single root <svg>/i);

    expect(() =>
      compileSvgHtmlArtifact({
        pages: [{ id: "p", svg: "<g><rect/></g>", viewBox: [0, 0, 100, 100], bindings: [] }],
      }),
    ).toThrow(/root <svg>/i);

    // Security rejections via assertSafeRenderedSvg
    const unsafeInputs = [
      "<svg><script>alert(1)</script></svg>",
      "<svg><defs><filter id=\"f1\"/></defs></svg>",
      '<svg><a href="https://example.com"><rect width="10" height="10"/></a></svg>',
      "<svg><?plantuml-src SoWkIImgAStDuNBAJrBGjLDmpCbCJbMmKiX8pSd9vt98pKi1IW80?><rect/></svg>",
      '<svg><rect style="fill:url(#g1)" width="10" height="10"/></svg>',
      '<svg><rect style="fill:\\75rl(https://evil)" width="10" height="10"/></svg>',
      '<svg><rect style="fill:&#92;75rl(https://evil)" width="10" height="10"/></svg>',
      '<svg><defs><rect width="10" height="10"/></svg>',
      '<svg><g><rect width="10" height="10"/></svg>',
      "<svg><title>Unclosed title</svg>",
      '<svg><rect width="10" height="10"/></g></svg>',
      '<svg><rect width="10" height="10"/></svg foo="bar">',
    ];
    for (const unsafeSvg of unsafeInputs) {
      expect(() => assertSafeRenderedSvg(unsafeSvg), unsafeSvg).toThrow();
      expect(
        () =>
          compileSvgHtmlArtifact({
            pages: [{ id: "unsafe", svg: unsafeSvg, viewBox: [0, 0, 100, 100], bindings: [] }],
          }),
        unsafeSvg,
      ).toThrow();
    }
  });

  it("strips width/height from root <svg style> while keeping other declarations and allows benign aria-label prose", () => {
    const withBg = compileSvgHtmlArtifact({
      title: "Blocks javascript: links",
      pages: [
        {
          id: "styled",
          viewBox: [0, 0, 800, 600],
          svg: '<svg style="width:800px;height:600px;background:#FFFFFF"><g data-locus-object="node:guard"><rect x="10" y="10" width="120" height="40"/></g></svg>',
          bindings: [
            {
              target: { kind: "node", id: "guard" },
              title: "Blocks javascript: links",
              hit: { kind: "boxes", boxes: [[10, 10, 120, 40]] },
            },
          ],
          details: [
            {
              target: { kind: "node", id: "guard" },
              summary: "Sanitizes URLs",
            },
          ],
        },
      ],
    });
    expect(withBg.diagnostics).toEqual([]);
    const openTagWithBg = /^<svg[^>]*>/.exec(withBg.artifact.pages[0].svg)?.[0] ?? "";
    expect(openTagWithBg).toContain('style="background:#FFFFFF"');
    expect(openTagWithBg).not.toMatch(/style="[^"]*(?:width|height)\s*:/i);
    expect(openTagWithBg).toContain('aria-label="Blocks javascript: links"');
    expect(withBg.artifact.pages[0].svg).toContain('data-locus-hit="node:guard"');
    expect(withBg.artifact.pages[0].svg).toContain('aria-label="Blocks javascript: links"');
    // Still rejects javascript: in non-aria-label attributes
    expect(() => assertSafeRenderedSvg('<svg data-url="javascript:alert(1)"><rect/></svg>')).toThrow();

    // Drops style attribute completely when only width/height were present
    const dimsOnly = compileSvgHtmlArtifact({
      pages: [
        {
          id: "dims-only",
          viewBox: [0, 0, 400, 300],
          svg: '<svg style="width: 400px; height: 300px;"><rect width="10" height="10"/></svg>',
          bindings: [],
        },
      ],
    });
    const openTagDimsOnly = /^<svg[^>]*>/.exec(dimsOnly.artifact.pages[0].svg)?.[0] ?? "";
    expect(openTagDimsOnly).not.toContain("style=");
  });

  it("packages cleanly with toHtmlDocument (split-right) and toHtmlFragment", () => {
    const { artifact, diagnostics } = compileSvgHtmlArtifact({
      id: "ext-pkg",
      title: "External Package Check",
      theme: "editorial",
      pages: [
        {
          id: "main",
          viewBox: [0, 0, 360, 180],
          svg: '<svg viewBox="0 0 360 180"><g data-locus-object="node:svc"><rect x="20" y="30" width="120" height="50"/></g></svg>',
          bindings: [
            {
              target: { kind: "node", id: "svc" },
              title: "Checkout Service",
              role: "added",
              hit: { kind: "boxes", boxes: [[20, 30, 120, 50]] },
            },
          ],
          details: [
            {
              target: { kind: "node", id: "svc" },
              summary: "Creates payment intents",
              details: "Calls **Stripe** and records ledger entries in `orders`.",
              detailsFormat: "commonmark-v1",
              sources: ["src/checkout.ts", "docs/payments.md"],
              breadcrumb: ["Commerce", "Checkout"],
              kindLabel: "Container",
              statusLabel: "New",
            },
          ],
        },
      ],
    });
    expect(diagnostics).toEqual([]);

    const doc = toHtmlDocument(artifact, {
      layout: "split-right",
      locale: "en",
      initialSelection: "node:svc",
    });
    expect(doc).toMatch(/^<!doctype html>/i);
    expect(doc).toContain('data-ld-layout="split-right"');
    expect(doc).toContain('<g class="ld-hits">');
    expect(doc).toContain('data-locus-hit="node:svc"');
    expect(doc).toContain("<strong>Stripe</strong>");
    expect(doc).toContain("<code>orders</code>");
    expect(doc).toContain('<span class="ld-source-pill">src/checkout.ts</span>');
    expect(doc).toContain('<span class="ld-source-pill">docs/payments.md</span>');

    const [docPayload] = dataScriptsFrom(doc);
    expect(docPayload.objects["node:svc"].detailsHtml).toContain("<strong>Stripe</strong>");
    expect(docPayload.objects["node:svc"].sources).toEqual(["src/checkout.ts", "docs/payments.md"]);

    const frag = toHtmlFragment(artifact, { instanceId: "ext-doc", layout: "split-right" });
    expect(frag).not.toMatch(/<!doctype|<html\b/i);
    expect(frag).toContain('data-ld-instance="ext-doc"');
    expect(frag).toContain('<g class="ld-hits">');
    expect(frag).toContain('data-locus-hit="node:svc"');
    const [fragPayload] = dataScriptsFrom(frag);
    expect(fragPayload.objects["node:svc"].title).toBe("Checkout Service");
  });
});
