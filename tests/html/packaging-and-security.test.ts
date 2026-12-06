import { describe, expect, it } from "vitest";
import { Scene } from "../../src/authoring/scene.js";
import { toHtmlDocument, toHtmlFragment, type HtmlDiagramArtifact } from "../../src/html/index.js";
import { buildViewerScript } from "../../src/html/viewerScript.js";

const target = { kind: "node", id: "reader" } as const;
function makeArtifact(title = "Reader", details = "Online") {
  const scene = new Scene();
  const frame = scene.rect(0, 0, 80, 24);
  const label = scene.text(4, 4, title);
  scene.group([frame, label]).withSemanticId({ ...target, title });
  return scene.renderHtml({ title, details: [{ target, summary: title, details, detailsFormat: "commonmark-v1" }] }).artifact;
}

function dataFrom(html: string) {
  const match = /<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(html);
  expect(match).toBeTruthy();
  return JSON.parse(match![1]);
}

describe("HTML packaging", () => {
  it.each(["t3", "embed"] as const)("produces a reusable %s fragment", (target) => {
    const html = toHtmlFragment(makeArtifact(), { instanceId: "sample", target });
    expect(html).not.toMatch(/<!doctype|<html\b/i);
    expect(html).toContain('data-ld-instance="sample"');
    expect(html).toContain("<svg");
    expect(dataFrom(html).objects["node:reader"].title).toBe("Reader");
  });

  it.each(["t3", "standalone"] as const)("produces a complete %s document with nonce-protected viewer and CSS", (target) => {
    const html = toHtmlDocument(makeArtifact(), { target, nonce: "ABc123+/" });
    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toMatch(/<\/body><\/html>$/);
    expect(html).toContain('<style nonce="ABc123+/">');
    expect(html).toContain('<script nonce="ABc123+/">');
    if (target === "standalone") expect(html).toContain("<title>Reader</title>");
  });

  it.each(["fragment", "document"])("lets the host size the T3 %s and keeps the outer surface transparent", (kind) => {
    const artifact = makeArtifact();
    const html = kind === "fragment" ? toHtmlFragment(artifact, { target: "t3", instanceId: "test" })
      : toHtmlDocument(artifact, { target: "t3" });
    const css = /<style[^>]*>([\s\S]*?)<\/style>/.exec(html)![1];
    expect(css).not.toMatch(/\d(?:[dls]?vh)\b/i);
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    for (const surface of ["html", "body", ".ld-root"]) {
      const relevant = rules.filter(([, selector]) => selector.split(",").map(s => s.trim()).includes(surface));
      const declarations = relevant.map(rule => rule[2]).join("\n");
      expect(declarations).toMatch(/background:\s*transparent/);
      expect(declarations).toMatch(/padding:\s*0\s*;/);
      expect(declarations).not.toMatch(/(?:^|[;\s])(?:min-)?height:\s*100%/);
      expect(declarations).not.toMatch(/(?:^|[;\s])padding:\s*[1-9]/);
    }
    expect(html).not.toMatch(/<header\b|<h1\b/);
  });

  it("namespaces definitions and local references across instances, preserving prose and hex colors", () => {
    const artifact = makeArtifact();
    artifact.pages[0].svg = '<svg><defs><symbol id="abc"><circle fill="#abc" r="2"/></symbol><clipPath id="clip"><rect width="2" height="2"/></clipPath></defs><use href="#abc" clip-path="url(#clip)"/><text>Keep #abc and url(#clip) in prose.</text></svg>';
    const ids = new Set<string>();
    for (const instanceId of ["first", "second"]) {
      const html = toHtmlFragment(artifact, { target: "embed", instanceId });
      const owned = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
      expect(owned).toHaveLength(2);
      for (const id of owned) {
        expect(ids.has(id)).toBe(false);
        ids.add(id);
      }
      expect(owned).toContain(/ href="#([^"]+)"/.exec(html)![1]);
      expect(owned).toContain(/clip-path="url\(#([^)]+)\)"/.exec(html)![1]);
      expect(html).toContain('fill="#abc"');
      expect(html).toContain(">Keep #abc and url(#clip) in prose.</text>");
    }
  });

  it("keeps a default embed readable and free of inert zoom controls when no viewer is included", () => {
    const html = toHtmlFragment(makeArtifact(), { target: "embed", instanceId: "article" });
    if (!/<script(?![^>]*type="application\/json")/.test(html)) {
      expect(html.match(/<button[^>]*data-ld-zoom=/g) ?? []).toHaveLength(0);
    }
  });

  it("isolates editorial paper styling from adaptive fragments in the same document", () => {
    const artifact = makeArtifact();
    artifact.theme = "editorial";
    const html = toHtmlFragment(artifact, { target: "t3", instanceId: "paper" });
    const css = /<style[^>]*>([\s\S]*?)<\/style>/.exec(html)![1];
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const globalPaper = rules.filter(([, selectors, body]) =>
      selectors.split(",").some(s => s.trim() === ".ld-stage") && /background:\s*#fff/i.test(body));
    expect(globalPaper).toHaveLength(0);
  });

  it("retains native tooltips in a static document", () => {
    const html = toHtmlDocument(makeArtifact(), { interactive: false });
    expect(html).not.toMatch(/<script(?![^>]*type="application\/json")|<button\b/);
    const svg = html.match(/<svg\b[\s\S]*?<\/svg>/)![0];
    expect(svg).toMatch(/<title>Reader[^<]*<\/title>/);
  });

  it("keeps static content out of the keyboard tab order", () => {
    const html = toHtmlDocument(makeArtifact(), { interactive: false });
    expect(html.match(/<svg\b[\s\S]*?<\/svg>/)![0]).not.toMatch(/tabindex="0"|role="button"/);
  });

  it("omits empty drawer/tooltip markup and gates pointer affordances when no objects have details", () => {
    const scene = new Scene({ target: "t3-html" });
    const shape = scene.ellipse(0, 0, 90, 40);
    scene.group([shape]).withBindingTarget(shape).withSemanticId({ kind: "node", id: "bare", title: "Visitor arrives" });
    const html = toHtmlDocument(scene.renderHtml({ title: "Bare" }).artifact, { target: "t3" });
    expect(html).not.toContain('class="ld-drawer"');
    expect(html).not.toContain('class="ld-tooltip"');
    expect(html).not.toContain("No additional details available.");
    expect(html).toContain('.ld-hit[data-ld-clickable="true"]');
    expect(html).toContain(":focus-visible");
    expect(html).toContain("cursor: default;");
    expect(html).toContain("hasDetails(o)");
    expect(html).toContain("tipSummary(o)");
  });

  it("initializes and runs the viewer script without runtime or whitespace-regex errors", () => {
    const script = buildViewerScript();
    expect(script).toContain("/\\s+/g");
    expect(script).not.toContain("/s+/g");
    expect(script).not.toContain("d.createElement");
    expect(script).toContain("document.createElement");

    const makeEl = (tag: string, attrs: Record<string, string> = {}) => {
      const listeners = new Map<string, Array<(e: any) => void>>();
      const classes = new Set<string>();
      const attrMap = new Map<string, string>(Object.entries(attrs));
      let rawText = "";
      let rawHtml = "";
      const el: any = {
        tagName: tag.toUpperCase(),
        style: {},
        hidden: false,
        clientWidth: 400,
        clientHeight: 200,
        scrollLeft: 0,
        offsetWidth: 160,
        offsetHeight: 36,
        dataset: {} as Record<string, string>,
        children: [] as any[],
        classList: {
          add: (...c: string[]) => c.forEach((x) => classes.add(x)),
          remove: (...c: string[]) => c.forEach((x) => classes.delete(x)),
          toggle: (c: string, force?: boolean) => {
            const on = force === undefined ? !classes.has(c) : force;
            if (on) classes.add(c); else classes.delete(c);
            return on;
          },
          contains: (c: string) => classes.has(c),
        },
        getAttribute: (k: string) => attrMap.get(k) ?? null,
        setAttribute: (k: string, v: string) => attrMap.set(k, String(v)),
        addEventListener: (t: string, fn: (e: any) => void) => {
          const list = listeners.get(t) ?? [];
          list.push(fn);
          listeners.set(t, list);
        },
        dispatchEvent: (t: string, ev: any = {}) => {
          for (const fn of listeners.get(t) ?? []) fn({ preventDefault() {}, ...ev });
        },
        appendChild: (c: any) => { el.children.push(c); return c; },
        getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 32, width: 120, height: 32 }),
        matches: (sel: string) => {
          if (sel === ":focus-visible") return false;
          let rest = sel.trim();
          const tagMatch = /^[a-zA-Z]+/.exec(rest);
          if (tagMatch) {
            if (el.tagName !== tagMatch[0].toUpperCase()) return false;
            rest = rest.slice(tagMatch[0].length);
          }
          for (const m of rest.matchAll(/\.([A-Za-z0-9_-]+)/g)) {
            if (!classes.has(m[1])) return false;
          }
          for (const m of rest.matchAll(/\[([A-Za-z0-9_-]+)(?:="([^"]*)")?\]/g)) {
            if (m[2] === undefined ? !attrMap.has(m[1]) : attrMap.get(m[1]) !== m[2]) return false;
          }
          return true;
        },
        querySelectorAll: (sel: string) => {
          const parts = sel.split(",").map((s) => s.trim());
          const out: any[] = [];
          const visit = (node: any) => {
            for (const c of node.children) {
              if (parts.some((p) => c.matches(p))) out.push(c);
              visit(c);
            }
          };
          visit(el);
          return out;
        },
        querySelector: (sel: string) => el.querySelectorAll(sel)[0] ?? null,
        get textContent() { return rawText; },
        set textContent(v: string) { rawText = String(v ?? ""); },
        get innerHTML() { return rawHtml; },
        set innerHTML(v: string) {
          rawHtml = String(v ?? "");
          rawText = rawHtml.replace(/<[^>]+>/g, " ");
        },
      };
      if (attrs.class) attrs.class.split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
      return el;
    };

    const fakeDoc: any = makeEl("document");
    fakeDoc.readyState = "complete";
    fakeDoc.documentElement = makeEl("html");
    fakeDoc.createElement = (tag: string) => makeEl(tag);

    const root = makeEl("div", { class: "ld-root", "data-ld-instance": "sample" });
    const blk = makeEl("div", { class: "ld-page-block" });
    const stage = makeEl("div", { class: "ld-stage" });
    const svg = makeEl("svg", { class: "ld-svg", viewBox: "0 0 400 200" });

    const detObj = makeEl("g", { "data-locus-object": "node:det" });
    const mdObj = makeEl("g", { "data-locus-object": "node:mdOnly" });
    const bareObj = makeEl("g", { "data-locus-object": "node:bare" });
    const dirObj = makeEl("g", { "data-locus-object": "node:dir" });
    const childObj = makeEl("g", { "data-locus-object": "node:child" });
    const detHit = makeEl("rect", { class: "ld-hit", "data-locus-hit": "node:det" });
    const mdHit = makeEl("rect", { class: "ld-hit", "data-locus-hit": "node:mdOnly" });
    const bareHit = makeEl("ellipse", { class: "ld-hit", "data-locus-hit": "node:bare" });
    const dirHit = makeEl("rect", { class: "ld-hit", "data-locus-hit": "node:dir" });
    for (const child of [detObj, mdObj, bareObj, dirObj, childObj, detHit, mdHit, bareHit, dirHit]) svg.appendChild(child);

    const tip = makeEl("div", { class: "ld-tooltip" });
    tip.hidden = true;
    const tipTitle = makeEl("div", { class: "ld-tooltip-title" });
    const tipSummaryEl = makeEl("div", { class: "ld-tooltip-summary" });
    tipSummaryEl.hidden = true;
    tip.appendChild(tipTitle);
    tip.appendChild(tipSummaryEl);

    stage.appendChild(svg);
    stage.appendChild(tip);

    const drawer = makeEl("aside", { class: "ld-drawer" });
    drawer.hidden = true;
    const dT = makeEl("h3", { class: "ld-drawer-title" });
    const dK = makeEl("span", { class: "ld-drawer-kind" });
    const dR = makeEl("span", { class: "ld-drawer-role" });
    const dF = makeEl("button", { class: "ld-drawer-fold" });
    const dC = makeEl("button", { class: "ld-drawer-copy" });
    const dX = makeEl("button", { class: "ld-drawer-close" });
    const dB = makeEl("div", { class: "ld-drawer-body" });
    const dSrc = makeEl("div", { class: "ld-sources" });
    for (const child of [dT, dK, dR, dF, dC, dX, dB, dSrc]) drawer.appendChild(child);

    const dataScript = makeEl("script", { class: "ld-data" });
    dataScript.textContent = JSON.stringify({
      pageId: "page-1",
      viewBox: [0, 0, 400, 200],
      minFontSize: 14,
      objects: {
        "node:det": { id: "det", kind: "node", title: "Node", summary: "Nodes", detailsHtml: "<p>Docs</p>" },
        "node:mdOnly": { id: "mdOnly", kind: "node", title: "Docs", detailsHtml: "<p>Handles   requests</p>" },
        "node:bare": { id: "bare", kind: "node", title: "Visitor arrives" },
        "node:dir": { id: "dir", kind: "node", title: "src/" },
        "node:child": { id: "child", kind: "node", title: "index.ts" },
      },
      adjacency: {},
      branches: { "node:dir": ["node:child"] },
    });

    blk.appendChild(stage);
    blk.appendChild(drawer);
    blk.appendChild(dataScript);
    root.appendChild(blk);
    fakeDoc.appendChild(root);

    new Function("document", "window", "navigator", "ResizeObserver", script)(fakeDoc, {}, {}, undefined);

    expect(detHit.dataset.ldClickable).toBe("true");
    expect(detHit.getAttribute("tabindex")).toBe("0");
    detHit.dispatchEvent("mouseenter");
    expect(tip.hidden).toBe(false);
    expect(tipTitle.textContent).toBe("Node");
    expect(tipSummaryEl.textContent).toBe("Nodes");
    detHit.dispatchEvent("click");
    expect(drawer.hidden).toBe(false);
    expect(dB.innerHTML).toBe("<p>Docs</p>");
    dX.dispatchEvent("click");
    detHit.dispatchEvent("mouseleave");
    expect(drawer.hidden).toBe(true);
    expect(tip.hidden).toBe(true);

    mdHit.dispatchEvent("mouseenter");
    expect(tip.hidden).toBe(false);
    expect(tipSummaryEl.textContent).toBe("Handles requests");
    mdHit.dispatchEvent("mouseleave");
    expect(tip.hidden).toBe(true);

    expect(bareHit.dataset.ldClickable).toBeUndefined();
    expect(bareHit.getAttribute("tabindex")).toBeNull();
    bareHit.dispatchEvent("mouseenter");
    bareHit.dispatchEvent("click");
    expect(tip.hidden).toBe(true);
    expect(drawer.hidden).toBe(true);

    expect(dirHit.dataset.ldClickable).toBe("true");
    expect(dirHit.getAttribute("aria-expanded")).toBe("true");
    dirHit.dispatchEvent("click");
    expect(dirHit.getAttribute("aria-expanded")).toBe("false");
    expect(childObj.classList.contains("ld-folded")).toBe(true);
    expect(drawer.hidden).toBe(true);
  });

  it("rejects non-finite coordinates and nonpositive viewBox dimensions during packaging", () => {
    for (const box of [[0, 0, NaN, 20], [0, 0, 10, 0], [Infinity, 0, 10, 20]] as const) {
      const artifact = makeArtifact();
      artifact.pages[0].viewBox = [...box];
      expect(() => toHtmlDocument(artifact)).toThrow(/viewBox|geometry|page/i);
    }
  });

  it("rejects invalid instance IDs and unsupported artifact versions", () => {
    const artifact = makeArtifact();
    for (const id of ["", "42", "with space", "x".repeat(65)]) {
      expect(() => toHtmlFragment(artifact, { instanceId: id })).toThrow(/instanceId/);
      expect(() => toHtmlDocument(artifact, { instanceId: id })).toThrow(/instanceId/);
    }
    const next = { ...artifact, version: 2 } as unknown as HtmlDiagramArtifact;
    expect(() => toHtmlDocument(next)).toThrow(/version/i);
    expect(() => toHtmlFragment(next, { instanceId: "valid" })).toThrow(/version/i);
  });
});

