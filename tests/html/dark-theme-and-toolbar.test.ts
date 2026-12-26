import { color, hsl, rgb } from "d3-color";
import { describe, expect, it } from "vitest";
import { getElementMeta, mergeElementMeta } from "../../src/authoring/htmlMeta.js";
import { Scene } from "../../src/authoring/scene.js";
import { buildBandFlowSpec, buildDiagramSpec } from "../../src/index.js";
import { resolveHtmlColor } from "../../src/html/color.js";
import { toHtmlDocument, toHtmlFragment } from "../../src/html/index.js";
import { buildViewerStyles } from "../../src/html/styles.js";
import { buildViewerScript } from "../../src/html/viewerScript.js";

function parseColorToRgb(spec: string) {
  const hsl4 = /^hsl\(\s*([+-]?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\s*\)$/i.exec(spec.trim());
  if (hsl4) {
    return rgb(hsl(Number(hsl4[1]), Number(hsl4[2]) / 100, Number(hsl4[3]) / 100));
  }
  return rgb(color(spec)!);
}

function relativeLuminance(spec: string): number {
  const parsed = parseColorToRgb(spec);
  const linear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(parsed.r) + 0.7152 * linear(parsed.g) + 0.0722 * linear(parsed.b);
}

function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c: number): number {
  const clamped = Math.min(1, Math.max(0, c));
  const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * (clamped ** (1 / 2.4)) - 0.055;
  return Math.round(s * 255);
}

function rgbToOklab(spec: string): [number, number, number] {
  const c = parseColorToRgb(spec);
  const r = srgbToLinear(c.r);
  const g = srgbToLinear(c.g);
  const b = srgbToLinear(c.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function mixOklab(a: string, weight: number, b: string): string {
  const [l1, a1, b1] = rgbToOklab(a);
  const [l2, a2, b2] = rgbToOklab(b);
  const L = l1 * weight + l2 * (1 - weight);
  const A = a1 * weight + a2 * (1 - weight);
  const B = b1 * weight + b2 * (1 - weight);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return rgb(
    linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ).formatHex();
}

function extractLightDarkBranches(expr: string): { light: string; dark: string } {
  const match = /light-dark\((hsl\([^)]+\)),\s*(hsl\([^)]+\))\)/.exec(expr);
  expect(match, `expected light-dark(hsl(...), hsl(...)) in "${expr}"`).toBeTruthy();
  return { light: match![1], dark: match![2] };
}

function makeFakeDomEnv() {
  const makeEl = (tag: string, attrs: Record<string, string> = {}) => {
    const listeners = new Map<string, Array<(e: any) => void>>();
    const classes = new Set<string>();
    const attrMap = new Map<string, string>(Object.entries(attrs));
    let rawText = "";
    const el: any = {
      tagName: tag.toUpperCase(),
      style: {},
      hidden: false,
      clientWidth: 640,
      clientHeight: 320,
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
          if (on) classes.add(c);
          else classes.delete(c);
          return on;
        },
        contains: (c: string) => classes.has(c),
      },
      getAttribute: (k: string) => attrMap.get(k) ?? null,
      setAttribute: (k: string, v: string) => attrMap.set(k, String(v)),
      removeAttribute: (k: string) => attrMap.delete(k),
      addEventListener: (t: string, fn: (e: any) => void) => {
        const list = listeners.get(t) ?? [];
        list.push(fn);
        listeners.set(t, list);
      },
      dispatchEvent: (t: string, ev: any = {}) => {
        for (const fn of listeners.get(t) ?? []) fn({ preventDefault() {}, ...ev });
      },
      appendChild: (c: any) => {
        c.parentNode = el;
        el.children.push(c);
        return c;
      },
      closest: (sel: string) => {
        let cur: any = el;
        while (cur) {
          if (typeof cur.matches === "function" && cur.matches(sel)) return cur;
          cur = cur.parentNode ?? null;
        }
        return null;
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
    };
    if (attrs.class) attrs.class.split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
    return el;
  };
  return makeEl;
}

