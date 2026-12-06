import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { Scene, assertNativeBindings, boundsFor, layout } from "../../src/index.js";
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
    expect(manifest.components).toHaveLength(1);
    expect(manifest.components[0].name).toBe("experimentCard");
    expect(manifest.components[0].returns).toBe("PlacedBlock");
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
    expect(showData.components.map((c: { name: string }) => c.name)).toContain("experimentCard");
    expect(showData.themes.map((t: { name: string }) => t.name)).toContain("RESEARCH_THEME");
    expect(showData.examples).toHaveLength(1);
  });

  it("builds identical Excalidraw and split-right HTML outputs with verified sample protocols and clickable inspector links", async () => {
    const exampleMod = await import(
      new URL("../../examples/custom-libraries/experiment-card/examples/ablation-comparison.mjs", import.meta.url).href
    );

    // Every cited protocol file must exist on disk inside the library
    for (const detail of exampleMod.ABLATION_DETAILS) {
      for (const sourcePath of detail.sources ?? []) {
        expect(existsSync(join(EXPERIMENT_LIB_DIR, sourcePath))).toBe(true);
      }
    }

    const outDir = makeTempDir("locus-exp-card-out-");
    const written = await exampleMod.writeAblationComparisonOutputs(outDir);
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
      const pts = arrow.points as Array<[number, number]>;
      const pathCmds = pts
        .map(([dx, dy], idx) => `${idx === 0 ? "M" : "L"}${Number(arrow.x) + dx} ${Number(arrow.y) + dy}`)
        .join("");
      expect(html).toContain(`d="${pathCmds}"`);
    }

    // Also verify multi-point bent connector parity (>2 points, including intermediate bends)
    // between serialized .excalidraw and rendered HTML SVG.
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

    // Verify split-right inspector metadata, ADR-015 plane separation, and clickable protocol links
    expect(html).toContain('data-ld-layout="split-right"');
    expect(html).toContain("FORECAST (RMSE)");
    expect(html).toContain("ACCOUNT (₽ ≠ RMSE)");
    expect(html).toContain("4/4 blocks");
    expect(html).toContain("1/4 blocks");
    expect(html).toContain("3/4 blocks");
    expect(html).toContain("ADR-015 · snap 2026-11-30 · 4 experiments");

    const dataMatch = /<script\b[^>]*class="ld-data"[^>]*>([^<]*)<\/script>/.exec(html);
    expect(dataMatch).toBeTruthy();
    const viewerData = JSON.parse(dataMatch![1]);
    for (const nodeId of [
      "node:exp-breadth-014",
      "node:exp-vol-damp-015",
      "node:exp-cost-gate-016",
      "node:exp-tail-diag-017",
    ]) {
      const obj = viewerData.objects[nodeId];
      expect(obj.detailsHtml).toContain('<a href="https://github.com/locus-forge/locus-draw/blob/dev/examples/custom-libraries/experiment-card/examples/protocols/');
    }

    // When dist/ is built, also verify the actual runnable example CLI command produces identical parity
    if (existsSync(join(REPO_ROOT, "dist", "index.js"))) {
      const cliOutDir = makeTempDir("locus-exp-card-cli-out-");
      const exampleScript = join(EXPERIMENT_LIB_DIR, "examples", "ablation-comparison.mjs");
      const res = spawnSync(process.execPath, [exampleScript, cliOutDir], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      });
      expect(res.status).toBe(0);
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

    // Narrow card (width: 220) with longest status ("INDETERMINATE"):
    // badge and headline must stack cleanly with zero overlap, and all elements stay inside frame.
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

    // Mandatory ADR-015 blocks & narrow width validation must throw WITHOUT leaving stray elements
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