describe("untrusted scene content", () => {
  it("preserves raw title, summary and details as data across HTML parsing boundaries", () => {
    const literal = "</script><script>alert(1)</script>";
    const artifact = makeArtifact(literal, literal);
    for (const target of ["t3", "standalone"] as const) {
      const html = toHtmlDocument(artifact, { target });
      expect(html.includes(literal)).toBe(false);
      expect(dataFrom(html).objects["node:reader"]).toMatchObject({
        title: literal, summary: literal, details: literal,
      });
      expect(dataFrom(html).objects["node:reader"].detailsHtml).toContain("&lt;script&gt;");
      expect(artifact.pages[0].svg).toContain("&lt;/script&gt;");
    }
  });

  it("preserves CommonMark link labels and admits permitted destinations", () => {
    const md = "[JS](javascript:example) [inline](data:text/plain,example) [guide](https://example.org/guide)";
    const html = makeArtifact("Links", md).pages[0].objects["node:reader"].detailsHtml!;
    expect(html).toContain("JS");
    expect(html).toContain("inline");
    expect(html.match(/<a\b/g)).toHaveLength(1);
    expect(html).toContain('href="https://example.org/guide"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it.each([
    ["script element", "<script/>"],
    ["event handler", '<g onload=""/>'],
    ["foreign object", "<foreignObject/>"],
    ["script URI", '<use href="javascript:example"/>'],
    ["remote paint on an allowed element", '<path fill="url(https://evil.example/x.svg)"/>'],
    ["remote image", '<image href="https://evil.example/x.svg"/>'],
  ])("drops the entire embedded icon containing %s", (_, content) => {
    const scene = new Scene();
    const svg = '<svg viewBox="0 0 8 8"><circle fill="currentColor" r="3"/>' + content + "</svg>";
    scene.embedImageData(Buffer.from(svg), 0, 0, 8, 8);
    const { artifact, diagnostics } = scene.renderHtml();
    expect(diagnostics.map(d => d.code)).toContain("HTML_INVALID_IMAGE");
    expect(artifact.pages[0].svg).not.toMatch(/<symbol\b|<image\b|<use\b/);
    expect(Object.keys(artifact.resources)).toEqual([]);
  });

  it.each(["image/png", "image/svg+xml"])("rejects bytes inconsistent with declared %s type", mimeType => {
    const scene = new Scene();
    scene.embedImageData(Buffer.from("plain text"), 0, 0, 8, 8, { mimeType });
    const { artifact, diagnostics } = scene.renderHtml();
    expect(diagnostics.map(d => d.code)).toEqual(["HTML_INVALID_IMAGE"]);
    expect(Object.keys(artifact.resources)).toEqual([]);
  });
});