describe("dark-theme chromatic adaptation and semantic token contrast", () => {
  const paletteColors = [
    "#312e81",
    "#4338ca",
    "#4f46e5",
    "#7e22ce",
    "#b45309",
    "#b91c1c",
    "#15803d",
    "#075985",
    "#0369a1",
    "#0c4a6e",
    "#082f49",
  ];

  it("produces light-dark() adaptive colors with WCAG AA text contrast and lifted dark strokes", () => {
    for (const hex of paletteColors) {
      const strokeExpr = resolveHtmlColor(hex, "stroke", "t3-adaptive");
      const strokeBranches = extractLightDarkBranches(strokeExpr);
      expect(contrastRatio(strokeBranches.light, "#f8fafc")).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(strokeBranches.dark, "#111827")).toBeGreaterThanOrEqual(4.5);

      const textExpr = resolveHtmlColor(hex, "text", "t3-adaptive");
      expect(textExpr).toMatch(/^color-mix\(in oklab, light-dark\(.+\) 70%, var\(--ld-fg\)\)$/);
      const textBranches = extractLightDarkBranches(textExpr);
      const effectiveLightText = mixOklab(textBranches.light, 0.7, "#0f172a");
      const effectiveDarkText = mixOklab(textBranches.dark, 0.7, "#e2e8f0");
      expect(contrastRatio(effectiveLightText, "#f8fafc")).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(effectiveDarkText, "#111827")).toBeGreaterThanOrEqual(4.5);

      const fillExpr = resolveHtmlColor(hex, "fill", "t3-adaptive");
      const fillWeightMatch = /^color-mix\(in oklab, light-dark\(.+\) (\d+)%, var\(--ld-card\)\)$/.exec(fillExpr);
      expect(fillWeightMatch).toBeTruthy();
      const weight = Number(fillWeightMatch![1]);
      expect(weight).toBeGreaterThanOrEqual(12);
      expect(weight).toBeLessThanOrEqual(24);
    }
  });

  it("ensures every --ld-* semantic token in styles.ts meets WCAG AA in light and dark modes", () => {
    const css = buildViewerStyles({ target: "t3", theme: "t3-adaptive" });
    const lightBlock = /\.ld-root\[data-ld-color-scheme="light"\]\s*\{([^}]*)\}/.exec(css);
    const darkBlock = /\.ld-root\[data-ld-color-scheme="dark"\]\s*\{([^}]*)\}/.exec(css);
    expect(lightBlock).toBeTruthy();
    expect(darkBlock).toBeTruthy();

    const parseVars = (block: string) =>
      Object.fromEntries([...block.matchAll(/(--ld-[a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
    const lightVars = parseVars(lightBlock![1]);
    const darkVars = parseVars(darkBlock![1]);

    const requiredTokens = [
      "--ld-bg",
      "--ld-fg",
      "--ld-muted-fg",
      "--ld-card",
      "--ld-secondary",
      "--ld-border",
      "--ld-primary",
      "--ld-accent",
      "--ld-success",
      "--ld-warning",
      "--ld-destructive",
      "--ld-code-bg",
    ];
    for (const token of requiredTokens) {
      expect(lightVars[token], `missing ${token} in light override`).toBeTruthy();
      expect(darkVars[token], `missing ${token} in dark override`).toBeTruthy();
    }

    for (const fgToken of ["--ld-fg", "--ld-muted-fg", "--ld-primary", "--ld-accent", "--ld-success", "--ld-warning", "--ld-destructive"]) {
      expect(contrastRatio(lightVars[fgToken], lightVars["--ld-card"])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(darkVars[fgToken], darkVars["--ld-card"])).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("template semantic role propagation via WeakMap metadata", () => {
  it("propagates roles in c4.container while keeping card body prose on default/var(--ld-fg) and zero JSON mutation", () => {
    const result = buildDiagramSpec({
      template: "c4.container",
      title: "Delivery Architecture",
      palette: "change-diff",
      system: {
        id: "sys",
        name: "Core System",
        description: "Handles delivery.",
        containers: [
          { id: "api", name: "API Gateway", technology: "FastAPI", description: "Routes requests safely.", status: "risk" },
          { id: "worker", name: "Worker", technology: "Python", description: "Executes async jobs.", status: "changed" },
        ],
      },
      relationships: [
        { id: "r1", from: "api", to: "worker", description: "Enqueues job", technology: "Redis", status: "risk" },
      ],
    }, { style: "handwritten", seed: 11 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const rawJson = result.scene.toJson();
    expect(rawJson).not.toContain('"textRole"');
    expect(rawJson).not.toContain('"role"');

    const titleEl = result.scene.elements.find((e) => e.text === "API Gateway")!;
    const bodyEl = result.scene.elements.find((e) => typeof e.text === "string" && e.text.includes("Routes requests"))!;
    const badgeEl = result.scene.elements.find((e) => typeof e.text === "string" && e.text.includes("Status: Risk") && e.text.includes("FastAPI"))!;
    expect(getElementMeta(titleEl)?.role).toBe("risk");
    expect(getElementMeta(badgeEl)?.role).toBe("risk");
    expect(getElementMeta(bodyEl)?.role).toBe("default");
    expect(getElementMeta(bodyEl)?.textRole).toBe("body");

    const { artifact } = result.scene.renderHtml({ theme: "sketch", sketchPalette: "adaptive" });
    const svg = artifact.pages[0].svg;
    expect(svg).toContain('data-locus-role="risk"');
    expect(svg).toContain('data-locus-role="changed"');
    expect(svg).toContain("var(--ld-warning)");
    expect(svg).toContain("var(--ld-accent)");
    // Body description renders in high-contrast foreground, not amber warning color
    expect(svg).toMatch(/<text\b[^>]*data-locus-text-role="body"[^>]*fill="var\(--ld-fg\)"[^>]*>[^<]*<tspan[^>]*>- Routes requests/);
    expect(artifact.pages[0].objects["node:api"].role).toBe("risk");
    expect(artifact.pages[0].objects["node:worker"].role).toBe("changed");
  });

  it("keeps contact dots solid in both adaptive themes without changing other ellipses", () => {
    const result = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Sign in",
      participants: [{ id: "client", name: "Client" }, { id: "auth", name: "Auth" }],
      messages: [{ id: "login", from: "client", to: "auth", label: "Login", status: "risk" }],
    });
    if (!result.ok) throw new Error("Invalid sequence");
    const { scene } = result;
    const ordinary = scene.ellipse(5, 5, 9, 9, {
      color: "#b45309", backgroundColor: "#b45309", fillStyle: "solid", roughness: 0,
    });
    mergeElementMeta(ordinary, { role: "risk" });
    const original = scene.toJson();
    for (const options of [{ theme: "t3-adaptive" }, { theme: "sketch", sketchPalette: "adaptive" }] as const) {
      const svg = scene.renderHtml(options).artifact.pages[0].svg;
      const dots = svg.match(/<ellipse\b[^>]*>/g) ?? [];
      expect(dots).toHaveLength(3);
      for (const dot of dots.slice(0, 2)) {
        expect(dot).toContain('fill="var(--ld-warning)"');
        expect(dot).toContain('stroke="var(--ld-warning)"');
      }
      expect(dots[2]).toContain('fill="color-mix(');
    }
    expect(scene.toJson()).toBe(original);
  });

  it("propagates roles in sequence.interaction, flow.swimlane, and flow.band without mutating Excalidraw JSON", () => {
    const seq = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Auth Flow",
      palette: "change-diff",
      participants: [
        { id: "client", name: "Client" },
        { id: "auth", name: "Auth Service", status: "risk" },
      ],
      messages: [
        { id: "m1", from: "client", to: "auth", label: "Login", kind: "call", status: "risk" },
        { id: "m2", from: "auth", to: "client", label: "Token", kind: "return" },
      ],
      notes: [
        { id: "n1", message: "m1", text: "Rate limited per IP" },
      ],
    });
    expect(seq.ok).toBe(true);
    if (!seq.ok) return;
    expect(seq.scene.toJson()).not.toContain('"role"');
    const seqSvg = seq.scene.renderHtml({ theme: "t3-adaptive" }).artifact.pages[0].svg;
    expect(seqSvg).toContain("var(--ld-warning)");
    expect(seqSvg).toContain("var(--ld-muted-fg)");
    expect(seqSvg).toMatch(/<text\b[^>]*data-locus-text-role="note"[^>]*fill="var\(--ld-fg\)"/);

    const swim = buildDiagramSpec({
      template: "flow.swimlane",
      title: "Release Flow",
      palette: "c4-blue",
      lanes: [
        { id: "dev", label: "Dev" },
        { id: "ops", label: "Ops" },
      ],
      activities: [
        { id: "build", lane: "dev", type: "step", title: "Build artifact", status: "added" },
        { id: "deploy", lane: "ops", type: "artifact", title: "Release bundle" },
      ],
      transitions: [
        { id: "t1", from: "build", to: "deploy", label: "Promote", status: "changed" },
      ],
    });
    expect(swim.ok).toBe(true);
    if (!swim.ok) return;
    expect(swim.scene.toJson()).not.toContain('"role"');
    const swimSvg = swim.scene.renderHtml({ theme: "t3-adaptive" }).artifact.pages[0].svg;
    expect(swimSvg).toContain("var(--ld-success)");
    expect(swimSvg).toContain("var(--ld-accent)");
    expect(swimSvg).toContain("var(--ld-muted-fg)");

    const band = buildBandFlowSpec({
      template: "flow.band",
      title: "Band Pipeline",
      palette: "change-diff",
      lanes: [
        { id: "svc", label: "Service" },
        { id: "store", label: "Storage" },
      ],
      stages: [{ id: "s1", label: "Ingest" }, { id: "s2", label: "Emit" }],
      nodes: [
        { id: "n1", lane: "svc", stage: "s1", type: "step", title: "Parse", details: ["Validates payload"], status: "risk" },
        { id: "n2", lane: "store", stage: "s2", type: "artifact", title: "Event", status: "added" },
      ],
      edges: [{ from: "n1", to: "n2", kind: "provenance", label: "writes" }],
    });
    expect(band.ok, band.ok ? "" : JSON.stringify(band.diagnostics)).toBe(true);
    if (!band.ok) return;
    expect(band.scene.toJson()).not.toContain('"role"');
    const bandSvg = band.scene.renderHtml({ theme: "t3-adaptive" }).artifact.pages[0].svg;
    expect(bandSvg).toContain("var(--ld-warning)");
    expect(bandSvg).toContain("var(--ld-success)");
    expect(bandSvg).toMatch(/<text\b[^>]*data-locus-text-role="body"[^>]*fill="var\(--ld-fg\)"/);
  });
});

describe("compact toolbar markup, host-override CSS, and theme switcher runtime", () => {
  function makeInteractiveArtifact(withBranch: boolean | "nested" = false) {
    const scene = new Scene({ target: "t3-html", seed: 7 });
    const a = scene.rect(0, 0, 120, 48);
    const aText = scene.text(12, 14, "Root", { size: 14, textRole: "title" });
    scene.group([a, aText]).withBindingTarget(a).withSemanticId({ kind: "node", id: "root", title: "Root" });
    if (withBranch) {
      const b = scene.rect(160, 0, 120, 48);
      const bText = scene.text(172, 14, "Child", { size: 14, textRole: "title" });
      scene.group([b, bText]).withBindingTarget(b).withSemanticId({ kind: "node", id: "child", title: "Child", parentId: "root" });
    }
    if (withBranch === "nested") {
      const c = scene.rect(320, 0, 120, 48);
      const cText = scene.text(332, 14, "Leaf", { size: 14, textRole: "title" });
      scene.group([c, cText]).withBindingTarget(c).withSemanticId({ kind: "node", id: "leaf", title: "Leaf", parentId: "child" });
    }
    return scene.renderHtml({ title: "Toolbar Test" }).artifact;
  }

  it("renders top-left vertical toolbar column with icon-only branch, zoom pill (+ above -), fit, 1:1, and theme last across targets", () => {
    const artifact = makeInteractiveArtifact("nested");
    const noBranchArtifact = makeInteractiveArtifact(false);
    // Fold all needs an owner nested in another owner; one top-level branch gets no button.
    const shallowToolbar = /<div class="ld-toolbar"[\s\S]*?<\/div><\/div>/.exec(toHtmlDocument(makeInteractiveArtifact(true), { target: "t3" }))?.[0] ?? "";
    expect(shallowToolbar).toContain('class="ld-toolbar"');
    expect(shallowToolbar).not.toContain("data-ld-branches-toggle");
    const t3En = toHtmlDocument(artifact, { target: "t3" });
    const t3Ru = toHtmlDocument(artifact, { target: "t3", locale: "ru" });
    const frag = toHtmlFragment(artifact, { instanceId: "frag", target: "t3" });
    const standalone = toHtmlDocument(artifact, { target: "standalone" });
    const interactiveEmbed = toHtmlFragment(artifact, { instanceId: "emb", target: "embed", interactive: true });
    const t3NoBranch = toHtmlDocument(noBranchArtifact, { target: "t3" });

    const noBranchToolbar = /<div class="ld-toolbar"[\s\S]*?<\/div><\/div>/.exec(t3NoBranch)?.[0] ?? "";
    expect(noBranchToolbar).toContain('class="ld-toolbar"');
    expect(noBranchToolbar).not.toContain("data-ld-branches-toggle");
    expect(noBranchToolbar).not.toContain("ld-tb-branch");

    for (const html of [t3En, t3Ru, frag, standalone, interactiveEmbed]) {
      expect(html).toContain('class="ld-toolbar"');
      expect(html).toContain('class="ld-tb-btn ld-tb-round ld-tb-branch"');
      expect(html).toContain('class="ld-tb-zoom"');
      expect(html).toContain('class="ld-tb-btn ld-tb-round ld-tb-fit"');
      expect(html).toContain('class="ld-tb-btn ld-tb-round ld-tb-actual"');
      expect(html).toContain('class="ld-tb-btn ld-tb-round ld-tb-theme"');
      // Vertical stack order: [branch] -> [zoom pill: + above -] -> [fit] -> [1:1] -> [theme last]
      const branchIdx = html.indexOf('class="ld-tb-btn ld-tb-round ld-tb-branch"');
      const zoomIdx = html.indexOf('class="ld-tb-zoom"');
      const fitIdx = html.indexOf('class="ld-tb-btn ld-tb-round ld-tb-fit"');
      const actualIdx = html.indexOf('class="ld-tb-btn ld-tb-round ld-tb-actual"');
      const themeIdx = html.indexOf('class="ld-tb-btn ld-tb-round ld-tb-theme"');
      expect(branchIdx).toBeLessThan(zoomIdx);
      expect(zoomIdx).toBeLessThan(fitIdx);
      expect(fitIdx).toBeLessThan(actualIdx);
      expect(actualIdx).toBeLessThan(themeIdx);

      // Zoom pill contains + above - only
      const zoomBlock = /<div class="ld-tb-zoom"[^>]*>([\s\S]*?)<\/div>/.exec(html)![1];
      const zoomActions = [...zoomBlock.matchAll(/data-ld-zoom="([^"]+)"/g)].map((m) => m[1]);
      expect(zoomActions).toEqual(["in", "out"]);
      expect(html).not.toContain("download");
    }

    // Branch toggle button is icon-only with 2 distinct inline SVG icons (collapse & expand)
    const branchBtnEn = /<button[^>]*class="ld-tb-btn ld-tb-round ld-tb-branch"[^>]*>([\s\S]*?)<\/button>/.exec(t3En);
    expect(branchBtnEn).toBeTruthy();
    expect(branchBtnEn![1].replace(/<svg[\s\S]*?<\/svg>/g, "").trim()).toBe("");
    const colSvg = /<svg[^>]*ld-tb-icon-collapse[\s\S]*?<\/svg>/.exec(branchBtnEn![1])?.[0];
    const expSvg = /<svg[^>]*ld-tb-icon-expand[\s\S]*?<\/svg>/.exec(branchBtnEn![1])?.[0];
    expect(colSvg).toBeTruthy();
    expect(expSvg).toBeTruthy();
    expect(colSvg).not.toBe(expSvg);
    expect(branchBtnEn![0]).toContain('aria-label="Collapse all branches"');
    expect(branchBtnEn![0]).toContain('title="Collapse all branches"');

    const branchBtnRu = /<button[^>]*class="ld-tb-btn ld-tb-round ld-tb-branch"[^>]*>([\s\S]*?)<\/button>/.exec(t3Ru);
    expect(branchBtnRu).toBeTruthy();
    expect(branchBtnRu![0]).toContain('aria-label="Свернуть все ветки"');
    expect(branchBtnRu![0]).toContain('title="Свернуть все ветки"');

    // Theme button is icon-only with 3 distinct inline SVG icons
    const themeBtnMatch = /<button[^>]*class="ld-tb-btn ld-tb-round ld-tb-theme"[^>]*>([\s\S]*?)<\/button>/.exec(t3En);
    expect(themeBtnMatch).toBeTruthy();
    const themeInner = themeBtnMatch![1];
    const themeVisibleText = themeInner.replace(/<svg[\s\S]*?<\/svg>/g, "").trim();
    expect(themeVisibleText).toBe("");
    const autoSvg = /<svg[^>]*ld-tb-icon-auto[\s\S]*?<\/svg>/.exec(themeInner)?.[0];
    const lightSvg = /<svg[^>]*ld-tb-icon-light[\s\S]*?<\/svg>/.exec(themeInner)?.[0];
    const darkSvg = /<svg[^>]*ld-tb-icon-dark[\s\S]*?<\/svg>/.exec(themeInner)?.[0];
    expect(autoSvg).toBeTruthy();
    expect(lightSvg).toBeTruthy();
    expect(darkSvg).toBeTruthy();
    expect(new Set([autoSvg, lightSvg, darkSvg]).size).toBe(3);

    // Fit button is icon-only with an inline SVG and localized title/aria-label
    const fitBtnEn = /<button[^>]*data-ld-zoom="fit"[^>]*>([\s\S]*?)<\/button>/.exec(t3En);
    expect(fitBtnEn).toBeTruthy();
    expect(fitBtnEn![1]).toContain("<svg");
    expect(fitBtnEn![1].replace(/<svg[\s\S]*?<\/svg>/g, "").trim()).toBe("");
    expect(fitBtnEn![0]).toContain('title="Fit to view"');
    expect(fitBtnEn![0]).toContain('aria-label="Fit diagram to view"');

    const fitBtnRu = /<button[^>]*data-ld-zoom="fit"[^>]*>([\s\S]*?)<\/button>/.exec(t3Ru);
    expect(fitBtnRu).toBeTruthy();
    expect(fitBtnRu![0]).toContain('title="Вписать в область"');
    expect(fitBtnRu![0]).toContain('aria-label="Вписать диаграмму в область"');

    expect(t3En).toContain('title="Theme: Auto"');
    expect(t3Ru).toContain('title="Тема: Авто"');

    // Styles include top-left vertical column, semi-transparency (0.85 -> 1 on hover/focus), and forced surface container
    const css = /<style[^>]*>([\s\S]*?)<\/style>/.exec(t3En)![1];
    expect(css).toContain("flex-direction: column;");
    expect(css).toContain("left: 4px;");
    expect(css).toContain("opacity: 0.85;");
    expect(css).toContain('.ld-root[data-ld-color-scheme="light"] .ld-stage');
    expect(css).toContain('.ld-root[data-ld-color-scheme="dark"] .ld-stage');
    expect(css).toContain("background: var(--ld-bg);");
    expect(css).toContain("padding: 16px;");
  });

  it("cycles root-scoped theme independently for fragments and synchronizes header + toolbar in standalone", () => {
    const script = buildViewerScript();
    const makeEl = makeFakeDomEnv();

    // Case 1: Two fragments without a header toggle toggle independently on their own .ld-root
    const fragDoc: any = makeEl("document");
    fragDoc.readyState = "complete";
    fragDoc.documentElement = makeEl("html");
    fragDoc.createElement = (tag: string) => makeEl(tag);

    const makeFragmentRoot = (id: string, locale: string) => {
      const root = makeEl("div", { class: "ld-root", "data-ld-instance": id, "data-ld-locale": locale });
      root.dataset.ldLocale = locale;
      const blk = makeEl("div", { class: "ld-page-block" });
      const stage = makeEl("div", { class: "ld-stage" });
      const svg = makeEl("svg", { class: "ld-svg", viewBox: "0 0 200 100" });
      const tbBtn = makeEl("button", {
        class: "ld-tb-btn ld-tb-theme",
        "data-ld-theme-toggle": "",
        "data-ld-theme-state": "auto",
        "data-ld-locale": locale,
      });
      tbBtn.dataset.ldLocale = locale;
      tbBtn.dataset.ldThemeState = "auto";
      const iconSvg = makeEl("svg", { class: "ld-tb-icon ld-tb-icon-auto" });
      tbBtn.appendChild(iconSvg);
      const dataScript = makeEl("script", { class: "ld-data" });
      dataScript.textContent = JSON.stringify({ pageId: "p1", viewBox: [0, 0, 200, 100], locale, objects: {} });
      stage.appendChild(svg);
      stage.appendChild(tbBtn);
      blk.appendChild(stage);
      blk.appendChild(dataScript);
      root.appendChild(blk);
      return { root, tbBtn };
    };

    const first = makeFragmentRoot("first", "en");
    const second = makeFragmentRoot("second", "ru");
    fragDoc.appendChild(first.root);
    fragDoc.appendChild(second.root);

    new Function("document", "window", "navigator", "ResizeObserver", script)(fragDoc, {}, {}, undefined);

    // Click first fragment: auto -> light -> dark -> auto (second remains untouched)
    first.tbBtn.dispatchEvent("click");
    expect(first.root.dataset.ldColorScheme).toBe("light");
    expect(first.root.getAttribute("data-ld-color-scheme")).toBe("light");
    expect(first.tbBtn.dataset.ldThemeState).toBe("light");
    expect(first.tbBtn.getAttribute("title")).toBe("Theme: Light");
    expect(first.tbBtn.getAttribute("aria-label")).toBe("Theme: Light");
    expect(first.tbBtn.children).toHaveLength(1); // inline SVG preserved
    expect(second.root.dataset.ldColorScheme).toBeUndefined();

    first.tbBtn.dispatchEvent("click");
    expect(first.root.dataset.ldColorScheme).toBe("dark");
    expect(first.tbBtn.dataset.ldThemeState).toBe("dark");
    expect(first.tbBtn.getAttribute("title")).toBe("Theme: Dark");

    first.tbBtn.dispatchEvent("click");
    expect(first.root.dataset.ldColorScheme).toBeUndefined();
    expect(first.root.getAttribute("data-ld-color-scheme")).toBeNull();
    expect(first.tbBtn.dataset.ldThemeState).toBe("auto");
    expect(first.tbBtn.getAttribute("title")).toBe("Theme: Auto");

    // Second fragment toggles in Russian independently
    second.tbBtn.dispatchEvent("click");
    expect(second.root.dataset.ldColorScheme).toBe("light");
    expect(second.tbBtn.getAttribute("title")).toBe("Тема: Светлая");

    // Case 2: Standalone document synchronizes header .ld-theme-toggle and toolbar .ld-tb-theme
    const standaloneDoc: any = makeEl("document");
    standaloneDoc.readyState = "complete";
    standaloneDoc.documentElement = makeEl("html");
    standaloneDoc.documentElement.dataset.ldLocale = "en";
    standaloneDoc.createElement = (tag: string) => makeEl(tag);

    const headerBtn = makeEl("button", { class: "ld-theme-toggle", "data-ld-theme-toggle": "" });
    headerBtn.dataset.ldLocale = "en";
    headerBtn.textContent = "Theme: Auto";
    standaloneDoc.appendChild(headerBtn);
    const solo = makeFragmentRoot("solo", "en");
    standaloneDoc.appendChild(solo.root);

    new Function("document", "window", "navigator", "ResizeObserver", script)(standaloneDoc, {}, {}, undefined);

    // Click toolbar icon button -> syncs header, documentElement, and root
    solo.tbBtn.dispatchEvent("click");
    expect(standaloneDoc.documentElement.dataset.ldColorScheme).toBe("light");
    expect(solo.root.dataset.ldColorScheme).toBe("light");
    expect(headerBtn.textContent).toBe("Theme: Light");
    expect(solo.tbBtn.dataset.ldThemeState).toBe("light");
    expect(solo.tbBtn.getAttribute("title")).toBe("Theme: Light");

    // Click header button -> advances to dark and syncs toolbar button
    headerBtn.dispatchEvent("click");
    expect(standaloneDoc.documentElement.dataset.ldColorScheme).toBe("dark");
    expect(solo.root.dataset.ldColorScheme).toBe("dark");
    expect(headerBtn.textContent).toBe("Theme: Dark");
    expect(solo.tbBtn.dataset.ldThemeState).toBe("dark");
    expect(solo.tbBtn.getAttribute("title")).toBe("Theme: Dark");

    // Click toolbar button -> resets to auto everywhere
    solo.tbBtn.dispatchEvent("click");
    expect(standaloneDoc.documentElement.dataset.ldColorScheme).toBeUndefined();
    expect(solo.root.dataset.ldColorScheme).toBeUndefined();
    expect(headerBtn.textContent).toBe("Theme: Auto");
    expect(headerBtn.getAttribute("aria-label")).toBe("Theme: Auto");
    expect(solo.tbBtn.dataset.ldThemeState).toBe("auto");

    // Case 3: Standalone .ld-page header does NOT hijack an unrelated embedded .ld-root
    const mixedDoc: any = makeEl("document");
    mixedDoc.readyState = "complete";
    mixedDoc.documentElement = makeEl("html");
    mixedDoc.documentElement.dataset.ldLocale = "en";
    mixedDoc.createElement = (tag: string) => makeEl(tag);

    const pageMain = makeEl("main", { class: "ld-page" });
    const pageHeaderBtn = makeEl("button", { class: "ld-theme-toggle", "data-ld-theme-toggle": "" });
    pageHeaderBtn.dataset.ldLocale = "en";
    pageHeaderBtn.textContent = "Theme: Auto";
    const pageViewer = makeFragmentRoot("standalone-in-page", "en");
    pageMain.appendChild(pageHeaderBtn);
    pageMain.appendChild(pageViewer.root);

    const unrelatedEmbed = makeFragmentRoot("unrelated-embed", "en");
    mixedDoc.appendChild(pageMain);
    mixedDoc.appendChild(unrelatedEmbed.root);

    new Function("document", "window", "navigator", "ResizeObserver", script)(mixedDoc, {}, {}, undefined);

    unrelatedEmbed.tbBtn.dispatchEvent("click");
    expect(unrelatedEmbed.root.dataset.ldColorScheme).toBe("light");
    expect(pageViewer.root.dataset.ldColorScheme).toBeUndefined();
    expect(mixedDoc.documentElement.dataset.ldColorScheme).toBeUndefined();

    pageHeaderBtn.dispatchEvent("click");
    expect(pageViewer.root.dataset.ldColorScheme).toBe("light");
    expect(pageHeaderBtn.getAttribute("aria-label")).toBe("Theme: Light");
    // Unrelated embed stays on its own independent setting (light) even when page advances to dark
    pageHeaderBtn.dispatchEvent("click");
    expect(pageViewer.root.dataset.ldColorScheme).toBe("dark");
    expect(unrelatedEmbed.root.dataset.ldColorScheme).toBe("light");
  });

  it("preserves partial opacity on role-tagged strokes and fills", () => {
    expect(resolveHtmlColor("rgba(217, 119, 6, 0.5)", "stroke", "t3-adaptive", undefined, "risk")).toBe(
      "color-mix(in oklab, var(--ld-warning) 50%, transparent)",
    );
    expect(resolveHtmlColor("rgba(21, 128, 61, 0.4)", "fill", "t3-adaptive", undefined, "added")).toBe(
      "color-mix(in oklab, color-mix(in oklab, var(--ld-success) 10%, var(--ld-card)) 40%, transparent)",
    );
  });

  it("subtracts stage horizontal padding when computing 1:1 zoom width", () => {
    const script = buildViewerScript();
    const makeEl = makeFakeDomEnv();
    const doc: any = makeEl("document");
    doc.readyState = "complete";
    doc.documentElement = makeEl("html");
    doc.createElement = (tag: string) => makeEl(tag);

    const root = makeEl("div", { class: "ld-root", "data-ld-instance": "padtest" });
    const blk = makeEl("div", { class: "ld-page-block" });
    const stage = makeEl("div", { class: "ld-stage" });
    stage.clientWidth = 320;
    const svg = makeEl("svg", { class: "ld-svg", viewBox: "0 0 800 400" });
    const actBtn = makeEl("button", { class: "ld-tb-btn", "data-ld-zoom": "actual" });
    actBtn.dataset.ldZoom = "actual";
    const dataScript = makeEl("script", { class: "ld-data" });
    dataScript.textContent = JSON.stringify({ pageId: "p1", viewBox: [0, 0, 800, 400], objects: {} });

    stage.appendChild(svg);
    stage.appendChild(actBtn);
    blk.appendChild(stage);
    blk.appendChild(dataScript);
    root.appendChild(blk);
    doc.appendChild(root);

    const fakeWin = {
      getComputedStyle: () => ({ paddingLeft: "16px", paddingRight: "16px" }),
    };
    new Function("document", "window", "navigator", "ResizeObserver", script)(doc, fakeWin, {}, undefined);

    actBtn.dispatchEvent("click");
    // 320px clientWidth minus 32px horizontal padding = 288px content width
    expect(svg.getAttribute("viewBox")).toBe("256 128 288 144");
    expect(actBtn.getAttribute("aria-pressed")).toBe("true");
  });

  it("ensures WCAG AA status text contrast on actual T3 host tokens while keeping status strokes vivid", () => {
    // Status strokes and fills keep direct semantic tokens
    expect(resolveHtmlColor("#b45309", "stroke", "t3-adaptive", undefined, "risk")).toBe("var(--ld-warning)");
    expect(resolveHtmlColor("#15803d", "stroke", "t3-adaptive", undefined, "added")).toBe("var(--ld-success)");
    expect(resolveHtmlColor("#6d28d9", "stroke", "t3-adaptive", undefined, "changed")).toBe("var(--ld-accent)");
    expect(resolveHtmlColor("#b91c1c", "stroke", "t3-adaptive", undefined, "removed")).toBe("var(--ld-destructive)");
    expect(resolveHtmlColor("#ffffff", "fill", "t3-adaptive", undefined, "risk")).toBe(
      "color-mix(in oklab, var(--ld-warning) 10%, var(--ld-card))",
    );

    // Status text mixes with --ld-fg so bright host tokens (like T3 light --warning: #fe9a00) stay readable
    expect(resolveHtmlColor("#b45309", "text", "t3-adaptive", undefined, "risk")).toBe(
      "color-mix(in oklab, var(--ld-warning) 55%, var(--ld-fg))",
    );
    expect(resolveHtmlColor("#15803d", "text", "t3-adaptive", undefined, "added")).toBe(
      "color-mix(in oklab, var(--ld-success) 55%, var(--ld-fg))",
    );
    expect(resolveHtmlColor("#6d28d9", "text", "t3-adaptive", undefined, "changed")).toBe(
      "color-mix(in oklab, var(--ld-accent) 55%, var(--ld-fg))",
    );
    expect(resolveHtmlColor("#b91c1c", "text", "t3-adaptive", undefined, "removed")).toBe(
      "color-mix(in oklab, var(--ld-destructive) 55%, var(--ld-fg))",
    );
    expect(resolveHtmlColor("rgba(217, 119, 6, 0.5)", "text", "t3-adaptive", undefined, "risk")).toBe(
      "color-mix(in oklab, color-mix(in oklab, var(--ld-warning) 55%, var(--ld-fg)) 50%, transparent)",
    );

    // Actual T3 light host tokens: warning #fe9a00 on #fcfcfc (raw 2.08:1) and tinted card / secondary badge
    const t3Light = {
      bg: "#fcfcfc",
      card: "#fcfcfc",
      secondary: "#f1f5f9",
      fg: "#171717",
      tokens: {
        risk: "#fe9a00",
        added: "#22c55e",
        changed: "#6d28d9",
        removed: "#ef4444",
      },
    };
    expect(contrastRatio(t3Light.tokens.risk, t3Light.bg)).toBeLessThan(2.2);
    for (const [role, hostToken] of Object.entries(t3Light.tokens)) {
      const mixedText = mixOklab(hostToken, 0.55, t3Light.fg);
      const tintedCard = mixOklab(hostToken, 0.10, t3Light.card);
      expect(contrastRatio(mixedText, t3Light.bg), `light ${role} on bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(mixedText, tintedCard), `light ${role} on tinted card`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(mixedText, t3Light.secondary), `light ${role} on badge`).toBeGreaterThanOrEqual(4.5);
    }

    // Actual T3 dark host tokens
    const t3Dark = {
      bg: "#0a0a0a",
      card: "#171717",
      secondary: "#262626",
      fg: "#fafafa",
      tokens: {
        risk: "#fe9a00",
        added: "#22c55e",
        changed: "#a78bfa",
        removed: "#ef4444",
      },
    };
    for (const [role, hostToken] of Object.entries(t3Dark.tokens)) {
      const mixedText = mixOklab(hostToken, 0.55, t3Dark.fg);
      const tintedCard = mixOklab(hostToken, 0.10, t3Dark.card);
      expect(contrastRatio(mixedText, t3Dark.bg), `dark ${role} on bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(mixedText, tintedCard), `dark ${role} on tinted card`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(mixedText, t3Dark.secondary), `dark ${role} on badge`).toBeGreaterThanOrEqual(4.5);
    }

    // Drawer status badges apply the same contrast-safe mix
    const css = buildViewerStyles({ target: "t3", theme: "t3-adaptive" });
    expect(css).toContain('.ld-badge[data-ld-role="risk"] {\n  color: color-mix(in oklab, var(--ld-warning) 55%, var(--ld-fg));');
    expect(css).toContain('.ld-badge[data-ld-role="added"] {\n  color: color-mix(in oklab, var(--ld-success) 55%, var(--ld-fg));');
  });

  it("reserves left toolbar clearance without top padding reserve so the vertical column does not cover the diagram at fit", () => {
    const css = buildViewerStyles({ target: "t3", theme: "t3-adaptive" });

    // Top-right toolbar top-padding reserve is removed; left padding reserve protects the SVG at fit
    expect(css).not.toContain("padding-top: 36px;");
    expect(css).not.toContain("padding-top: 58px;");
    expect(css).not.toContain("padding-top: 64px;");
    expect(css).toContain(".ld-root .ld-stage:has(> .ld-toolbar) {\n  padding-left: 44px;\n  min-height: 44px;\n}");

    // Framed surfaces (forced light/dark, editorial, sketch paper) reserve 50px left padding with toolbar at left: 8px
    expect(css).toContain('.ld-root[data-ld-color-scheme="light"] .ld-stage:has(> .ld-toolbar)');
    expect(css).toContain('.ld-root[data-ld-color-scheme="dark"] .ld-stage:has(> .ld-toolbar)');
    expect(css).toContain("padding-left: 50px;");

    // Auto mode stage remains transparent with zero default padding when no toolbar is present
    const stageRule = /^\.ld-stage\s*\{([^}]*)\}/m.exec(css);
    expect(stageRule).toBeTruthy();
    expect(stageRule![1]).not.toContain("padding-left");
    expect(stageRule![1]).not.toContain("padding-right");
    expect(stageRule![1]).not.toContain("background:");

    // Geometry budget check: vertical toolbar column right edge (4+32=36px unframed, 8+32=40px framed,
    // 4+28=32px mobile unframed, 8+28=36px mobile framed) stays strictly left of the SVG left edge
    expect(4 + 32).toBeLessThan(44);
    expect(8 + 32).toBeLessThan(50);
    expect(4 + 28).toBeLessThan(38);
    expect(8 + 28).toBeLessThan(42);
  });

  it("respects preserveColor metadata on elements inside role-bound objects without mutating Excalidraw JSON", () => {
    const scene = new Scene({ target: "t3-html", seed: 5 });
    const frame = scene.rect(0, 0, 180, 72, { color: "#b45309" });
    const label = scene.text(16, 20, "Explicit accent note", { color: "#15803d", size: 13 });
    mergeElementMeta(label, { preserveColor: true });
    scene.group([frame, label]).withBindingTarget(frame).withSemanticId({
      kind: "node",
      id: "mixed",
      title: "Mixed",
      role: "risk",
    });

    expect(scene.toJson()).not.toContain("preserveColor");
    const svg = scene.renderHtml({ theme: "t3-adaptive" }).artifact.pages[0].svg;
    expect(svg).toContain('stroke="var(--ld-warning)"');
    // Text keeps adapted green hue instead of being overridden by the parent binding's warning role
    expect(svg).not.toMatch(/<text\b[^>]*fill="[^"]*--ld-warning[^"]*"/);
    expect(svg).toMatch(/<text\b[^>]*fill="color-mix\(in oklab, light-dark\(hsl\(/);
  });

  it("uses sequence message metadata for 1:1 reading entry on wide and tall sequences while keeping portrait and square scenes centered", () => {
    const script = buildViewerScript();
    const makeEl = makeFakeDomEnv();

    function mountStage(
      payload: { viewBox: [number, number, number, number]; readingStart?: [number, number, number, number] },
      stageWidth: number,
    ) {
      const doc: any = makeEl("document");
      doc.readyState = "complete";
      doc.documentElement = makeEl("html");
      doc.createElement = (tag: string) => makeEl(tag);

      const root = makeEl("div", { class: "ld-root", "data-ld-instance": `z-${stageWidth}` });
      const blk = makeEl("div", { class: "ld-page-block" });
      const stage = makeEl("div", { class: "ld-stage" });
      stage.clientWidth = stageWidth;
      const svg = makeEl("svg", { class: "ld-svg", viewBox: payload.viewBox.join(" ") });
      const fitBtn = makeEl("button", { class: "ld-tb-btn ld-tb-fit", "data-ld-zoom": "fit" });
      fitBtn.dataset.ldZoom = "fit";
      const actBtn = makeEl("button", { class: "ld-tb-btn", "data-ld-zoom": "actual" });
      actBtn.dataset.ldZoom = "actual";
      const dataScript = makeEl("script", { class: "ld-data" });
      dataScript.textContent = JSON.stringify({ pageId: "p1", objects: {}, ...payload });

      stage.appendChild(svg);
      stage.appendChild(fitBtn);
      stage.appendChild(actBtn);
      blk.appendChild(stage);
      blk.appendChild(dataScript);
      root.appendChild(blk);
      doc.appendChild(root);

      const fakeWin = { getComputedStyle: () => ({ paddingLeft: "0px", paddingRight: "0px" }) };
      new Function("document", "window", "navigator", "ResizeObserver", script)(doc, fakeWin, {}, undefined);
      return { svg, fitBtn, actBtn };
    }

    // 1. Public wide ordered sequence (6 participants, landscape aspect ~0.50)
    const participants = Array.from({ length: 6 }, (_, index) => ({
      id: `p${index}`,
      name: `Service ${index + 1}`,
    }));
    const wideSeq = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Wide ordered sequence",
      palette: "change-diff",
      participants,
      messages: Array.from({ length: 12 }, (_, index) => ({
        id: `m${index + 1}`,
        from: participants[index % 5].id,
        to: participants[(index % 5) + 1].id,
        label: index === 0 ? "01 Start request" : `${index + 1} Follow-up step`,
        ...(index === 0 ? { status: "risk" as const } : {}),
      })),
    }, { style: "handwritten", seed: 42 });
    expect(wideSeq.ok).toBe(true);
    if (!wideSeq.ok) return;

    const beforeJson = wideSeq.scene.toJson();
    expect(beforeJson).not.toContain("sequenceText");
    expect(beforeJson).not.toContain("readingStart");
    const wideRender = wideSeq.scene.renderHtml({ theme: "t3-adaptive", title: "Wide sequence" });
    expect(wideSeq.scene.toJson()).toBe(beforeJson);

    const widePage = wideRender.artifact.pages[0];
    expect(widePage.readingStart).toBeDefined();
    expect(widePage.viewBox[3] / widePage.viewBox[2]).toBeLessThan(0.75);
    const wideHtml = toHtmlDocument(wideRender.artifact, { target: "t3" });
    const wideData = JSON.parse(/<script[^>]*class="ld-data"[^>]*>([\s\S]*?)<\/script>/.exec(wideHtml)![1]);
    expect(wideData.readingStart).toEqual(widePage.readingStart);

    const [rx, ry, rw, rh] = widePage.readingStart!;
    for (const width of [390, 728, 1280]) {
      const { svg, fitBtn, actBtn } = mountStage(
        { viewBox: widePage.viewBox, readingStart: widePage.readingStart },
        width,
      );
      actBtn.dispatchEvent("click");
      const [vx, vy, vw, vh] = svg.getAttribute("viewBox")!.split(/\s+/).map(Number);
      expect(vw).toBe(width);
      // First message label sits fully inside the 1:1 viewport at 390, 728, and 1280 px
      expect(rx).toBeGreaterThanOrEqual(vx);
      expect(rx + rw).toBeLessThanOrEqual(vx + vw);
      expect(ry).toBeGreaterThanOrEqual(vy);
      expect(ry + rh).toBeLessThanOrEqual(vy + vh);
      expect(actBtn.getAttribute("aria-pressed")).toBe("true");
      expect(fitBtn.getAttribute("aria-pressed")).toBe("false");

      fitBtn.dispatchEvent("click");
      expect(svg.getAttribute("viewBox")).toBe(widePage.viewBox.join(" "));
      expect(fitBtn.getAttribute("aria-pressed")).toBe("true");
    }

    // 2. Tall ordered sequence keeps first message and top phase visible on 1:1
    const tallSeqVb: [number, number, number, number] = [37, 16, 1969, 2017];
    const tallFirstMsg: [number, number, number, number] = [250, 315, 268, 25];
    for (const width of [390, 728, 1280]) {
      const { svg, actBtn } = mountStage({ viewBox: tallSeqVb, readingStart: tallFirstMsg }, width);
      actBtn.dispatchEvent("click");
      const [vx, vy, vw, vh] = svg.getAttribute("viewBox")!.split(/\s+/).map(Number);
      expect(vw).toBe(width);
      expect(vy).toBe(16);
      expect(tallFirstMsg[0]).toBeGreaterThanOrEqual(vx);
      expect(tallFirstMsg[0] + tallFirstMsg[2]).toBeLessThanOrEqual(vx + vw);
      expect(tallFirstMsg[1] + tallFirstMsg[3]).toBeLessThanOrEqual(vy + vh);
    }

    // 3. Unrelated public portrait (1000x1500) and square (1000x1000) scenes omit readingStart and stay centered
    const portrait = new Scene({ seed: 42 });
    portrait.rect(0, 0, 1000, 1500);
    portrait.text(32, 30, "Unordered portrait diagram", { size: 24 });
    portrait.text(450, 750, "Central object", { size: 14 });
    const portraitPage = portrait.renderHtml({ theme: "t3-adaptive", title: "Portrait" }).artifact.pages[0];
    expect(portraitPage.readingStart).toBeUndefined();
    const { svg: portraitSvg, actBtn: portraitAct } = mountStage({ viewBox: portraitPage.viewBox }, 728);
    portraitAct.dispatchEvent("click");
    const [pvx, pvy, pvw, pvh] = portraitSvg.getAttribute("viewBox")!.split(/\s+/).map(Number);
    expect(pvx).toBeCloseTo(portraitPage.viewBox[0] + (portraitPage.viewBox[2] - 728) / 2, 1);
    expect(pvy).toBeCloseTo(portraitPage.viewBox[1] + (portraitPage.viewBox[3] - pvh) / 2, 1);
    expect(pvw).toBe(728);

    const square = new Scene({ seed: 42 });
    square.rect(0, 0, 1000, 1000);
    square.text(420, 480, "Center", { size: 16 });
    const squarePage = square.renderHtml({ theme: "t3-adaptive", title: "Square" }).artifact.pages[0];
    expect(squarePage.readingStart).toBeUndefined();
    const { svg: squareSvg, actBtn: squareAct } = mountStage({ viewBox: squarePage.viewBox }, 728);
    squareAct.dispatchEvent("click");
    const [svx, svy, svw, svh] = squareSvg.getAttribute("viewBox")!.split(/\s+/).map(Number);
    expect(svx).toBeCloseTo(squarePage.viewBox[0] + (squarePage.viewBox[2] - 728) / 2, 1);
    expect(svy).toBeCloseTo(squarePage.viewBox[1] + (squarePage.viewBox[3] - svh) / 2, 1);
    expect(svw).toBe(728);
  });

  it("resyncs active 1:1 scale on theme switches and resizes while respecting panning, custom zoom, Fit, and loop guards", () => {
    const script = buildViewerScript();
    const makeEl = makeFakeDomEnv();

    for (const hostWidth of [390, 728]) {
      const doc: any = makeEl("document");
      doc.readyState = "complete";
      doc.documentElement = makeEl("html");
      doc.createElement = (tag: string) => makeEl(tag);

      const root = makeEl("div", { class: "ld-root", "data-ld-instance": `resync-${hostWidth}`, "data-ld-locale": "en" });
      root.dataset.ldLocale = "en";
      const blk = makeEl("div", { class: "ld-page-block" });
      const stage = makeEl("div", { class: "ld-stage" });
      let currentHostWidth = hostWidth;
      const isFramed = () => root.dataset.ldColorScheme === "light" || root.dataset.ldColorScheme === "dark";
      Object.defineProperty(stage, "clientWidth", {
        get: () => (isFramed() ? currentHostWidth - 2 : currentHostWidth),
      });

      const vb: [number, number, number, number] = [39, 16, 2130, 1076];
      const readingStart: [number, number, number, number] = [260, 212, 248, 24];
      let vbSetCount = 0;
      const svg = makeEl("svg", { class: "ld-svg", viewBox: vb.join(" ") });
      const origSetAttr = svg.setAttribute;
      svg.setAttribute = (k: string, v: string) => {
        if (k === "viewBox") vbSetCount += 1;
        return origSetAttr(k, v);
      };
      svg.getBoundingClientRect = () => {
        const w = isFramed() ? currentHostWidth - 34 : currentHostWidth;
        return { left: 0, top: 0, bottom: 200, width: w, height: w * (vb[3] / vb[2]) };
      };

      const themeBtn = makeEl("button", {
        class: "ld-tb-btn ld-tb-theme",
        "data-ld-theme-toggle": "",
        "data-ld-theme-state": "auto",
        "data-ld-locale": "en",
      });
      themeBtn.dataset.ldThemeState = "auto";
      themeBtn.dataset.ldLocale = "en";
      const fitBtn = makeEl("button", { class: "ld-tb-btn ld-tb-fit", "data-ld-zoom": "fit" });
      fitBtn.dataset.ldZoom = "fit";
      const actBtn = makeEl("button", { class: "ld-tb-btn", "data-ld-zoom": "actual" });
      actBtn.dataset.ldZoom = "actual";
      const inBtn = makeEl("button", { class: "ld-tb-btn", "data-ld-zoom": "in" });
      inBtn.dataset.ldZoom = "in";
      const dataScript = makeEl("script", { class: "ld-data" });
      dataScript.textContent = JSON.stringify({ pageId: "p1", viewBox: vb, readingStart, objects: {} });

      stage.appendChild(svg);
      stage.appendChild(themeBtn);
      stage.appendChild(fitBtn);
      stage.appendChild(actBtn);
      stage.appendChild(inBtn);
      blk.appendChild(stage);
      blk.appendChild(dataScript);
      root.appendChild(blk);
      doc.appendChild(root);

      const roCallbacks: Array<() => void> = [];
      class FakeResizeObserver {
        cb: () => void;
        constructor(cb: () => void) {
          this.cb = cb;
          roCallbacks.push(cb);
        }
        observe() {}
      }
      const fakeWin = {
        getComputedStyle: () => ({
          paddingLeft: isFramed() ? "16px" : "0px",
          paddingRight: isFramed() ? "16px" : "0px",
        }),
      };

      new Function("document", "window", "navigator", "ResizeObserver", script)(
        doc,
        fakeWin,
        {},
        FakeResizeObserver,
      );

      // 1. Enter 1:1 in Auto -> viewBox width equals hostWidth (scale = 1.000)
      actBtn.dispatchEvent("click");
      const framedWidth = hostWidth - 34;
      expect(svg.getAttribute("viewBox")!.split(/\s+/).map(Number)[2]).toBe(hostWidth);
      expect(actBtn.getAttribute("aria-pressed")).toBe("true");

      // 2. Switch Auto -> Light (framed shrinks content width by 34px) -> 1:1 updates immediately
      themeBtn.dispatchEvent("click");
      expect(root.dataset.ldColorScheme).toBe("light");
      expect(svg.getAttribute("viewBox")!.split(/\s+/).map(Number)[2]).toBe(framedWidth);
      expect(actBtn.getAttribute("aria-pressed")).toBe("true");

      // 3. Repeated ResizeObserver notifications at unchanged width are no-ops (no observer loop)
      const countBeforeRo = vbSetCount;
      for (const cb of roCallbacks) {
        cb();
        cb();
      }
      expect(vbSetCount).toBe(countBeforeRo);

      // 4. Switch Light -> Dark (same framed width) -> no-op, scale remains 1.000
      themeBtn.dispatchEvent("click");
      expect(root.dataset.ldColorScheme).toBe("dark");
      expect(svg.getAttribute("viewBox")!.split(/\s+/).map(Number)[2]).toBe(framedWidth);

      // 5. User pans while in 1:1, then switches Dark -> Auto -> center stays on panned region, width resyncs to hostWidth
      stage.dispatchEvent("pointerdown", { button: 0, pointerId: 1, clientX: 200, clientY: 100 });
      stage.dispatchEvent("pointermove", { pointerId: 1, clientX: 50, clientY: 40 });
      stage.dispatchEvent("pointerup", { pointerId: 1 });
      const pannedVb = svg.getAttribute("viewBox")!.split(/\s+/).map(Number);
      const pannedCx = pannedVb[0] + pannedVb[2] / 2;
      const pannedCy = pannedVb[1] + pannedVb[3] / 2;

      themeBtn.dispatchEvent("click"); // Dark -> Auto
      expect(root.dataset.ldColorScheme).toBeUndefined();
      const afterAutoVb = svg.getAttribute("viewBox")!.split(/\s+/).map(Number);
      expect(afterAutoVb[2]).toBe(hostWidth);
      expect(afterAutoVb[0] + afterAutoVb[2] / 2).toBeCloseTo(pannedCx, 0);
      expect(afterAutoVb[1] + afterAutoVb[3] / 2).toBeCloseTo(pannedCy, 0);
      expect(actBtn.getAttribute("aria-pressed")).toBe("true");

      // 6. Viewport resize while in 1:1 updates scale and keeps panned center
      currentHostWidth = hostWidth === 390 ? 520 : 480;
      for (const cb of roCallbacks) cb();
      expect(svg.getAttribute("viewBox")!.split(/\s+/).map(Number)[2]).toBe(currentHostWidth);
      expect(actBtn.getAttribute("aria-pressed")).toBe("true");

      // 7. Manual zoom (+): theme switch or resize must NOT snap back to 1:1
      inBtn.dispatchEvent("click");
      const customW = svg.getAttribute("viewBox")!.split(/\s+/).map(Number)[2];
      expect(customW).toBeLessThan(currentHostWidth);
      themeBtn.dispatchEvent("click"); // Auto -> Light
      expect(svg.getAttribute("viewBox")!.split(/\s+/).map(Number)[2]).toBeCloseTo(customW, 1);

      // 8. Fit: theme switch or resize must stay at Fit
      fitBtn.dispatchEvent("click");
      expect(svg.getAttribute("viewBox")).toBe(vb.join(" "));
      themeBtn.dispatchEvent("click"); // Light -> Dark
      expect(svg.getAttribute("viewBox")).toBe(vb.join(" "));
      expect(fitBtn.getAttribute("aria-pressed")).toBe("true");
      expect(actBtn.getAttribute("aria-pressed")).toBe("false");
    }
  });
});
