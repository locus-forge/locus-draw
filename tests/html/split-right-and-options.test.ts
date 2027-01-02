import { describe, expect, it } from "vitest";
import * as layout from "../../src/authoring/layout.js";
import { nodeCard } from "../../src/authoring/node.js";
import { Scene } from "../../src/authoring/scene.js";
import { toHtmlDocument, toHtmlFragment } from "../../src/html/index.js";
import { buildViewerScript } from "../../src/html/viewerScript.js";

function makeDashboardScene({ nested = false } = {}) {
  const scene = new Scene({ target: "t3-html", seed: 42 });
  const rootRect = scene.rect(0, 0, 180, 64, { color: "#1d4ed8" });
  const rootText = scene.text(12, 16, "State Root", { size: 15, textRole: "title" });
  scene
    .group([rootRect, rootText])
    .withBindingTarget(rootRect)
    .withSemanticId({
      kind: "node",
      id: "root",
      title: "State Root",
      role: "default",
      breadcrumb: ["Workspace", "Root"],
      kindLabel: "Epic",
      statusLabel: "Active",
    });

  const childRect = scene.rect(240, 0, 180, 64, { color: "#15803d" });
  const childText = scene.text(252, 16, "HTML Split Viewer", { size: 15, textRole: "title" });
  scene
    .group([childRect, childText])
    .withBindingTarget(childRect)
    .withSemanticId({
      kind: "node",
      id: "viewer",
      title: "HTML Split Viewer",
      role: "added",
      parentId: "root",
      breadcrumb: ["Workspace", "Root", "P2"],
      kindLabel: "Feature",
      statusLabel: "In Progress",
    });

  if (nested) {
    const leaf = scene.rect(480, 0, 180, 64);
    scene.group([leaf]).withBindingTarget(leaf).withSemanticId({
      kind: "node", id: "leaf", title: "Nested view", parentId: "viewer",
    });
  }

  const edgeArrow = scene.arrow([[180, 32], [240, 32]], { color: "#d97706" });
  scene.registerBinding({
    target: { kind: "edge", id: "dep" },
    title: "Blocks release",
    elementIds: [String(edgeArrow.id)],
    anchorId: String(edgeArrow.id),
    role: "risk",
    endpoints: { from: "root", to: "viewer" },
    kindLabel: "Dependency",
    statusLabel: "Tracked",
  });

  const { artifact, diagnostics } = scene.renderHtml({
    title: "Project State",
    details: [
      {
        target: { kind: "node", id: "root" },
        summary: "Top-level architecture summary",
        details: "Tracks **Step 1** deliverables.",
        detailsFormat: "commonmark-v1",
        sources: ["state/architecture.yaml", "docs/contracts/api.md"],
      },
      {
        target: { kind: "node", id: "viewer" },
        summary: "Master-detail split layout",
        details: "Adds `split-right`, `locale`, and `headerMeta`.",
        detailsFormat: "commonmark-v1",
        statusLabel: "Ready for QA",
        sources: ["src/html/package.ts"],
      },
      {
        target: { kind: "edge", id: "dep" },
        summary: "Step 1 must merge before Step 2",
      },
    ],
  });

  expect(diagnostics).toEqual([]);
  return { scene, artifact };
}

function dataFrom(html: string) {
  const match = /<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(html);
  expect(match).toBeTruthy();
  return JSON.parse(match![1]);
}

function makeFakeDomEnv() {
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
      value: "",
      clientWidth: 640,
      clientHeight: 320,
      scrollLeft: 0,
      offsetWidth: 180,
      offsetHeight: 40,
      dataset: {} as Record<string, string>,
      children: [] as any[],
      classList: {
        add: (...c: string[]) => c.forEach((x) => classes.add(x)),
        remove: (...c: string[]) => c.forEach((x) => classes.delete(x)),
        toggle: (c: string, force?: boolean) => {
          const on = force === undefined ? !classes.has(c) : force;
          if (on) classes.add(c);
          else classes.delete(c);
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
        for (const fn of listeners.get(t) ?? []) {
          fn({ preventDefault() {}, stopPropagation() {}, ...ev });
        }
      },
      appendChild: (c: any) => {
        el.children.push(c);
        return c;
      },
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
      get textContent() {
        return rawText;
      },
      set textContent(v: string) {
        rawText = String(v ?? "");
        if (rawText === "") el.children = [];
      },
      get innerHTML() {
        return rawHtml;
      },
      set innerHTML(v: string) {
        rawHtml = String(v ?? "");
        rawText = rawHtml.replace(/<[^>]+>/g, " ");
      },
    };
    if (attrs.class) attrs.class.split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
    return el;
  };
  return makeEl;
}

