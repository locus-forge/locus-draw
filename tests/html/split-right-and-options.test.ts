import { describe, expect, it } from "vitest";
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
