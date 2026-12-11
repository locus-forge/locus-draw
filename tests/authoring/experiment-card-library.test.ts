import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { Bounds, Scene, assertNativeBindings, boundsFor, layout } from "../../src/index.js";
import { loadLibraryManifestSync } from "../../src/cli/settings.js";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const EXPERIMENT_LIB_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries/experiment-card", import.meta.url),
);
const CLI_ENTRY = fileURLToPath(new URL("../../src/bin/locus-draw.ts", import.meta.url));
const TSX_LOADER = createRequire(import.meta.url).resolve("tsx");

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  tempDirs.push(dir);
  return dir;
}

function runCli(cwd: string, home: string, ...args: string[]) {
  return spawnSync(process.execPath, ["--import", TSX_LOADER, CLI_ENTRY, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
}

function makeValidCardProps(overrides: Record<string, unknown> = {}) {
  return {
    id: "exp-sample",
    experimentId: "exp-sample-001 · v1",
    title: "Direct 16:00 market-breadth correction lowers h1 error",
    status: "development_candidate",
    setup: {
      hypothesis: "Inner text and inset panels stay strictly within the outer frame.",
      baseline: "ridge_c11_v2",
      horizon: "1d (h1) · 4 OOF blocks",
      decisionRule: "ΔRMSE <= -0.50% & >= 3/4 blocks",
    },
    math: {
      target: "y = r_{t+1} (bps)",
      model: "Q = c11 + γ · x",
      metric: "ΔRMSE = (RMSE - RMSE_base) / RMSE_base",
    },
    forecast: {
      metrics: [{ label: "ΔRMSE", value: "-0.80%" }],
      gate: { filled: 3, total: 4, label: "3/4" },
    },
    account: {
      metrics: [{ label: "Net vs Cash", value: "+1.10%" }],
      caveat: "No corporate-action gaps.",
    },
    ...overrides,
  };
}

function makeComparisonCards(count: number, { longTitles = false } = {}) {
  const statuses = [
    "development_candidate",
    "no_candidate",
    "economic_result_indeterminate",
    "diagnostic",
    "failed",
    "accepted",
    "0-fit",
  ];
  return Array.from({ length: count }, (_, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    return makeValidCardProps({
      id: `card-${num}`,
      experimentId: `exp-run-${num} · v${(idx % 3) + 1}`,
      title: longTitles
        ? `Long hypothesis ${num}: cross-sectional 16:00 dispersion adjustment with stressed turnover cap and multi-block OOF stability audit`
        : `Experiment ${num} breadth ablation`,
      status: statuses[idx % statuses.length],
      protocolMarkdown: `# Protocol ${num}\n\n- **Run:** \`exp-run-${num}\`\n- **Outcome:** Recorded for offline report.`,
    });
  });
}

function assertEveryArrowExplicitlyBound(
  scene: Scene,
  cardsById: Record<string, { bindingTarget?: Record<string, unknown> }>,
  relations: Array<{ id: string; from: string; to: string }>,
  edgesById: Record<string, { arrow: Record<string, unknown> }>,
) {
  assertNativeBindings(scene.elements);
  const arrows = scene.elements.filter((el) => el.type === "arrow");
  expect(arrows).toHaveLength(relations.length);
  for (const rel of relations) {
    const arrow = edgesById[rel.id].arrow;
    const startBinding = arrow.startBinding as { elementId?: string } | null | undefined;
    const endBinding = arrow.endBinding as { elementId?: string } | null | undefined;
    expect(startBinding?.elementId).toBe(String(cardsById[rel.from].bindingTarget?.id));
    expect(endBinding?.elementId).toBe(String(cardsById[rel.to].bindingTarget?.id));
  }
}

function assertExcalidrawHtmlParity(scene: Scene, html: string, expectedCardCount: number, expectedArrowCount: number) {
  const excalidraw = JSON.parse(scene.toJson());
  const cardFrames = excalidraw.elements.filter(
    (el: Record<string, unknown>) => el.type === "rectangle" && Number(el.strokeWidth) === 1.5,
  );
  expect(cardFrames).toHaveLength(expectedCardCount);
  for (const frame of cardFrames) {
    expect(html).toContain(`x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}"`);
  }
  const arrows = excalidraw.elements.filter((el: Record<string, unknown>) => el.type === "arrow");
  expect(arrows).toHaveLength(expectedArrowCount);
  for (const arrow of arrows) {
    const pts = arrow.points as Array<[number, number]>;
    const pathCmds = pts
      .map(([dx, dy], idx) => `${idx === 0 ? "M" : "L"}${Number(arrow.x) + dx} ${Number(arrow.y) + dy}`)
      .join("");
    expect(html).toContain(`d="${pathCmds}"`);
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("ADR-015 experiment-card Locus Draw Library example", () => {
  it("passes strict library.json v1 manifest validation and CLI library list/show discovery", () => {
    const manifest = loadLibraryManifestSync(EXPERIMENT_LIB_DIR);
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.name).toBe("experiment-card");
    expect(manifest.themes).toHaveLength(1);
    expect(manifest.themes[0].export).toBe("RESEARCH_THEME");
    expect(manifest.components).toHaveLength(2);
    expect(manifest.components.map((c) => c.name)).toEqual(["experimentCard", "experimentComparison"]);
    expect(manifest.components[0].returns).toBe("PlacedBlock");
    expect(manifest.components[1].kind).toBe("composite");
    expect(manifest.examples).toHaveLength(1);
    expect(manifest.examples[0].summary).toContain("Four-card");

    const projectDir = makeTempDir("locus-exp-card-proj-");
    const homeDir = makeTempDir("locus-exp-card-home-");
    mkdirSync(join(projectDir, ".locus"), { recursive: true });
    writeFileSync(
      join(projectDir, ".locus", "locus.draw.json"),
      JSON.stringify({
        method: "js",
        libraries: [{ name: "experiment-card", path: EXPERIMENT_LIB_DIR }],
      }),
    );

    const listRes = runCli(projectDir, homeDir, "library", "list", "--project", projectDir, "--json");
    expect(listRes.status).toBe(0);
    const listData = JSON.parse(listRes.stdout);
    expect(listData.libraries.some((lib: { name: string }) => lib.name === "experiment-card")).toBe(true);

    const showRes = runCli(projectDir, homeDir, "library", "show", "experiment-card", "--project", projectDir, "--json");
    expect(showRes.status).toBe(0);
    const showData = JSON.parse(showRes.stdout);
    expect(showData.name).toBe("experiment-card");
    expect(showData.format).toBe("manifest-v1");
    expect(showData.components.map((c: { name: string }) => c.name)).toEqual([
      "experimentCard",
      "experimentComparison",
    ]);
    expect(showData.themes.map((t: { name: string }) => t.name)).toContain("RESEARCH_THEME");
    expect(showData.examples).toHaveLength(1);
  });

  it("builds identical Excalidraw and offline self-contained split-right HTML with optional pinned protocolBaseUrl and all CLI modes", async () => {
    const exampleMod = await import(
      new URL("../../examples/custom-libraries/experiment-card/examples/ablation-comparison.mjs", import.meta.url).href
    );

    // Every cited protocol file must exist on disk inside the library
    for (const detail of exampleMod.ABLATION_DETAILS) {
      for (const sourcePath of detail.sources ?? []) {
        expect(existsSync(join(EXPERIMENT_LIB_DIR, sourcePath))).toBe(true);
      }
    }

    // 1. Directory output mode
    const outDir = makeTempDir("locus-exp-card-out-");
    const written = await exampleMod.writeAblationComparisonOutputs(outDir);
    expect(written.excalidrawPath).toBe(join(outDir, "ablation-comparison.excalidraw"));
    expect(written.htmlPath).toBe(join(outDir, "ablation-comparison.html"));
    expect(() => assertNativeBindings(written.scene.elements)).not.toThrow();

    const excalidraw = JSON.parse(readFileSync(written.excalidrawPath, "utf8"));
    const html = readFileSync(written.htmlPath, "utf8");
    const { artifact, diagnostics } = written.scene.renderHtml(exampleMod.ABLATION_HTML_OPTIONS);
    expect(diagnostics).toEqual([]);

    const page = artifact.pages[0];
    expect(Object.keys(page.objects)).toEqual(
      expect.arrayContaining([
        "node:exp-breadth-014",
        "node:exp-vol-damp-015",
        "node:exp-cost-gate-016",
        "node:exp-tail-diag-017",
        "edge:edge-vol-ablation",
        "edge:edge-cost-replay",
        "edge:edge-tail-audit",
      ]),
    );
    expect(page.objects["edge:edge-vol-ablation"]).toMatchObject({
      title: "Ablation: volatility damping",
      kindLabel: "Ablation",
      statusLabel: "Rejected branch",
    });
    expect(page.objects["edge:edge-tail-audit"]).toMatchObject({
      title: "Diagnostic: tail residual audit",
      kindLabel: "Diagnostic",
      statusLabel: "0-fit",
    });

    // Verify exact frame & connector parity between exported .excalidraw and HTML SVG
    const cardFrames = excalidraw.elements.filter(
      (el: Record<string, unknown>) => el.type === "rectangle" && Number(el.width) === 464,
    );
    expect(cardFrames).toHaveLength(4);
    for (const frame of cardFrames) {
      expect(html).toContain(`x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}"`);
    }
    const arrows = excalidraw.elements.filter((el: Record<string, unknown>) => el.type === "arrow");
    expect(arrows).toHaveLength(3);
    for (const arrow of arrows) {
      expect((arrow.startBinding as { elementId?: string } | null)?.elementId).toBeTruthy();
      expect((arrow.endBinding as { elementId?: string } | null)?.elementId).toBeTruthy();
      const pts = arrow.points as Array<[number, number]>;
      const pathCmds = pts
        .map(([dx, dy], idx) => `${idx === 0 ? "M" : "L"}${Number(arrow.x) + dx} ${Number(arrow.y) + dy}`)
        .join("");
      expect(html).toContain(`d="${pathCmds}"`);
    }

    // Verify split-right inspector metadata, ADR-015 plane separation, and self-contained offline protocol Markdown
    expect(html).toContain('data-ld-layout="split-right"');
    expect(html).toContain("FORECAST (RMSE)");
    expect(html).toContain("ACCOUNT (₽ ≠ RMSE)");
    expect(html).toContain("4/4 blocks");
    expect(html).toContain("1/4 blocks");
    expect(html).toContain("3/4 blocks");
    expect(html).toContain("ADR-015 · snap 2026-11-30 · 4 experiments");
    // No hardcoded moving blob/dev links in default offline report
    expect(html).not.toContain("blob/dev");

    const dataMatch = /<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(html);
    expect(dataMatch).toBeTruthy();
    const viewerData = JSON.parse(dataMatch![1]);
    for (const [nodeId, protoFile] of [
      ["node:exp-breadth-014", "examples/protocols/exp-breadth-014.md"],
      ["node:exp-vol-damp-015", "examples/protocols/exp-vol-damp-015.md"],
      ["node:exp-cost-gate-016", "examples/protocols/exp-cost-gate-016.md"],
      ["node:exp-tail-diag-017", "examples/protocols/exp-tail-diag-017.md"],
    ]) {
      const obj = viewerData.objects[nodeId];
      expect(obj.detailsHtml).toContain("Sample Protocol:");
      expect(obj.detailsHtml).toContain("Compact Math");
      expect(obj.sources).toContain(protoFile);
    }

    // Optional pinned-revision protocolBaseUrl emits clickable HTTPS links
    const pinnedBase =
      "https://github.com/locus-forge/locus-draw/blob/0123456789abcdef0123456789abcdef01234567/examples/custom-libraries/experiment-card";
    const pinnedHtml = exampleMod.renderAblationComparisonHtml({ protocolBaseUrl: pinnedBase });
    const pinnedData = JSON.parse(/<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(pinnedHtml)![1]);
    expect(pinnedData.objects["node:exp-breadth-014"].detailsHtml).toContain(
      `<a href="${pinnedBase}/examples/protocols/exp-breadth-014.md"`,
    );

    // Custom details replacement regression: caller details (including [] and explicit undefined) replace generated ones
    const customDetailsHtml = exampleMod.renderAblationComparisonHtml({
      details: [
        {
          target: { kind: "node", id: "exp-breadth-014" },
          summary: "Custom override summary",
          details: "Custom **override** body",
          detailsFormat: "commonmark-v1",
        },
      ],
    });
    const customData = JSON.parse(/<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(customDetailsHtml)![1]);
    expect(customData.objects["node:exp-breadth-014"].summary).toBe("Custom override summary");
    expect(customData.objects["node:exp-breadth-014"].detailsHtml).toContain("<strong>override</strong>");

    const emptyDetailsHtml = exampleMod.renderAblationComparisonHtml({ details: [] });
    const emptyData = JSON.parse(/<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(emptyDetailsHtml)![1]);
    expect(emptyData.objects["node:exp-breadth-014"].detailsHtml).toBeUndefined();

    const undefinedDetailsHtml = exampleMod.renderAblationComparisonHtml({ details: undefined });
    const undefinedData = JSON.parse(/<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(undefinedDetailsHtml)![1]);
    expect(undefinedData.objects["node:exp-breadth-014"].detailsHtml).toBeUndefined();

    // 2. Single .excalidraw and 3. Single .html output modes
    const singleDir = makeTempDir("locus-exp-card-single-");
    const singleScenePath = join(singleDir, "custom.excalidraw");
    const singleHtmlPath = join(singleDir, "custom.html");
    const writtenScene = await exampleMod.writeAblationComparisonOutputs(singleScenePath);
    expect(writtenScene.excalidrawPath).toBe(singleScenePath);
    expect(writtenScene.htmlPath).toBeUndefined();
    expect(existsSync(singleScenePath)).toBe(true);

    const writtenHtml = await exampleMod.writeAblationComparisonOutputs(singleHtmlPath);
    expect(writtenHtml.htmlPath).toBe(singleHtmlPath);
    expect(writtenHtml.excalidrawPath).toBeUndefined();
    expect(existsSync(singleHtmlPath)).toBe(true);

    // Multi-point bent connector parity (>2 points, including intermediate bends)
    const { experimentCard } = await import(
      new URL("../../examples/custom-libraries/experiment-card/components/experimentCard.mjs", import.meta.url).href
    );
    const bentScene = new Scene({ target: "t3-html", seed: 19, now: 0 });
    const cardA = experimentCard(bentScene, 0, 0, makeValidCardProps({ id: "bent-a" }));
    const cardB = experimentCard(bentScene, 560, 180, makeValidCardProps({ id: "bent-b" }));
    const bentConn = layout.connectRouted(bentScene, cardA, cardB, {
      from: "right",
      to: "left",
      path: "orthogonal",
      cornerRadius: 0,
      bindings: true,
    });
    assertNativeBindings(bentScene.elements);
    const bentPts = bentConn.arrow.points as Array<[number, number]>;
    expect(bentPts.length).toBeGreaterThan(2);
    const bentExcalidraw = JSON.parse(bentScene.toJson());
    const bentArrowEl = bentExcalidraw.elements.find((el: Record<string, unknown>) => el.type === "arrow");
    const bentHtml = bentScene.toHtml({ title: "Bent Connector Parity" });
    const bentPathCmds = (bentArrowEl.points as Array<[number, number]>)
      .map(([dx, dy], idx) => `${idx === 0 ? "M" : "L"}${Number(bentArrowEl.x) + dx} ${Number(bentArrowEl.y) + dy}`)
      .join("");
    expect(bentHtml).toContain(`d="${bentPathCmds}"`);

    // When dist/ is built, verify all three CLI modes of the runnable example script
    if (existsSync(join(REPO_ROOT, "dist", "index.js"))) {
      const cliOutDir = makeTempDir("locus-exp-card-cli-out-");
      const exampleScript = join(EXPERIMENT_LIB_DIR, "examples", "ablation-comparison.mjs");

      const dirRes = spawnSync(process.execPath, [exampleScript, cliOutDir], { cwd: REPO_ROOT, encoding: "utf8" });
      expect(dirRes.status).toBe(0);
      const cliScene = JSON.parse(readFileSync(join(cliOutDir, "ablation-comparison.excalidraw"), "utf8"));
      const cliHtml = readFileSync(join(cliOutDir, "ablation-comparison.html"), "utf8");
      const cliCardFrames = cliScene.elements.filter(
        (el: Record<string, unknown>) => el.type === "rectangle" && Number(el.width) === 464,
      );
      expect(cliCardFrames.map((f: Record<string, unknown>) => [f.x, f.y, f.width, f.height])).toEqual(
        cardFrames.map((f: Record<string, unknown>) => [f.x, f.y, f.width, f.height]),
      );
      for (const frame of cliCardFrames) {
        expect(cliHtml).toContain(`x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}"`);
      }

      const cliSingleScene = join(cliOutDir, "only-scene.excalidraw");
      const sceneRes = spawnSync(process.execPath, [exampleScript, cliSingleScene], { cwd: REPO_ROOT, encoding: "utf8" });
      expect(sceneRes.status).toBe(0);
      expect(existsSync(cliSingleScene)).toBe(true);

      const cliSingleHtml = join(cliOutDir, "only-report.html");
      const htmlRes = spawnSync(process.execPath, [exampleScript, cliSingleHtml], { cwd: REPO_ROOT, encoding: "utf8" });
      expect(htmlRes.status).toBe(0);
      expect(existsSync(cliSingleHtml)).toBe(true);
    }
  });

  it("enforces all 5 mandatory ADR-015 blocks, handles narrow cards without header overlap, and stays inside frame bounds", async () => {
    const { experimentCard } = await import(
      new URL("../../examples/custom-libraries/experiment-card/components/experimentCard.mjs", import.meta.url).href
    );
    const scene = new Scene({ target: "t3-html", seed: 7 });

    const statuses = [
      "development_candidate",
      "no_candidate",
      "economic_result_indeterminate",
      "diagnostic",
      "failed",
    ];

    for (let i = 0; i < statuses.length; i += 1) {
      const block = experimentCard(
        scene,
        i * 500,
        0,
        makeValidCardProps({
          id: `exp-${i}`,
          experimentId: `exp-check-00${i} · v1`,
          title: `Check card bounds for ${statuses[i]}`,
          status: statuses[i],
        }),
      );

      expect(block.bindingTarget).toBe(block.elements[0]);
      const frame = block.elements[0];
      const frameBounds = boundsFor([frame]);
      expect(block.bounds.left).toBeCloseTo(frameBounds.left, 5);
      expect(block.bounds.top).toBeCloseTo(frameBounds.top, 5);
      expect(block.bounds.right).toBeCloseTo(frameBounds.right, 5);
      expect(block.bounds.bottom).toBeCloseTo(frameBounds.bottom, 5);

      for (const el of block.elements.slice(1)) {
        const b = boundsFor([el]);
        expect(b.left).toBeGreaterThanOrEqual(frameBounds.left - 0.5);
        expect(b.right).toBeLessThanOrEqual(frameBounds.right + 0.5);
        expect(b.top).toBeGreaterThanOrEqual(frameBounds.top - 0.5);
        expect(b.bottom).toBeLessThanOrEqual(frameBounds.bottom + 0.5);
      }
    }

    const narrow = experimentCard(
      scene,
      0,
      600,
      makeValidCardProps({
        id: "exp-narrow",
        width: 220,
        status: "economic_result_indeterminate",
      }),
    );
    const narrowFrame = boundsFor([narrow.elements[0]]);
    const pillRect = narrow.elements[1];
    const headlineEl = narrow.elements[3];
    expect(Number(headlineEl.y)).toBeGreaterThanOrEqual(Number(pillRect.y) + Number(pillRect.height));
    for (const el of narrow.elements.slice(1)) {
      const b = boundsFor([el]);
      expect(b.left).toBeGreaterThanOrEqual(narrowFrame.left - 0.5);
      expect(b.right).toBeLessThanOrEqual(narrowFrame.right + 0.5);
      expect(b.top).toBeGreaterThanOrEqual(narrowFrame.top - 0.5);
      expect(b.bottom).toBeLessThanOrEqual(narrowFrame.bottom + 0.5);
    }

    const countBefore = scene.elements.length;
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({ status: "unknown_verdict" })),
    ).toThrow(/unknown status/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({ setup: undefined })),
    ).toThrow(/setup/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({
        setup: [{ label: "Hypothesis", value: "Bypass array" }],
      })),
    ).toThrow(/setup/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({
        setup: { hypothesis: "h", baseline: "b", horizon: "1d" },
      })),
    ).toThrow(/decisionRule/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({ statusLabel: "" })),
    ).toThrow(/statusLabel/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({ statusLabel: "LINE 1\nLINE 2" })),
    ).toThrow(/single-line/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({
        forecast: { metrics: [{ label: "ΔRMSE", value: "-1%" }], gate: { filled: 5, total: 4 } },
      })),
    ).toThrow(/forecast\.gate\.filled/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({ math: undefined })),
    ).toThrow(/math/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({ forecast: undefined })),
    ).toThrow(/forecast/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({ account: { metrics: [] } })),
    ).toThrow(/account\.metrics/);
    expect(() =>
      experimentCard(scene, 0, 0, makeValidCardProps({ width: 150 })),
    ).toThrow(/too narrow/);
    expect(scene.elements).toHaveLength(countBefore);
  });
});