describe("HTML viewer layout, initialSelection, headerMeta, locale, and structured metadata", () => {
  it("preserves stacked layout and English defaults when new options are omitted", () => {
    const { artifact } = makeDashboardScene();
    const html = toHtmlDocument(artifact, { target: "t3" });
    expect(html).toContain('lang="en"');
    expect(html).toContain('data-ld-layout="stacked"');
    expect(html).toContain('data-ld-locale="en"');
    expect(html).not.toContain('class="ld-split"');
    expect(html).not.toContain('class="ld-drawer-search"');
    expect(html).not.toContain('class="ld-header-meta"');
    expect(html).toContain('<aside class="ld-drawer" hidden');
    const payload = dataFrom(html);
    expect(payload.layout).toBe("stacked");
    expect(payload.locale).toBe("en");
    expect(payload.initialSelection).toBeUndefined();
  });

  it("renders split-right layout with responsive CSS and preserves T3 html_render constraints", () => {
    const { artifact } = makeDashboardScene();
    for (const target of ["t3", "standalone"] as const) {
      const html = toHtmlDocument(artifact, { target, layout: "split-right" });
      expect(html).toContain('data-ld-layout="split-right"');
      expect(html).toContain('class="ld-page-block ld-page-split"');
      expect(html).toContain('class="ld-split"');
      expect(html).toContain('class="ld-canvas-pane"');
      expect(html).toContain('class="ld-drawer-search"');
      expect(html).toContain('class="ld-search-input"');
      expect(html).toContain('class="ld-drawer-empty"');
      expect(html).not.toContain('<aside class="ld-drawer" hidden');

      const css = /<style[^>]*>([\s\S]*?)<\/style>/.exec(html)![1];
      expect(css).not.toMatch(/\d(?:[dls]?vh)\b/i);
      expect(css).toContain("grid-template-columns:");
      expect(css).toContain("position: sticky;");
      expect(css).toContain("@media (max-width: 640px)");
      expect(css).toContain("position: static;");

      if (target === "t3") {
        expect(html).not.toMatch(/<header\b|<h1\b/);
        expect(css).not.toMatch(/html\s*,\s*body[^{]*\{[^}]*(?:min-)?height:\s*100%/);
      } else {
        expect(html).toContain('<main class="ld-page" data-ld-layout="split-right">');
      }
    }
  });

  it("supports initialSelection as object or string and ignores unknown targets cleanly", () => {
    const { artifact } = makeDashboardScene();

    const byObj = toHtmlDocument(artifact, {
      target: "t3",
      layout: "split-right",
      initialSelection: { kind: "node", id: "root" },
    });
    expect(dataFrom(byObj).initialSelection).toBe("node:root");
    expect(byObj).toContain('<h3 class="ld-drawer-title">State Root</h3>');
    expect(byObj).toContain('<span class="ld-badge ld-drawer-kind">Epic</span>');
    expect(byObj).toContain('<span class="ld-badge ld-drawer-status" data-ld-role="default">Active</span>');
    expect(byObj).toContain('<span class="ld-crumb">Workspace</span>');
    expect(byObj).toContain("<strong>Step 1</strong>");
    expect(byObj).toContain("state/architecture.yaml");
    expect(byObj).toContain('<div class="ld-drawer-empty" hidden>');

    const byBareId = toHtmlDocument(artifact, {
      target: "t3",
      layout: "split-right",
      initialSelection: "viewer",
    });
    expect(dataFrom(byBareId).initialSelection).toBe("node:viewer");
    expect(byBareId).toContain('<h3 class="ld-drawer-title">HTML Split Viewer</h3>');
    // Details statusLabel overrides binding statusLabel
    expect(byBareId).toContain("Ready for QA");
    expect(byBareId).not.toContain(">In Progress<");

    const byEdge = toHtmlDocument(artifact, {
      target: "t3",
      initialSelection: { kind: "edge", id: "dep" },
    });
    expect(dataFrom(byEdge).initialSelection).toBe("edge:dep");
    expect(byEdge).toContain('<h3 class="ld-drawer-title">Blocks release</h3>');
    expect(byEdge).toContain('<span class="ld-badge ld-drawer-kind">Dependency</span>');

    const byUnknown = toHtmlDocument(artifact, {
      target: "t3",
      layout: "split-right",
      initialSelection: "does-not-exist",
    });
    expect(dataFrom(byUnknown).initialSelection).toBeUndefined();
    expect(byUnknown).toContain('<div class="ld-drawer-empty">');
    expect(byUnknown).toContain('<div class="ld-drawer-content" hidden>');
  });

  it("keeps static split-right documents button-free and script-free while rendering initialSelection", () => {
    const { artifact } = makeDashboardScene();
    const html = toHtmlDocument(artifact, {
      target: "t3",
      layout: "split-right",
      interactive: false,
      initialSelection: "root",
    });
    expect(html).not.toMatch(/<script(?![^>]*type="application\/json")|<button\b|<input\b/);
    expect(html).toContain('<h3 class="ld-drawer-title">State Root</h3>');
    expect(html).toContain("state/architecture.yaml");
  });

  it("renders escaped headerMeta in standalone headers, T3 documents, and fragments", () => {
    const { artifact } = makeDashboardScene();
    const meta = 'state/map.yaml @ abc1234 "<tag>&"';

    const standalone = toHtmlDocument(artifact, { target: "standalone", headerMeta: meta });
    expect(standalone).toContain('class="ld-doc-heading"');
    expect(standalone).toContain('class="ld-header-meta"');
    expect(standalone).not.toContain('class="ld-meta-bar"');
    expect(standalone).toContain("&quot;&lt;tag&gt;&amp;&quot;");
    expect(standalone).not.toContain("<tag>");

    const t3 = toHtmlDocument(artifact, { target: "t3", headerMeta: meta });
    expect(t3).toContain('class="ld-meta-bar"');
    expect(t3).toContain('class="ld-header-meta"');
    expect(t3).not.toMatch(/<header\b|<h1\b/);
    expect(t3).toContain("&quot;&lt;tag&gt;&amp;&quot;");

    const frag = toHtmlFragment(artifact, { instanceId: "dash", target: "t3", headerMeta: "rev 9f2a10" });
    expect(frag).toContain('class="ld-meta-bar"');
    expect(frag).toContain(">rev 9f2a10<");
  });

  it("localizes built-in viewer strings for locale: 'ru' and preserves explicit lang override", () => {
    // A nested branch makes the fold-all control visible.
    const { artifact } = makeDashboardScene({ nested: true });
    const ruDoc = toHtmlDocument(artifact, {
      target: "standalone",
      layout: "split-right",
      locale: "ru",
    });
    expect(ruDoc).toContain('<html lang="ru" data-ld-locale="ru">');
    expect(ruDoc).toContain('data-ld-locale="ru"');
    // The viewer script includes both dictionaries regardless of the active locale.
    const markup = (html: string) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
    const russian = markup(ruDoc);
    expect(russian).toContain('title="Тема: Авто"');
    expect(russian).toContain('title="Вписать в область"');
    expect(russian).toContain('aria-label="Свернуть все ветки"');
    expect(russian).toContain('placeholder="Поиск по объектам..."');
    expect(russian).toContain(">Инспектор<");
    expect(russian).toContain(">Выберите узел или связь для просмотра подробностей.<");
    expect(russian).toContain(">Источники<");
    expect(russian).toContain(">Копировать<");
    expect(russian).toContain(">Добавлено<");
    expect(russian).toContain(">Риск<");
    const english = markup(toHtmlDocument(artifact, { target: "standalone", layout: "split-right" }));
    expect(english).toContain('placeholder="Filter objects..."');
    expect(english).not.toMatch(/\p{Script=Cyrillic}/u);

    const explicitLang = toHtmlDocument(artifact, {
      target: "t3",
      locale: "ru",
      lang: "ru-RU",
    });
    expect(explicitLang).toContain('<html lang="ru-RU">');
    expect(explicitLang).toContain('data-ld-locale="ru"');
  });

  it("enriches nodeCard auto-bindings when block.withSemanticId attaches structured metadata without clobbering title", () => {
    const scene = new Scene({ target: "t3-html", seed: 15 });
    const card = nodeCard(scene, { id: "root", x: 0, y: 0, width: 200, title: "State Root", color: "default" });
    card.block.withSemanticId({
      kind: "node",
      id: "root",
      breadcrumb: ["Workspace", "State"],
      kindLabel: "Epic",
      statusLabel: "Active",
    });
    const { artifact, diagnostics } = scene.renderHtml({ title: "Enriched Card" });
    expect(diagnostics).toEqual([]);
    expect(artifact.pages[0].objects["node:root"]).toMatchObject({
      title: "State Root",
      breadcrumb: ["Workspace", "State"],
      kindLabel: "Epic",
      statusLabel: "Active",
    });

    // Disjoint automatic block with duplicate key warns and does not overwrite the original nodeCard binding
    const other = scene.rect(240, 0, 100, 40);
    scene.group([other]).withSemanticId({ kind: "node", id: "root", title: "Collision" });
    const collided = scene.renderHtml({ title: "Collision Check" });
    expect(collided.diagnostics.map((d) => d.code)).toContain("HTML_DUPLICATE_BINDING");
    expect(collided.artifact.pages[0].objects["node:root"].title).toBe("State Root");
  });

  it("escapes untrusted XSS strings in structured metadata, sources, and initialSelection and supports embed target", () => {
    const payload = '<script>alert("x")</script>&"';
    const scene = new Scene({ target: "t3-html", seed: 9 });
    const rect = scene.rect(0, 0, 100, 40);
    scene.group([rect]).withBindingTarget(rect).withSemanticId({
      kind: "node",
      id: "xss",
      title: "Safe",
      breadcrumb: [payload, "child"],
      kindLabel: payload,
      statusLabel: payload,
    });
    const { artifact } = scene.renderHtml({
      details: [{ target: { kind: "node", id: "xss" }, sources: [payload] }],
    });
    const html = toHtmlDocument(artifact, {
      target: "standalone",
      layout: "split-right",
      initialSelection: "xss",
      headerMeta: payload,
    });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&quot;");
    // Prototype key names in initialSelection never resolve
    const protoHtml = toHtmlDocument(artifact, { target: "t3", initialSelection: "toString" });
    expect(dataFrom(protoHtml).initialSelection).toBeUndefined();
    // Standalone header-meta CSS includes fallbacks outside .ld-root
    const css = /<style[^>]*>([\s\S]*?)<\/style>/.exec(html)![1];
    expect(css).toContain("var(--ld-code-bg, var(--code-background");
    expect(css).toContain("var(--ld-font-mono, var(--font-mono");

    // Embed target honors split-right, headerMeta, and initialSelection without inline style/script by default
    const embed = toHtmlFragment(artifact, {
      instanceId: "emb",
      target: "embed",
      layout: "split-right",
      headerMeta: "state/file.yaml",
      initialSelection: "xss",
    });
    expect(embed).toContain('data-ld-layout="split-right"');
    expect(embed).toContain('class="ld-header-meta"');
    expect(embed).not.toContain("<style");
    expect(embed).not.toMatch(/<script(?![^>]*type="application\/json")/);
  });

  it("keeps structured inspector metadata out of Excalidraw JSON", () => {
    const { scene, artifact } = makeDashboardScene();
    const rawJson = JSON.stringify(scene.toObject());
    expect(rawJson).not.toContain("breadcrumb");
    expect(rawJson).not.toContain("kindLabel");
    expect(rawJson).not.toContain("statusLabel");
    expect(artifact.pages[0].objects["node:root"]).toMatchObject({
      breadcrumb: ["Workspace", "Root"],
      kindLabel: "Epic",
      statusLabel: "Active",
    });
  });

  it("hydrates split-right initialSelection, structured metadata, search filter, and Russian runtime labels", () => {
    const script = buildViewerScript();
    const makeEl = makeFakeDomEnv();
    const fakeDoc: any = makeEl("document");
    fakeDoc.readyState = "complete";
    fakeDoc.documentElement = makeEl("html");
    fakeDoc.documentElement.dataset.ldLocale = "ru";
    fakeDoc.createElement = (tag: string) => makeEl(tag);

    const themeBtn = makeEl("button", { class: "ld-theme-toggle", "data-ld-theme-toggle": "" });
    themeBtn.dataset.ldLocale = "ru";
    themeBtn.textContent = "Тема: Авто";
    fakeDoc.appendChild(themeBtn);

    const root = makeEl("div", { class: "ld-root", "data-ld-instance": "dash", "data-ld-locale": "ru" });
    root.dataset.ldLocale = "ru";
    const blk = makeEl("div", { class: "ld-page-block ld-page-split" });
    const stage = makeEl("div", { class: "ld-stage" });
    const svg = makeEl("svg", { class: "ld-svg", viewBox: "0 0 400 200" });

    const rootObj = makeEl("g", { "data-locus-object": "node:root" });
    const childObj = makeEl("g", { "data-locus-object": "node:viewer" });
    const rootHit = makeEl("rect", { class: "ld-hit", "data-locus-hit": "node:root" });
    const childHit = makeEl("rect", { class: "ld-hit", "data-locus-hit": "node:viewer" });
    for (const c of [rootObj, childObj, rootHit, childHit]) svg.appendChild(c);

    const foldAllBtn = makeEl("button", {
      class: "ld-tb-btn ld-tb-round ld-tb-branch",
      "data-ld-branches-toggle": "collapse",
    });
    const foldIcon = makeEl("svg", { class: "ld-tb-icon ld-tb-icon-collapse" });
    foldAllBtn.appendChild(foldIcon);
    const roleChip = makeEl("button", { class: "ld-chip", "data-ld-role": "added" });
    roleChip.dataset.ldRole = "added";
    stage.appendChild(svg);
    stage.appendChild(foldAllBtn);

    const drawer = makeEl("aside", { class: "ld-drawer" });
    const searchIn = makeEl("input", { class: "ld-search-input" });
    const searchSt = makeEl("span", { class: "ld-search-status" });
    searchSt.hidden = true;
    const dEmpty = makeEl("div", { class: "ld-drawer-empty" });
    const dCont = makeEl("div", { class: "ld-drawer-content" });
    const dCrumb = makeEl("div", { class: "ld-drawer-breadcrumb" });
    const dT = makeEl("h3", { class: "ld-drawer-title" });
    const dK = makeEl("span", { class: "ld-drawer-kind" });
    const dSt = makeEl("span", { class: "ld-drawer-status" });
    const dR = makeEl("span", { class: "ld-drawer-role" });
    const dF = makeEl("button", { class: "ld-drawer-fold" });
    const dC = makeEl("button", { class: "ld-drawer-copy" });
    const dX = makeEl("button", { class: "ld-drawer-close" });
    const dB = makeEl("div", { class: "ld-drawer-body" });
    const dSrcWrap = makeEl("div", { class: "ld-sources-section" });
    const dSrc = makeEl("div", { class: "ld-sources" });
    dSrcWrap.appendChild(dSrc);
    for (const c of [dCrumb, dT, dK, dSt, dR, dF, dC, dX, dB, dSrcWrap]) dCont.appendChild(c);
    for (const c of [searchIn, searchSt, dEmpty, dCont]) drawer.appendChild(c);

    const dataScript = makeEl("script", { class: "ld-data" });
    dataScript.textContent = JSON.stringify({
      pageId: "page-1",
      viewBox: [0, 0, 400, 200],
      minFontSize: 14,
      layout: "split-right",
      locale: "ru",
      initialSelection: "node:root",
      objects: {
        "node:root": {
          id: "root",
          kind: "node",
          title: "State Root",
          role: "default",
          breadcrumb: ["Workspace", "Root"],
          kindLabel: "Epic",
          statusLabel: "Active",
          detailsHtml: "<p>Summary</p>",
          sources: ["state/root.yaml"],
        },
        "node:viewer": {
          id: "viewer",
          kind: "node",
          title: "Viewer",
          role: "added",
          summary: "Split layout details",
        },
      },
      adjacency: {},
      branches: { "node:root": ["node:viewer"] },
    });

    blk.appendChild(stage);
    blk.appendChild(roleChip);
    blk.appendChild(drawer);
    blk.appendChild(dataScript);
    root.appendChild(blk);
    fakeDoc.appendChild(root);

    new Function("document", "window", "navigator", "ResizeObserver", script)(fakeDoc, {}, {}, undefined);

    // Initial selection opens automatically with structured metadata
    expect(drawer.hidden).toBe(false);
    expect(dEmpty.hidden).toBe(true);
    expect(dCont.hidden).toBe(false);
    expect(rootHit.classList.contains("ld-active")).toBe(true);
    expect(dT.textContent).toBe("State Root");
    expect(dK.textContent).toBe("Epic");
    expect(dSt.textContent).toBe("Active");
    expect(dSt.hidden).toBe(false);
    expect(dCrumb.hidden).toBe(false);
    expect(dCrumb.children.map((c: any) => c.textContent)).toEqual(["Workspace", "/", "Root"]);
    expect(dSrcWrap.hidden).toBe(false);
    expect(dF.textContent).toBe("Свернуть ветку");

    // Switching to an object without kindLabel/statusLabel/breadcrumb falls back cleanly
    childHit.dispatchEvent("click");
    expect(dT.textContent).toBe("Viewer");
    expect(dK.textContent).toBe("узел");
    expect(dSt.hidden).toBe(true);
    expect(dCrumb.hidden).toBe(true);
    expect(dSrcWrap.hidden).toBe(true);

    // Search composes with active legend role filter
    roleChip.dispatchEvent("click");
    expect(rootObj.classList.contains("ld-dimmed")).toBe(true);
    expect(childObj.classList.contains("ld-dimmed")).toBe(false);
    searchIn.value = "epic";
    searchIn.dispatchEvent("input");
    // "epic" matches root (role: "default"), which is excluded by active role: "added" filter
    expect(searchSt.hidden).toBe(false);
    expect(rootObj.classList.contains("ld-dimmed")).toBe(true);
    expect(childObj.classList.contains("ld-dimmed")).toBe(true);
    // Clear role chip so "epic" matches root again
    roleChip.dispatchEvent("click");
    expect(rootObj.classList.contains("ld-dimmed")).toBe(false);
    expect(childObj.classList.contains("ld-dimmed")).toBe(true);
    expect(searchSt.hidden).toBe(true);

    searchIn.dispatchEvent("keydown", { key: "Enter" });
    expect(dT.textContent).toBe("State Root");

    searchIn.value = "nonexistent-xyz";
    searchIn.dispatchEvent("input");
    expect(searchSt.hidden).toBe(false);
    expect(searchSt.textContent).toBe("Совпадений не найдено");

    searchIn.dispatchEvent("keydown", { key: "Escape" });
    expect(searchIn.value).toBe("");
    expect(searchSt.hidden).toBe(true);
    expect(childObj.classList.contains("ld-dimmed")).toBe(false);

    // Closing drawer in split-right keeps drawer visible and shows empty state
    dX.dispatchEvent("click");
    expect(drawer.hidden).toBe(false);
    expect(dEmpty.hidden).toBe(false);
    expect(dCont.hidden).toBe(true);
    expect(rootHit.classList.contains("ld-active")).toBe(false);

    // The only owner is top-level, so the script hides a stale fold-all button and ignores clicks.
    expect(foldAllBtn.hidden).toBe(true);
    foldAllBtn.dispatchEvent("click");
    expect(foldAllBtn.getAttribute("data-ld-branches-toggle")).toBe("collapse");
    expect(foldAllBtn.getAttribute("aria-label")).toBe("Свернуть все ветки");
    expect(foldAllBtn.children).toHaveLength(1);
    expect(childObj.classList.contains("ld-folded")).toBe(false);

    themeBtn.dispatchEvent("click");
    expect(themeBtn.textContent).toBe("Тема: Светлая");
    themeBtn.dispatchEvent("click");
    expect(themeBtn.textContent).toBe("Тема: Тёмная");
    themeBtn.dispatchEvent("click");
    expect(themeBtn.textContent).toBe("Тема: Авто");
  });
});

describe("automatic binding ownership order and enrichment policy", () => {
  function hitX(markup: string, key: string): number {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`<rect[^>]*data-locus-hit="${escaped}"[^>]*\\bx="([^"]+)"`).exec(markup);
    return match ? Number(match[1]) : Number.NaN;
  }

  function renderHtmlWithData(scene: Scene, options?: Parameters<Scene["renderHtml"]>[0]) {
    const rendered = scene.renderHtml(options);
    const html = toHtmlDocument(rendered.artifact, { target: "t3" });
    return { rendered, html, data: dataFrom(html) };
  }

  it.each(["registerBinding", "nodeCard"] as const)(
    "keeps earlier timelineTree node, details, adjacency, and hit area over a later disjoint %s",
    (competitor) => {
      const scene = new Scene({ target: "t3-html", seed: 10 });
      layout.timelineTree(scene, {
        nodes: [
          { id: "start", title: "Timeline Start", code: "TL-1", summary: "Tree start", time: "2026-04-01" },
          { id: "ship", title: "Timeline Ship", code: "TL-2", summary: "Tree ship", time: "2026-04-03", parents: ["start"] },
        ],
      });
      if (competitor === "registerBinding") {
        const foreignBox = scene.rect(500, 240, 120, 48);
        scene.registerBinding({
          target: { kind: "node", id: "start" },
          title: "Foreign Box",
          elementIds: [String(foreignBox.id)],
          anchorId: String(foreignBox.id),
          content: { code: "FB-1", summary: "Foreign summary" },
        });
      } else {
        nodeCard(scene, { id: "start", x: 500, y: 240, width: 180, title: "Foreign Card", color: "default" });
      }

      const { rendered, html, data } = renderHtmlWithData(scene, {
        title: `Timeline vs ${competitor}`,
        details: [{ target: { kind: "node", id: "start" }, summary: "Updated start note" }],
      });
      expect(rendered.diagnostics.map((d) => d.code)).toContain("HTML_DUPLICATE_BINDING");
      expect(data.objects["node:start"]).toMatchObject({
        title: "Timeline Start",
        code: "TL-1",
        summary: "Updated start note",
      });
      expect(data.adjacency["node:start"]).toEqual(["edge:start--ship", "node:ship"]);
      expect(hitX(html, "node:start")).toBeLessThan(200);
    },
  );

  it.each([
    { scope: "another scene", expectedDuplicates: 1 },
    { scope: "the same scene", expectedDuplicates: 2 },
  ] as const)("keeps original priority when a shared binding object is re-registered in $scope", ({ scope, expectedDuplicates }) => {
    const scene = new Scene({ target: "t3-html", seed: 10 });
    const firstBox = scene.rect(20, 40, 120, 48);
    const sharedBinding = {
      target: { kind: "node" as const, id: "start" },
      title: "First Scene Box",
      elementIds: [String(firstBox.id)],
      anchorId: String(firstBox.id),
      content: { code: "S1", summary: "First summary" },
    };
    scene.registerBinding(sharedBinding);
    const collidingBox = scene.rect(500, 240, 140, 60);
    scene.group([collidingBox]).withBindingTarget(collidingBox).withSemanticId({
      kind: "node",
      id: "start",
      title: "Colliding Block",
      content: { code: "BLK", summary: "Block summary" },
    });

    const opts = { title: "Scene 1", details: [{ target: { kind: "node" as const, id: "start" }, summary: "Scene 1 note" }] };
    const before = renderHtmlWithData(scene, opts);
    const beforeX = hitX(before.html, "node:start");
    expect(before.data.objects["node:start"]).toMatchObject({
      title: "First Scene Box",
      code: "S1",
      summary: "Scene 1 note",
    });
    expect(beforeX).toBeLessThan(200);

    const destination = scope === "another scene" ? new Scene({ target: "t3-html", seed: 20 }) : scene;
    destination.registerBinding(sharedBinding);

    const after = renderHtmlWithData(scene, opts);
    expect(after.data.objects["node:start"]).toEqual(before.data.objects["node:start"]);
    expect(hitX(after.html, "node:start")).toBe(beforeX);
    expect(after.rendered.diagnostics.filter((d) => d.code === "HTML_DUPLICATE_BINDING")).toHaveLength(expectedDuplicates);
  });

  it("preserves a block's original priority when re-refined with the same semantic ID", () => {
    const scene = new Scene({ target: "t3-html", seed: 10 });
    const firstBox = scene.rect(20, 40, 120, 48);
    const block = scene.group([firstBox]).withBindingTarget(firstBox).withSemanticId({
      kind: "node",
      id: "start",
      title: "Initial Block",
      content: { code: "B1", summary: "Initial" },
    });
    const laterForeign = scene.rect(500, 240, 120, 48);
    scene.registerBinding({
      target: { kind: "node", id: "start" },
      title: "Foreign Box",
      elementIds: [String(laterForeign.id)],
      anchorId: String(laterForeign.id),
    });

    const before = renderHtmlWithData(scene, { title: "Before Refine" });
    const beforeX = hitX(before.html, "node:start");
    expect(beforeX).toBeLessThan(200);

    block.withSemanticId({
      kind: "node",
      id: "start",
      title: "Refined Block",
      kindLabel: "Milestone",
      content: { code: "B1-R", summary: "Refined" },
    });

    const after = renderHtmlWithData(scene, { title: "After Refine" });
    expect(after.rendered.diagnostics.map((d) => d.code)).toContain("HTML_DUPLICATE_BINDING");
    expect(after.data.objects["node:start"]).toMatchObject({
      title: "Refined Block",
      code: "B1-R",
      summary: "Refined",
      kindLabel: "Milestone",
    });
    expect(hitX(after.html, "node:start")).toBe(beforeX);
  });

  it.each(["registerBinding", "PlacedBlock"] as const)(
    "assigns fresh priority when a block replaces its semantic key instead of hijacking an earlier %s",
    (ownerKind) => {
      const scene = new Scene({ target: "t3-html", seed: 10 });
      const oldBox = scene.rect(20, 40, 120, 48);
      const renamed = scene.group([oldBox]).withBindingTarget(oldBox).withSemanticId({
        kind: "node",
        id: "old",
        title: "Old Block",
      });
      // ownerBox comes after oldBox in scene.elements so PlacedBlock order tests registration timestamp, not DOM order.
      const ownerBox = scene.rect(500, 240, 140, 60);
      if (ownerKind === "registerBinding") {
        scene.registerBinding({
          target: { kind: "node", id: "new" },
          title: "First Owner",
          elementIds: [String(ownerBox.id)],
          anchorId: String(ownerBox.id),
          content: { code: "NEW-1", summary: "Original owner" },
        });
      } else {
        scene.group([ownerBox]).withBindingTarget(ownerBox).withSemanticId({
          kind: "node",
          id: "new",
          title: "First Owner",
          content: { code: "NEW-1", summary: "Original owner" },
        });
      }
      renamed.withSemanticId({
        kind: "node",
        id: "new",
        title: "Renamed Intruder",
        content: { code: "INTR", summary: "Should not hijack" },
      });

      const { rendered, html, data } = renderHtmlWithData(scene, { title: `Key Replace vs ${ownerKind}` });
      expect(rendered.diagnostics.map((d) => d.code)).toContain("HTML_DUPLICATE_BINDING");
      expect(data.objects["node:old"]).toBeUndefined();
      expect(data.objects["node:new"]).toMatchObject({
        title: "First Owner",
        code: "NEW-1",
        summary: "Original owner",
      });
      expect(hitX(html, "node:new")).toBeGreaterThanOrEqual(450);
    },
  );

  it.each([
    {
      name: "empty elementIds",
      expectedCode: "HTML_STALE_BINDING",
      makeInvalid: () => ({ elementIds: [] as string[] }),
    },
    {
      name: "missing element ID",
      expectedCode: "HTML_STALE_BINDING",
      makeInvalid: () => ({ elementIds: ["nonexistent-element-id"] }),
    },
    {
      name: "duplicate element ID",
      expectedCode: "HTML_DUPLICATE_BINDING",
      makeInvalid: (scene: Scene) => {
        const dup = scene.rect(260, 40, 80, 40);
        return { elementIds: [String(dup.id), String(dup.id)], anchorId: String(dup.id) };
      },
    },
    {
      name: "foreign anchorId outside elementIds",
      expectedCode: "HTML_STALE_BINDING",
      makeInvalid: (scene: Scene) => {
        const owned = scene.rect(260, 40, 80, 40);
        const foreignAnchor = scene.rect(360, 40, 80, 40);
        return { elementIds: [String(owned.id)], anchorId: String(foreignAnchor.id) };
      },
    },
  ])("ignores an early invalid automatic binding ($name) so a valid block beats a later disjoint binding", ({ name, expectedCode, makeInvalid }) => {
    const scene = new Scene({ target: "t3-html", seed: 10 });
    scene.registerBinding({
      target: { kind: "node", id: "start" },
      title: `Invalid (${name})`,
      ...makeInvalid(scene),
    });

    const validBox = scene.rect(20, 40, 120, 48);
    scene.group([validBox]).withBindingTarget(validBox).withSemanticId({
      kind: "node",
      id: "start",
      title: "Valid Block",
      content: { code: "VB-1", summary: "Valid block summary" },
    });

    const laterForeign = scene.rect(500, 240, 120, 48);
    scene.registerBinding({
      target: { kind: "node", id: "start" },
      title: "Later Foreign",
      elementIds: [String(laterForeign.id)],
      anchorId: String(laterForeign.id),
      content: { code: "LF-1", summary: "Foreign summary" },
    });

    const { rendered, html, data } = renderHtmlWithData(scene, {
      title: `Invalid Race: ${name}`,
      details: [{ target: { kind: "node", id: "start" }, summary: "Applied note" }],
    });
    expect(rendered.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: expectedCode, path: "$.autoBindings[0]" }),
        expect.objectContaining({ code: "HTML_DUPLICATE_BINDING", path: "$.autoBindings[1]" }),
      ]),
    );
    expect(data.objects["node:start"]).toMatchObject({
      title: "Valid Block",
      code: "VB-1",
      summary: "Applied note",
    });
    expect(hitX(html, "node:start")).toBeLessThan(200);
  });

  it("preserves existing autoScene -> autoBlocks competing title and content enrichment precedence on the same object", () => {
    // autoScene first, autoBlocks second on the same element
    const sceneFirst = new Scene({ target: "t3-html", seed: 10 });
    const box = sceneFirst.rect(20, 40, 140, 50);
    sceneFirst.registerBinding({
      target: { kind: "node", id: "svc" },
      title: "Scene Title",
      elementIds: [String(box.id)],
      anchorId: String(box.id),
      kindLabel: "Service",
      content: { code: "SC-1", summary: "Scene summary", details: "Scene details" },
    });
    sceneFirst.group([box]).withBindingTarget(box).withSemanticId({
      kind: "node",
      id: "svc",
      title: "Block Title",
      statusLabel: "Active",
      content: { summary: "Block summary" },
    });
    const resFirst = renderHtmlWithData(sceneFirst, { title: "Enrich Scene First" });
    expect(resFirst.rendered.diagnostics).toEqual([]);
    expect(resFirst.data.objects["node:svc"]).toMatchObject({
      title: "Block Title",
      summary: "Block summary",
      kindLabel: "Service",
      statusLabel: "Active",
    });
    expect(resFirst.data.objects["node:svc"].code).toBeUndefined();
    expect(resFirst.data.objects["node:svc"].details).toBeUndefined();

    // autoBlocks first (timelineTree), autoScene second on the same element
    const blockFirst = new Scene({ target: "t3-html", seed: 10 });
    const tree = layout.timelineTree(blockFirst, {
      nodes: [
        { id: "start", title: "Tree Title", code: "TL-1", summary: "Tree summary", time: "2026-04-01" },
        { id: "ship", title: "Tree Ship", time: "2026-04-03", parents: ["start"] },
      ],
    });
    blockFirst.registerBinding({
      target: { kind: "node", id: "start" },
      title: "Scene Title",
      elementIds: [String(tree.nodes.start.dot.id)],
      kindLabel: "Milestone",
      content: { summary: "Scene summary", details: "Scene details" },
    });
    const resBlockFirst = renderHtmlWithData(blockFirst, { title: "Enrich Block First" });
    expect(resBlockFirst.rendered.diagnostics).toEqual([]);
    expect(resBlockFirst.data.objects["node:start"]).toMatchObject({
      title: "Tree Title",
      code: "TL-1",
      summary: "Tree summary",
      kindLabel: "Milestone",
    });
    expect(resBlockFirst.data.objects["node:start"].details).toBeUndefined();
    expect(resBlockFirst.data.adjacency["node:start"]).toEqual(["edge:start--ship", "node:ship"]);
  });

  it("preserves implicit card titles, explicit options.bindings enrichment/replacement, and autoBindings: false isolation", () => {
    const scene = new Scene({ target: "t3-html", seed: 15 });
    const card = nodeCard(scene, { id: "root", x: 0, y: 0, width: 200, title: "State Root", color: "default" });
    card.block.withSemanticId({
      kind: "node",
      id: "root",
      kindLabel: "Epic",
      content: { code: "CR-1", summary: "Card summary" },
    });

    const implicitTitle = renderHtmlWithData(scene, { title: "Implicit Title" });
    expect(implicitTitle.rendered.diagnostics).toEqual([]);
    expect(implicitTitle.data.objects["node:root"]).toMatchObject({
      title: "State Root",
      code: "CR-1",
      summary: "Card summary",
      kindLabel: "Epic",
    });

    const explicitSame = renderHtmlWithData(scene, {
      title: "Explicit Same",
      bindings: [{
        target: { kind: "node", id: "root" },
        title: "Explicit Title",
        elementIds: [String(card.frame.id)],
        content: { summary: "Explicit summary" },
      }],
    });
    expect(explicitSame.rendered.diagnostics).toEqual([]);
    expect(explicitSame.data.objects["node:root"]).toMatchObject({
      title: "Explicit Title",
      summary: "Explicit summary",
      kindLabel: "Epic",
    });
    expect(explicitSame.data.objects["node:root"].code).toBeUndefined();

    const overrideBox = scene.rect(500, 240, 120, 48);
    const explicitDisjoint = renderHtmlWithData(scene, {
      title: "Explicit Disjoint",
      bindings: [{
        target: { kind: "node", id: "root" },
        title: "Explicit Override Box",
        elementIds: [String(overrideBox.id)],
        anchorId: String(overrideBox.id),
      }],
    });
    expect(explicitDisjoint.rendered.diagnostics.map((d) => d.code)).toContain("HTML_DUPLICATE_BINDING");
    expect(explicitDisjoint.data.objects["node:root"].title).toBe("Explicit Override Box");
    expect(hitX(explicitDisjoint.html, "node:root")).toBeGreaterThanOrEqual(450);

    const collidingBox = scene.rect(260, 240, 120, 48);
    scene.group([collidingBox]).withBindingTarget(collidingBox).withSemanticId({
      kind: "node",
      id: "root",
      title: "Ignored Auto Collision",
    });
    const manualOnly = renderHtmlWithData(scene, {
      title: "Manual Only",
      autoBindings: false,
      bindings: [{
        target: { kind: "node", id: "custom" },
        title: "Manual Explicit Object",
        elementIds: [String(overrideBox.id)],
        anchorId: String(overrideBox.id),
        content: { code: "MAN-1", summary: "Manual summary" },
      }],
      details: [{ target: { kind: "node", id: "custom" }, summary: "Manual note" }],
    });
    expect(manualOnly.rendered.diagnostics).toEqual([]);
    expect(Object.keys(manualOnly.data.objects)).toEqual(["node:custom"]);
    expect(manualOnly.data.objects["node:custom"]).toMatchObject({
      title: "Manual Explicit Object",
      code: "MAN-1",
      summary: "Manual note",
    });
    expect(hitX(manualOnly.html, "node:custom")).toBeGreaterThanOrEqual(450);
  });

  it("renders normal conflict-free scenes with mixed binding sources without diagnostics", () => {
    const scene = new Scene({ target: "t3-html", seed: 10 });
    layout.timelineTree(scene, {
      nodes: [
        { id: "plan", title: "Plan", code: "P-1", summary: "Plan step", time: "2026-04-01" },
        { id: "build", title: "Build", code: "P-2", summary: "Build step", time: "2026-04-02", parents: ["plan"] },
      ],
    });
    nodeCard(scene, { id: "card-a", x: 520, y: 40, width: 180, title: "Card A", color: "default" });
    const auxBox = scene.rect(520, 160, 140, 48);
    scene.group([auxBox]).withBindingTarget(auxBox).withSemanticId({
      kind: "node",
      id: "aux",
      title: "Auxiliary Block",
      content: { summary: "Aux summary" },
    });
    const manualBox = scene.rect(520, 240, 140, 48);
    scene.registerBinding({
      target: { kind: "node", id: "manual" },
      title: "Manual Binding",
      elementIds: [String(manualBox.id)],
      anchorId: String(manualBox.id),
      content: { summary: "Manual summary" },
    });

    const { rendered, html, data } = renderHtmlWithData(scene, { title: "Conflict-Free Mixed Scene" });
    expect(rendered.diagnostics).toEqual([]);
    expect(Object.keys(data.objects)).toEqual(
      expect.arrayContaining(["node:plan", "node:build", "edge:plan--build", "node:card-a", "node:aux", "node:manual"]),
    );
    expect(data.adjacency["node:plan"]).toEqual(["edge:plan--build", "node:build"]);
    expect(hitX(html, "node:card-a")).toBeGreaterThanOrEqual(500);
    expect(hitX(html, "node:manual")).toBeGreaterThanOrEqual(500);
  });

  it("preserves author edge IDs across binding sources while assigning free timeline edge IDs with separate hit targets and bidirectional transitions in saved HTML", () => {
    const hitKeys = (html: string) => new Set(Array.from(html.matchAll(/data-locus-hit="([^"]+)"/g), (m) => m[1]));

    // 1. Free edge key stays "start--ship" even when area:start--ship and node:start--ship exist.
    const freeEdgeScene = new Scene({ seed: 19 });
    const areaRect = freeEdgeScene.rect(520, 40, 120, 48);
    freeEdgeScene.group([areaRect]).withSemanticId({ kind: "area", id: "start--ship", title: "Track area" });
    const auxNode = freeEdgeScene.rect(520, 110, 120, 48);
    freeEdgeScene.registerBinding({
      target: { kind: "node", id: "start--ship" },
      title: "Auxiliary node",
      elementIds: [String(auxNode.id)],
      anchorId: String(auxNode.id),
    });
    layout.timelineTree(freeEdgeScene, {
      nodes: [
        { id: "start", title: "Start", time: "2026-04-01" },
        { id: "ship", title: "Release", time: "2026-04-02", parents: ["start"] },
      ],
    });
    expect(freeEdgeScene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
    const freeHtml = freeEdgeScene.toHtml({ layout: "popover" });
    const freeData = dataFrom(freeHtml);
    expect(freeData.objects["area:start--ship"].title).toBe("Track area");
    expect(freeData.objects["node:start--ship"].title).toBe("Auxiliary node");
    expect(freeData.objects["edge:start--ship"].title).toBe("start → ship");
    expect(freeData.edgeEndpoints["edge:start--ship"]).toEqual(["node:start", "node:ship"]);
    expect(freeData.adjacency["node:start"]).toEqual(["edge:start--ship", "node:ship"]);
    expect(freeData.adjacency["node:ship"]).toEqual(["edge:start--ship", "node:start"]);
    expect([...hitKeys(freeHtml)]).toEqual(
      expect.arrayContaining(["area:start--ship", "node:start--ship", "edge:start--ship", "node:start", "node:ship"]),
    );

    // 2. Occupied edge:start--ship from either PlacedBlock or registerBinding keeps the author line and gives timelineTree a free edge ID, across repeated HTML exports and repeated branchCurve construction.
    for (const source of ["block", "scene"] as const) {
      const scene = new Scene({ seed: 19 });
      const line = scene.line([[530, 190], [650, 210]]);
      const meta = { title: "Independent annotation", content: { summary: "Separate legend line" } };
      if (source === "scene") {
        scene.registerBinding({
          target: { kind: "edge", id: "start--ship" },
          ...meta,
          elementIds: [String(line.id)],
          anchorId: String(line.id),
        });
      } else {
        scene.group([line]).withSemanticId({ kind: "edge", id: "start--ship", ...meta });
      }
      const tree = layout.timelineTree(scene, {
        nodes: [
          { id: "start", title: "Start", time: "2026-04-01" },
          { id: "ship", title: "Release", time: "2026-04-02", parents: ["start"] },
        ],
      });
      const treeEdgeKey = `edge:start--ship-${String(tree.edges[0].arrow.id)}`;

      expect(scene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
      const htmlFirst = scene.toHtml({ layout: "popover" });
      const htmlSecond = scene.toHtml({ layout: "popover" });
      expect(htmlSecond).toBe(htmlFirst);

      const saved = dataFrom(htmlFirst);
      const hits = hitKeys(htmlFirst);
      expect(saved.objects["node:start"].title).toBe("Start");
      expect(saved.objects["node:ship"].title).toBe("Release");
      expect(saved.objects["edge:start--ship"]).toMatchObject({
        title: "Independent annotation",
        summary: "Separate legend line",
      });
      expect(saved.adjacency["edge:start--ship"] ?? []).toEqual([]);
      expect(saved.objects[treeEdgeKey].title).toBe("start → ship");
      expect(saved.edgeEndpoints[treeEdgeKey]).toEqual(["node:start", "node:ship"]);
      expect(saved.adjacency["node:start"]).toEqual([treeEdgeKey, "node:ship"]);
      expect(saved.adjacency["node:ship"]).toEqual([treeEdgeKey, "node:start"]);
      expect(saved.adjacency[treeEdgeKey]).toEqual(["node:start", "node:ship"]);
      expect([...hits]).toEqual(expect.arrayContaining(["edge:start--ship", treeEdgeKey, "node:start", "node:ship"]));

      // Repeated construction: a second branchCurve between the same nodes also gets a distinct free edge ID.
      const extra = layout.branchCurve(scene, tree.nodes.start, tree.nodes.ship, { kind: "corridor", corridorY: 160 });
      const extraEdgeKey = `edge:start--ship-${String(extra.arrow.id)}`;
      expect(scene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
      const extraHtml = scene.toHtml({ layout: "popover" });
      const extraSaved = dataFrom(extraHtml);
      expect(extraSaved.objects["edge:start--ship"].title).toBe("Independent annotation");
      expect(extraSaved.objects[treeEdgeKey].title).toBe("start → ship");
      expect(extraSaved.objects[extraEdgeKey].title).toBe("start → ship");
      expect([...hitKeys(extraHtml)]).toEqual(
        expect.arrayContaining(["edge:start--ship", treeEdgeKey, extraEdgeKey, "node:start", "node:ship"]),
      );
      expect(extraSaved.adjacency["node:start"]).toEqual(expect.arrayContaining([treeEdgeKey, extraEdgeKey, "node:ship"]));
      expect(extraSaved.adjacency["node:ship"]).toEqual(expect.arrayContaining([treeEdgeKey, extraEdgeKey, "node:start"]));
    }

    // 3. If both "start--ship" and the default fallback "start--ship-<arrowId>" are already occupied, timelineTree steps to the next free suffix.
    const probeScene = new Scene({ seed: 19 });
    const p1 = probeScene.line([[530, 190], [650, 210]]);
    const p2 = probeScene.line([[530, 220], [650, 240]]);
    probeScene.group([p1]);
    probeScene.group([p2]);
    const probeArrowId = String(
      layout.timelineTree(probeScene, {
        nodes: [
          { id: "start", title: "Start", time: "2026-04-01" },
          { id: "ship", title: "Release", time: "2026-04-02", parents: ["start"] },
        ],
      }).edges[0].arrow.id,
    );

    const occupiedFallbackScene = new Scene({ seed: 19 });
    const line1 = occupiedFallbackScene.line([[530, 190], [650, 210]]);
    const line2 = occupiedFallbackScene.line([[530, 220], [650, 240]]);
    occupiedFallbackScene.group([line1]).withSemanticId({ kind: "edge", id: "start--ship", title: "Primary legend" });
    occupiedFallbackScene
      .group([line2])
      .withSemanticId({ kind: "edge", id: `start--ship-${probeArrowId}`, title: "Fallback legend" });
    const steppedTree = layout.timelineTree(occupiedFallbackScene, {
      nodes: [
        { id: "start", title: "Start", time: "2026-04-01" },
        { id: "ship", title: "Release", time: "2026-04-02", parents: ["start"] },
      ],
    });
    expect(String(steppedTree.edges[0].arrow.id)).toBe(probeArrowId);
    const steppedKey = `edge:start--ship-${probeArrowId}-2`;
    expect(occupiedFallbackScene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
    const steppedHtml = occupiedFallbackScene.toHtml({ layout: "popover" });
    const steppedData = dataFrom(steppedHtml);
    expect(steppedData.objects["edge:start--ship"].title).toBe("Primary legend");
    expect(steppedData.objects[`edge:start--ship-${probeArrowId}`].title).toBe("Fallback legend");
    expect(steppedData.objects[steppedKey].title).toBe("start → ship");
    expect(steppedData.edgeEndpoints[steppedKey]).toEqual(["node:start", "node:ship"]);
    expect(steppedData.adjacency["node:start"]).toEqual([steppedKey, "node:ship"]);
    expect(steppedData.adjacency["node:ship"]).toEqual([steppedKey, "node:start"]);
    expect([...hitKeys(steppedHtml)]).toEqual(
      expect.arrayContaining(["edge:start--ship", `edge:start--ship-${probeArrowId}`, steppedKey, "node:start", "node:ship"]),
    );
  });
});