describe("experimentComparison composite R1 deterministic matrix", () => {
  it("renders 3, 4, and 7 cards with long titles across grid and column modes, nonadjacent skip routes, explicit arrow bindings, and HTML/SVG parity", async () => {
    const { experimentComparison } = await import(
      new URL("../../examples/custom-libraries/experiment-card/components/experimentComparison.mjs", import.meta.url).href
    );

    const matrix = [
      {
        count: 3,
        layoutMode: "grid" as const,
        relations: [
          { id: "r-01-02", from: "card-01", to: "card-02", label: "ablation" },
          { id: "r-01-03", from: "card-01", to: "card-03", label: "replay" },
        ],
      },
      {
        count: 3,
        layoutMode: "column" as const,
        relations: [
          { id: "r-01-02", from: "card-01", to: "card-02", label: "step 1" },
          { id: "r-01-03", from: "card-01", to: "card-03", label: "skip-level" },
        ],
      },
      {
        count: 4,
        layoutMode: "grid" as const,
        relations: [
          { id: "r-01-02", from: "card-01", to: "card-02", label: "vol-damp" },
          { id: "r-01-03", from: "card-01", to: "card-03", label: "12 bps" },
          { id: "r-01-04", from: "card-01", to: "card-04", label: "cross-col" },
        ],
      },
      {
        count: 4,
        layoutMode: "column" as const,
        relations: [
          { id: "r-01-02", from: "card-01", to: "card-02", label: "ablation" },
          { id: "r-02-03", from: "card-02", to: "card-03", label: "replay" },
          { id: "r-01-04", from: "card-01", to: "card-04", label: "skip 3" },
        ],
      },
      {
        count: 7,
        layoutMode: "grid" as const,
        relations: [
          { id: "r-01-02", from: "card-01", to: "card-02", label: "branch A" },
          { id: "r-01-03", from: "card-01", to: "card-03", label: "branch B" },
          { id: "r-02-04", from: "card-02", to: "card-04", label: "audit" },
          { id: "r-03-05", from: "card-03", to: "card-05", label: "v2" },
          { id: "r-04-06", from: "card-04", to: "card-06", label: "v3" },
          { id: "r-01-05", from: "card-01", to: "card-05", label: "skip left" },
          { id: "r-02-06", from: "card-02", to: "card-06", label: "skip right" },
          { id: "r-05-07", from: "card-05", to: "card-07", label: "final" },
        ],
      },
      {
        count: 7,
        layoutMode: "column" as const,
        relations: [
          { id: "r-01-02", from: "card-01", to: "card-02", label: "step 1" },
          { id: "r-02-03", from: "card-02", to: "card-03", label: "step 2" },
          { id: "r-03-04", from: "card-03", to: "card-04", label: "step 3" },
          { id: "r-01-07", from: "card-01", to: "card-07", label: "outer skip" },
          { id: "r-02-04", from: "card-02", to: "card-04", label: "inner skip" },
        ],
      },
    ];

    for (const testCase of matrix) {
      const scene = new Scene({ target: "t3-html", seed: 101, now: 0 });
      const cards = makeComparisonCards(testCase.count, { longTitles: true });
      const result = experimentComparison(
        scene,
        {
          title: `Matrix ${testCase.count} cards (${testCase.layoutMode})`,
          subtitle: "Deterministic long-title layout and skip-level routing check",
          cards,
          relations: testCase.relations,
        },
        { layoutMode: testCase.layoutMode },
      );

      expect(Object.keys(result.cards)).toHaveLength(testCase.count);
      expect(Object.keys(result.edges)).toHaveLength(testCase.relations.length);
      expect(result.validation.errors.filter((e) => e.code === "arrow-through-block")).toEqual([]);
      expect(result.validation.errors.filter((e) => e.code === "block-overlap")).toEqual([]);

      // Explicit startBinding & endBinding check on every arrow element
      assertEveryArrowExplicitlyBound(scene, result.cards, testCase.relations, result.edges);

      // HTML rendering has zero diagnostics and exact .excalidraw <-> HTML SVG parity
      const { diagnostics } = result.renderHtml();
      expect(diagnostics).toEqual([]);
      const html = result.toHtml();
      assertExcalidrawHtmlParity(scene, html, testCase.count, testCase.relations.length);
    }
    // Disjoint zigzag cross-column gutter routes (left row 0 -> right row 1 -> left row 2) are accepted cleanly
    const zigzagScene = new Scene({ target: "t3-html", seed: 77, now: 0 });
    const zigzagCards = makeComparisonCards(6);
    const zigzagRelations = [
      { id: "zig-1", from: "card-01", to: "card-04", label: "step A" },
      { id: "zig-2", from: "card-04", to: "card-05", label: "step B" },
    ];
    const zigzagRes = experimentComparison(
      zigzagScene,
      { cards: zigzagCards, relations: zigzagRelations },
      { layoutMode: "grid" },
    );
    expect(zigzagRes.validation.ok).toBe(true);
    assertEveryArrowExplicitlyBound(zigzagScene, zigzagRes.cards, zigzagRelations, zigzagRes.edges);

    // 4-line title stacks cleanly above subtitle and first card without overlap
    const multiHeaderScene = new Scene({ target: "t3-html", seed: 78, now: 0 });
    const multiHeaderRes = experimentComparison(
      multiHeaderScene,
      {
        title: "Line 1\nLine 2\nLine 3\nLine 4",
        subtitle: "Subtitle line 1\nSubtitle line 2",
        cards: makeComparisonCards(2),
      },
      { layoutMode: "grid" },
    );
    const titleEl = multiHeaderScene.elements[0];
    const subtitleEl = multiHeaderScene.elements[1];
    expect(boundsFor([subtitleEl]).top).toBeGreaterThanOrEqual(boundsFor([titleEl]).bottom);
    expect(multiHeaderRes.cards["card-01"].bounds.top).toBeGreaterThan(boundsFor([subtitleEl]).bottom);
  });

  it("refuses invalid endpoints, duplicate IDs, reciprocal pairs, crossings, self-interior routes, dense topologies, and mid-draw/details failures without mutating scene elements or bindings", async () => {
    const { experimentComparison } = await import(
      new URL("../../examples/custom-libraries/experiment-card/components/experimentComparison.mjs", import.meta.url).href
    );
    const { experimentCard } = await import(
      new URL("../../examples/custom-libraries/experiment-card/components/experimentCard.mjs", import.meta.url).href
    );

    // Pre-populate scene with an explicit binding AND a standalone experimentCard (block withSemanticId)
    const scene = new Scene({ target: "t3-html", seed: 42, now: 0 });
    const preRect = scene.rect(0, 0, 80, 40, { color: "#1e293b" });
    scene.registerBinding({
      target: { kind: "node", id: "existing-anchor" },
      title: "Existing anchor",
      elementIds: [String(preRect.id)],
      anchorId: String(preRect.id),
    });
    experimentCard(scene, 0, 1200, makeValidCardProps({ id: "standalone-card-id" }));

    const elementsSnapshot = [...scene.elements];
    const bindingsSnapshot = [...scene.getBindings()];
    const assertUntouched = () => {
      expect(scene.elements).toEqual(elementsSnapshot);
      expect([...scene.getBindings()]).toEqual(bindingsSnapshot);
    };

    const cards4 = makeComparisonCards(4);
    const cards7 = makeComparisonCards(7);

    // Unknown endpoint
    expect(() =>
      experimentComparison(scene, {
        cards: cards4,
        relations: [{ id: "bad-ep", from: "card-01", to: "does-not-exist" }],
      }),
    ).toThrow(/unknown 'to' card/);
    assertUntouched();

    // Duplicate card ID
    expect(() =>
      experimentComparison(scene, {
        cards: [cards4[0], { ...cards4[1], id: cards4[0].id }],
      }),
    ).toThrow(/duplicate card id/);
    assertUntouched();

    // Semantic ID collision with pre-existing scene binding
    expect(() =>
      experimentComparison(scene, {
        cards: [{ ...cards4[0], id: "existing-anchor" }],
      }),
    ).toThrow(/collides with an existing semantic node binding/);
    assertUntouched();

    // Semantic ID collision with standalone experimentCard (block-derived withSemanticId)
    expect(() =>
      experimentComparison(scene, {
        cards: [{ ...cards4[0], id: "standalone-card-id" }],
      }),
    ).toThrow(/collides with an existing semantic node binding/);
    assertUntouched();

    // Invalid details/sources shape (non-array sources: {}) fails cleanly with zero stale elements or bindings
    expect(() =>
      experimentComparison(scene, {
        cards: [{ ...cards4[0], sources: {} }],
      }),
    ).toThrow(/sources.*array/);
    assertUntouched();

    // Self-loop
    expect(() =>
      experimentComparison(scene, {
        cards: cards4,
        relations: [{ id: "self", from: "card-01", to: "card-01" }],
      }),
    ).toThrow(/itself/);
    assertUntouched();

    // Reciprocal pair (A -> B and B -> A) naming both relation IDs
    expect(() =>
      experimentComparison(scene, {
        cards: cards4,
        relations: [
          { id: "rel-ab", from: "card-01", to: "card-02" },
          { id: "rel-ba", from: "card-02", to: "card-01" },
        ],
      }),
    ).toThrow(/rel-ab.*rel-ba.*graph-layout/);
    assertUntouched();

    // 7-card shared center-gutter conflict (card-01 -> card-04 and card-01 -> card-06) naming both IDs
    expect(() =>
      experimentComparison(
        scene,
        {
          cards: cards7,
          relations: [
            { id: "gutter-a", from: "card-01", to: "card-04" },
            { id: "gutter-b", from: "card-01", to: "card-06" },
          ],
        },
        { layoutMode: "grid" },
      ),
    ).toThrow(/gutter-a.*gutter-b.*graph-layout/);
    assertUntouched();

    // 4-card column crossing outer skip-level routes (1 -> 3 and 2 -> 4) refused naming both IDs
    expect(() =>
      experimentComparison(
        scene,
        {
          cards: cards4,
          relations: [
            { id: "col-skip-13", from: "card-01", to: "card-03" },
            { id: "col-skip-24", from: "card-02", to: "card-04" },
          ],
        },
        { layoutMode: "column" },
      ),
    ).toThrow(/col-skip-13.*col-skip-24.*graph-layout/);
    assertUntouched();

    // Straight edge leaving the far left side of left card toward right card cuts through its own source interior
    expect(() =>
      experimentComparison(
        scene,
        {
          cards: cards4.slice(0, 2),
          relations: [
            { id: "self-cut", from: "card-01", to: "card-02", fromSide: "left", toSide: "left", path: "straight" },
          ],
        },
        { layoutMode: "grid" },
      ),
    ).toThrow(/self-cut.*interior/);
    assertUntouched();

    // Dense K4 topology (6 edges on 4 cards) refused with actionable graph-layout / diagram.flow guidance
    expect(() =>
      experimentComparison(scene, {
        cards: cards4,
        relations: [
          { id: "e1", from: "card-01", to: "card-02" },
          { id: "e2", from: "card-01", to: "card-03" },
          { id: "e3", from: "card-01", to: "card-04" },
          { id: "e4", from: "card-02", to: "card-03" },
          { id: "e5", from: "card-02", to: "card-04" },
          { id: "e6", from: "card-03", to: "card-04" },
        ],
      }),
    ).toThrow(/diagram\.flow|graph-layout/);
    assertUntouched();

    // Invalid width / grid budget too narrow for effective card width (2*464 + 112 = 1040 > 832)
    expect(() =>
      experimentComparison(scene, { cards: cards4 }, { layoutMode: "grid", cardWidth: 464, availableWidth: 832 }),
    ).toThrow(/1040px.*832px/);
    assertUntouched();

    // Auto mode fallback checks single-card fit
    expect(() =>
      experimentComparison(scene, { cards: cards4 }, { availableWidth: 180 }),
    ).toThrow(/cannot fit a single card/);
    assertUntouched();

    // Mid-draw failure: card 1 draws cleanly, card 2 has invalid status -> elements & bindings roll back cleanly
    expect(() =>
      experimentComparison(scene, {
        cards: [cards4[0], { ...cards4[1], status: "invalid_status_mid_draw" }],
      }),
    ).toThrow(/unknown status/);
    assertUntouched();

    // Prototype-safe IDs ("constructor", "toString") compose cleanly without prototype collisions
    const protoScene = new Scene({ target: "t3-html", seed: 9, now: 0 });
    const protoRes = experimentComparison(protoScene, {
      cards: [
        makeValidCardProps({ id: "constructor", experimentId: "exp-proto-1" }),
        makeValidCardProps({ id: "toString", experimentId: "exp-proto-2" }),
      ],
      relations: [{ id: "valueOf", from: "constructor", to: "toString", label: "proto-safe" }],
    });
    expect(Object.getPrototypeOf(protoRes.cards)).toBeNull();
    expect(Object.getPrototypeOf(protoRes.edges)).toBeNull();
    expect(protoRes.cards.constructor).toBeDefined();
    expect(protoRes.edges.valueOf).toBeDefined();
    expect(protoRes.renderHtml().diagnostics).toEqual([]);
  });

  it("evaluates fixed-frame renderBounds via validateDiagram (output-clipped), auto-falls back from 832px to column, and enforces protocol containment & URL encoding", async () => {
    const { experimentComparison } = await import(
      new URL("../../examples/custom-libraries/experiment-card/components/experimentComparison.mjs", import.meta.url).href
    );

    // 1. Auto layout mode with availableWidth = 832 and explicit cardWidth = 464 falls back to column (needs 1040px for grid)
    const fallbackScene = new Scene({ target: "t3-html", seed: 5, now: 0 });
    const cards3 = makeComparisonCards(3);
    const fallback = experimentComparison(
      fallbackScene,
      { cards: cards3 },
      { cardWidth: 464, availableWidth: 832 },
    );
    expect(fallback.cards["card-01"].bounds.left).toBe(fallback.cards["card-02"].bounds.left);
    expect(fallback.cards["card-02"].bounds.top).toBeGreaterThan(fallback.cards["card-01"].bounds.bottom);

    // 2. Fixed-frame renderBounds: tight bounds trigger output-clipped; generous bounds pass
    const clippedScene = new Scene({ target: "t3-html", seed: 12, now: 0 });
    const tightBounds = new Bounds(0, 0, 500, 400);
    const clippedRes = experimentComparison(
      clippedScene,
      { cards: cards3 },
      { layoutMode: "grid", renderBounds: tightBounds },
    );
    expect(clippedRes.validation.ok).toBe(false);
    expect(clippedRes.validation.errors.some((issue) => issue.code === "output-clipped")).toBe(true);

    // strictBounds: true throws and rolls back
    const strictScene = new Scene({ target: "t3-html", seed: 12, now: 0 });
    expect(() =>
      experimentComparison(
        strictScene,
        { cards: cards3 },
        { layoutMode: "grid", renderBounds: { x: 0, y: 0, width: 500, height: 400 }, strictBounds: true },
      ),
    ).toThrow(/output-clipped/);
    expect(strictScene.elements).toHaveLength(0);
    expect(strictScene.getBindings()).toHaveLength(0);

    // Exact geometric block.bounds fails strictBounds because painted frame strokes bleed past exact box
    const exactGeoScene = new Scene({ target: "t3-html", seed: 12, now: 0 });
    expect(() =>
      experimentComparison(
        exactGeoScene,
        { cards: cards3 },
        { layoutMode: "grid", renderBounds: clippedRes.block.bounds, strictBounds: true },
      ),
    ).toThrow(/output-clipped/);
    expect(exactGeoScene.elements).toHaveLength(0);

    // Generous renderBounds (clearing stroke half-width) passes cleanly
    const generousBounds = {
      x: clippedRes.block.bounds.left - 16,
      y: clippedRes.block.bounds.top - 16,
      width: clippedRes.block.bounds.width + 32,
      height: clippedRes.block.bounds.height + 32,
    };
    const fitScene = new Scene({ target: "t3-html", seed: 12, now: 0 });
    const fitRes = experimentComparison(
      fitScene,
      { cards: cards3 },
      { layoutMode: "grid", renderBounds: generousBounds, strictBounds: true },
    );
    expect(fitRes.validation.ok).toBe(true);

    // 3. Protocol path canonical containment (symlink escape refused) + query-preserving URL & Markdown link escaping
    const rootDir = makeTempDir("locus-proto-root-");
    const outsideDir = makeTempDir("locus-proto-outside-");
    const secretFile = join(outsideDir, "secret.md");
    writeFileSync(secretFile, "# Secret outside root\n", "utf8");
    const escapedLink = join(rootDir, "escaped.md");
    symlinkSync(secretFile, escapedLink);

    const nestedDir = join(rootDir, "protocols", "run 1");
    mkdirSync(nestedDir, { recursive: true });
    writeFileSync(join(nestedDir, "proof).md"), "# Nested Protocol\n\nLoaded safely from disk.\n", "utf8");

    const symScene = new Scene({ target: "t3-html", seed: 3 });
    expect(() =>
      experimentComparison(
        symScene,
        {
          cards: [makeValidCardProps({ id: "sym-card", protocolPath: "escaped.md" })],
        },
        { protocolRootDir: rootDir },
      ),
    ).toThrow(/symlink|escapes/);
    expect(symScene.elements).toHaveLength(0);

    // Nested path with spaces & parenthesis + base URL with query (?q=ref) appends to pathname and escapes Markdown link
    const urlScene = new Scene({ target: "t3-html", seed: 4 });
    const urlRes = experimentComparison(
      urlScene,
      {
        cards: [
          makeValidCardProps({
            id: "disk-card",
            protocolPath: "protocols/run 1/proof).md",
          }),
          makeValidCardProps({
            id: "inline-card",
            protocolPath: "protocols/run 1/proof).md",
            protocolMarkdown: "### Inline Override\n\nTakes precedence over file.",
          }),
        ],
      },
      {
        protocolRootDir: rootDir,
        protocolBaseUrl: "https://github.com/locus-forge/locus-draw/blob/deadbeef1234/docs/?q=ref",
      },
    );
    const urlHtml = urlRes.toHtml();
    const urlData = JSON.parse(/<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(urlHtml)![1]);
    expect(urlData.objects["node:disk-card"].detailsHtml).toContain("Loaded safely from disk.");
    expect(urlData.objects["node:disk-card"].detailsHtml).toContain(
      '<a href="https://github.com/locus-forge/locus-draw/blob/deadbeef1234/docs/protocols/run%201/proof%29.md?q=ref"',
    );
    expect(urlData.objects["node:inline-card"].detailsHtml).toContain("Takes precedence over file.");
    expect(urlData.objects["node:inline-card"].detailsHtml).not.toContain("Loaded safely from disk.");
  });
});
