import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Scene, assertNativeBindings, layout } from "@locus-forge/locus-draw";
import { experimentCard } from "../components/experimentCard.mjs";
import { RESEARCH_THEME } from "../themes/research.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PROTOCOL_BASE_URL =
  "https://github.com/locus-forge/locus-draw/blob/dev/examples/custom-libraries/experiment-card/examples/protocols";

export const ABLATION_DETAILS = [
  {
    target: { kind: "node", id: "exp-breadth-014" },
    summary: "Direct 16:00 market-breadth term improves h1 RMSE across all 4 OOF blocks and stays positive after baseline replay costs.",
    details: [
      "### Sample protocol summary",
      "- **Hypothesis:** Adding a direct linear breadth correction measured at `16:00 MSK` reduces next-day (`h1`) close-to-close error during regime shifts.",
      "- **Refutation rule:** Reject if `ΔRMSE > -0.50%` or fewer than `3/4` chronological OOF blocks improve.",
      "- **Result separation (`₽ ≠ RMSE`):** Forecast accuracy passes `4/4` OOF blocks (`-1.84%`). Causal account replay (`4 bps` friction) ends `+3.40%` vs `Cash 0%` and `+1.15%` vs `ridge_c11_v2`.",
      `- **Protocol:** [Sample protocol: exp-breadth-014.md](${PROTOCOL_BASE_URL}/exp-breadth-014.md)`,
    ].join("\n"),
    detailsFormat: "commonmark-v1",
    sources: ["examples/protocols/exp-breadth-014.md"],
  },
  {
    target: { kind: "node", id: "exp-vol-damp-015" },
    summary: "Volatility-damped breadth scaling degrades RMSE (+0.62%) and fails block stability (1/4). Preserved at equal prominence as a negative result.",
    details: [
      "### Negative result record",
      "- **Hypothesis:** Dividing `breadth_1600` by realized 20-day volatility (`σ_20`) prevents over-reaction on high-dispersion sessions.",
      "- **Outcome:** Over-damping suppresses the exact high-breadth days where the signal carries information; `RMSE` worsens by `+0.62%` (`1/4` OOF blocks).",
      "- **Account plane:** Replay drops `-1.10%` vs `Cash 0%` (`-3.35%` vs `ridge_c11_v2`). Retained in the lineage so follow-up work does not repeat the scaling.",
      `- **Protocol:** [Sample protocol: exp-vol-damp-015.md](${PROTOCOL_BASE_URL}/exp-vol-damp-015.md)`,
    ].join("\n"),
    detailsFormat: "commonmark-v1",
    sources: ["examples/protocols/exp-vol-damp-015.md"],
  },
  {
    target: { kind: "node", id: "exp-cost-gate-016" },
    summary: "Turnover cap retains forecast gains (3/4 blocks), but high-cost replay (12 bps) remains statistically indeterminate around Cash 0%.",
    details: [
      "### Economic replay audit",
      "- **Hypothesis:** Capping daily weight turnover at `τ <= 0.25` preserves most of the `exp-breadth-014` RMSE improvement while surviving stressed `12 bps` execution costs.",
      "- **Forecast plane:** Passes `3/4` chronological OOF blocks (`ΔRMSE -1.41%`).",
      "- **Account plane (`₽ ≠ RMSE`):** Net log growth is `+0.40% ± 1.90%` vs `Cash 0%`, overlapping zero. Two dividend ex-date gaps remain flagged; verdict stays `INDETERMINATE`.",
      `- **Protocol:** [Sample protocol: exp-cost-gate-016.md](${PROTOCOL_BASE_URL}/exp-cost-gate-016.md)`,
    ].join("\n"),
    detailsFormat: "commonmark-v1",
    sources: ["examples/protocols/exp-cost-gate-016.md"],
  },
  {
    target: { kind: "node", id: "exp-tail-diag-017" },
    summary: "Zero-fit residual stratification isolating why volatility damping failed on top-decile breadth sessions.",
    details: [
      "### 0-fit diagnostic protocol",
      "- **Scope:** Descriptive bucket audit with zero re-fitting over the existing `exp-vol-damp-015` OOF residuals.",
      "- **Finding:** `78%` of the `+0.62%` RMSE regression concentrates in the top decile (`|breadth_1600| > 1.8σ`).",
      "- **Account plane:** Explicitly marked `N/A (0-fit)` — diagnostics never claim account PnL.",
      `- **Protocol:** [Sample protocol: exp-tail-diag-017.md](${PROTOCOL_BASE_URL}/exp-tail-diag-017.md)`,
    ].join("\n"),
    detailsFormat: "commonmark-v1",
    sources: ["examples/protocols/exp-tail-diag-017.md"],
  },
  {
    target: { kind: "edge", id: "edge-vol-ablation" },
    summary: "Ablation testing whether volatility normalization improves robustness of exp-breadth-014.",
  },
  {
    target: { kind: "edge", id: "edge-cost-replay" },
    summary: "Stressed 12 bps causal account replay with turnover cap derived from exp-breadth-014.",
  },
  {
    target: { kind: "edge", id: "edge-tail-audit" },
    summary: "Zero-fit residual audit diagnosing the failure mode of exp-vol-damp-015.",
  },
];

export const ABLATION_HTML_OPTIONS = Object.freeze({
  id: "adr-015-ablation",
  title: "ADR-015 Experiment Card Ablation Comparison",
  theme: "t3-adaptive",
  target: "standalone",
  layout: "split-right",
  initialSelection: { kind: "node", id: "exp-breadth-014" },
  headerMeta: "ADR-015 · snap 2026-11-30 · 4 experiments",
  details: ABLATION_DETAILS,
});

export function buildAblationComparisonScene(options = {}) {
  // Use one shared target/typography configuration ("t3-html" -> clean sans-serif
  // Helvetica metrics + roughness: 0) so editable .excalidraw and interactive HTML
  // outputs share identical card heights, text coordinates, and connector geometry.
  const target = options.target ?? "t3-html";
  const style = options.style ?? "default";
  const scene = new Scene({
    target,
    style,
    seed: 2026,
    now: 0,
  });

  const cardW = 464;
  const colGap = 112;
  const rowGap = 76;
  const leftX = 32;
  const rightX = leftX + cardW + colGap;
  const headerY = 20;

  // Compact canvas header
  scene.text(leftX, headerY, "ADR-015 Experiment Comparison — h1 Breadth Ablation Lineage", {
    size: 20,
    color: RESEARCH_THEME.ink,
    width: cardW * 2 + colGap,
    textRole: "title",
    role: "default",
  });
  scene.text(
    leftX,
    headerY + 28,
    "Snapshot 2026-11-30  ·  Equal-prominence verdicts  ·  Forecast RMSE and Research Account (₽) strictly separated",
    {
      size: 12.5,
      color: RESEARCH_THEME.muted,
      width: cardW * 2 + colGap,
      textRole: "note",
      role: "note",
    },
  );

  const row1Y = 82;

  // 1. Accepted development candidate (top-left)
  const accepted = experimentCard(scene, leftX, row1Y, {
    id: "exp-breadth-014",
    experimentId: "exp-breadth-014 · v2",
    protocolPath: "examples/protocols/exp-breadth-014.md",
    title: "Direct 16:00 market-breadth correction lowers h1 error",
    status: "development_candidate",
    breadcrumb: ["Research", "h1-close", "exp-breadth-014"],
    kindLabel: "Experiment Card",
    width: cardW,
    setup: {
      hypothesis: "16:00 breadth captures late-day dispersion and lowers h1 RMSE.",
      baseline: "ridge_c11_v2 (L2=1.0)",
      horizon: "1d (h1) · 42 equities · 4 OOF blocks · snap 2026-11-30",
      decisionRule: "ΔRMSE <= -0.50% & >= 3/4 OOF blocks",
    },
    math: {
      title: "MODEL & METRIC (EXACT VECTOR)",
      target: "y = r_{t+1} (bps)",
      feature: "d_t = breadth_1600 - rolling_med_20d",
      model: "Q = c11 + γ · d_t   (γ = 0.18, Ridge)",
      metric: "ΔRMSE = (RMSE - RMSE_base) / RMSE_base",
    },
    forecast: {
      title: "FORECAST (RMSE)",
      role: "default",
      metrics: [
        { label: "ΔRMSE vs base", value: "-1.84%", role: "added" },
        { label: "LOO worst fold", value: "-0.71%", role: "added" },
      ],
      gate: { filled: 4, total: 4, label: "4/4 blocks", role: "added" },
    },
    account: {
      title: "ACCOUNT (₽ ≠ RMSE)",
      role: "risk",
      metrics: [
        { label: "Net vs Cash 0%", value: "+3.40%", role: "added" },
        { label: "Vs ridge_c11_v2", value: "+1.15%", role: "added" },
        { label: "Cost tier", value: "4 bps", role: "note" },
      ],
      caveat: "No split gaps; 1 corporate-action halt excluded.",
    },
  });

  // 2. Rejected ablation (top-right) — equal visibility!
  const rejected = experimentCard(scene, rightX, row1Y, {
    id: "exp-vol-damp-015",
    experimentId: "exp-vol-damp-015 · v1",
    protocolPath: "examples/protocols/exp-vol-damp-015.md",
    title: "Volatility-damped breadth weight over-shrinks tail days",
    status: "no_candidate",
    breadcrumb: ["Research", "h1-close", "exp-vol-damp-015"],
    kindLabel: "Experiment Card",
    width: cardW,
    setup: {
      hypothesis: "Scaling d_t by 1/σ_20 avoids over-reaction on volatile closes.",
      baseline: "exp-breadth-014 (direct γ · d_t)",
      horizon: "1d (h1) · 42 equities · 4 OOF blocks · snap 2026-11-30",
      decisionRule: "ΔRMSE <= -0.25% vs exp-breadth-014",
    },
    math: {
      title: "MODEL & METRIC (EXACT VECTOR)",
      target: "y = r_{t+1} (bps)",
      feature: "d̃_t = d_t / max(σ_20, 0.45)",
      model: "Q = c11 + γ · d̃_t   (γ = 0.21, Ridge)",
      metric: "ΔRMSE = (RMSE - RMSE_014) / RMSE_014",
    },
    forecast: {
      title: "FORECAST (RMSE)",
      role: "default",
      metrics: [
        { label: "ΔRMSE vs 014", value: "+0.62%", role: "removed" },
        { label: "LOO worst fold", value: "+1.18%", role: "removed" },
      ],
      gate: { filled: 1, total: 4, label: "1/4 blocks", role: "removed" },
    },
    account: {
      title: "ACCOUNT (₽ ≠ RMSE)",
      role: "risk",
      metrics: [
        { label: "Net vs Cash 0%", value: "-1.10%", role: "removed" },
        { label: "Vs ridge_c11_v2", value: "-3.35%", role: "removed" },
        { label: "Cost tier", value: "4 bps", role: "note" },
      ],
      caveat: "Negative result retained; blocks duplicate scaling tests.",
    },
  });

  const row2Y = Math.max(accepted.bounds.bottom, rejected.bounds.bottom) + rowGap;

  // 3. Indeterminate stressed-cost replay (bottom-left)
  const indeterminate = experimentCard(scene, leftX, row2Y, {
    id: "exp-cost-gate-016",
    experimentId: "exp-cost-gate-016 · v1",
    protocolPath: "examples/protocols/exp-cost-gate-016.md",
    title: "Turnover cap keeps RMSE gain, stressed 12 bps replay unclear",
    status: "economic_result_indeterminate",
    breadcrumb: ["Research", "h1-close", "exp-cost-gate-016"],
    kindLabel: "Experiment Card",
    width: cardW,
    setup: {
      hypothesis: "Turnover cap τ <= 0.25 preserves signal under 12 bps costs.",
      baseline: "Cash 0% & ridge_c11_v2 (12 bps)",
      horizon: "1d (h1) · 42 equities · 4 OOF blocks · snap 2026-11-30",
      decisionRule: "net_log_growth CI_90 > 0 at 12 bps",
    },
    math: {
      title: "MODEL & METRIC (EXACT VECTOR)",
      target: "y = r_{t+1} (bps), w_t ∈ [-0.1, 0.1]",
      feature: "‖w_t - w_{t-1}‖_1 <= 0.25",
      model: "Q = c11 + γ · d_t   (turnover-capped)",
      metric: "net_log_growth = ln(E_end / E_start)",
    },
    forecast: {
      title: "FORECAST (RMSE)",
      role: "default",
      metrics: [
        { label: "ΔRMSE vs base", value: "-1.41%", role: "added" },
        { label: "LOO worst fold", value: "-0.12%", role: "added" },
      ],
      gate: { filled: 3, total: 4, label: "3/4 blocks", role: "risk" },
    },
    account: {
      title: "ACCOUNT (₽ ≠ RMSE)",
      role: "risk",
      metrics: [
        { label: "Net vs Cash 0%", value: "+0.40%", role: "risk" },
        { label: "90% CI band", value: "±1.90%", role: "risk" },
        { label: "Cost tier", value: "12 bps", role: "note" },
      ],
      caveat: "Flag: 2 dividend ex-date gaps overlap CI; cannot promote.",
      caveatRole: "risk",
    },
  });

  // 4. 0-fit residual diagnostic (bottom-right)
  const diagnostic = experimentCard(scene, rightX, row2Y, {
    id: "exp-tail-diag-017",
    experimentId: "exp-tail-diag-017 · 0-fit",
    protocolPath: "examples/protocols/exp-tail-diag-017.md",
    title: "0-fit residual audit isolates top-decile breadth loss",
    status: "diagnostic",
    breadcrumb: ["Research", "h1-close", "exp-tail-diag-017"],
    kindLabel: "Diagnostic Card",
    width: cardW,
    setup: {
      hypothesis: "Error regression in exp-vol-damp-015 concentrates in |d_t| > 1.8σ.",
      baseline: "exp-vol-damp-015 OOF residuals",
      horizon: "1d (h1) · 42 equities · descriptive 0-fit · no retraining",
      decisionRule: "Descriptive only — informs next feature spec",
    },
    math: {
      title: "DIAGNOSTIC STRATIFICATION (0-FIT)",
      target: "e_t = y_t - Q_hat_t (existing OOF)",
      feature: "decile( |breadth_1600| ) ∈ {D1..D10}",
      metric: "share_D10 = SSE_D10 / SSE_total = 0.78",
    },
    forecast: {
      title: "DIAGNOSTIC (0-FIT)",
      role: "changed",
      metrics: [
        { label: "D10 SSE share", value: "78.0%", role: "changed" },
        { label: "D1-D9 ΔRMSE", value: "+0.09%", role: "note" },
      ],
      gate: { filled: 4, total: 4, label: "4/4 blocks", role: "changed" },
    },
    account: {
      title: "ACCOUNT (₽ ≠ RMSE)",
      role: "note",
      metrics: [
        { label: "Account replay", value: "N/A", role: "note" },
        { label: "Promotion gate", value: "0-fit only", role: "note" },
      ],
      caveat: "Descriptive audit only; no capital replay claim.",
    },
  });

  // Bound lineage edges (zero crossings)
  const edgeVol = layout.connectRouted(scene, accepted, rejected, {
    from: "right",
    to: "left",
    path: "straight",
    bindings: true,
    color: "#d92027",
    label: "vol-damp",
    labelWidth: 84,
    labelOffset: { dx: 0, dy: -16 },
  });
  scene.registerBinding({
    target: { kind: "edge", id: "edge-vol-ablation" },
    title: "Ablation: volatility damping",
    elementIds: [edgeVol.arrow, ...(edgeVol.label ? [edgeVol.label] : [])].map((el) => String(el.id)),
    anchorId: String(edgeVol.arrow.id),
    role: "removed",
    endpoints: { from: "exp-breadth-014", to: "exp-vol-damp-015" },
    kindLabel: "Ablation",
    statusLabel: "Rejected branch",
  });

  const edgeCost = layout.connectRouted(scene, accepted, indeterminate, {
    from: "bottom",
    to: "top",
    path: "straight",
    bindings: true,
    color: "#d97706",
    label: "12 bps replay",
    labelWidth: 112,
  });
  scene.registerBinding({
    target: { kind: "edge", id: "edge-cost-replay" },
    title: "Replay: 12 bps turnover cap",
    elementIds: [edgeCost.arrow, ...(edgeCost.label ? [edgeCost.label] : [])].map((el) => String(el.id)),
    anchorId: String(edgeCost.arrow.id),
    role: "risk",
    endpoints: { from: "exp-breadth-014", to: "exp-cost-gate-016" },
    kindLabel: "Account Replay",
    statusLabel: "Indeterminate",
  });

  const edgeAudit = layout.connectRouted(scene, rejected, diagnostic, {
    from: "bottom",
    to: "top",
    path: "straight",
    dashed: true,
    bindings: true,
    color: "#7c3aed",
    label: "0-fit audit",
    labelWidth: 96,
  });
  scene.registerBinding({
    target: { kind: "edge", id: "edge-tail-audit" },
    title: "Diagnostic: tail residual audit",
    elementIds: [edgeAudit.arrow, ...(edgeAudit.label ? [edgeAudit.label] : [])].map((el) => String(el.id)),
    anchorId: String(edgeAudit.arrow.id),
    role: "changed",
    endpoints: { from: "exp-vol-damp-015", to: "exp-tail-diag-017" },
    kindLabel: "Diagnostic",
    statusLabel: "0-fit",
  });

  assertNativeBindings(scene.elements);
  return scene;
}

export function renderAblationComparisonHtml(options = {}) {
  const scene = buildAblationComparisonScene();
  return scene.toHtml({
    ...ABLATION_HTML_OPTIONS,
    ...options,
  });
}

export async function writeAblationComparisonOutputs(outArg) {
  const scene = buildAblationComparisonScene();
  if (outArg.endsWith(".excalidraw")) {
    scene.write(outArg);
    return { scene, excalidrawPath: resolve(outArg) };
  }
  if (outArg.endsWith(".html")) {
    await scene.writeHtml(outArg, ABLATION_HTML_OPTIONS);
    return { scene, htmlPath: resolve(outArg) };
  }
  mkdirSync(outArg, { recursive: true });
  const excalidrawPath = resolve(join(outArg, "ablation-comparison.excalidraw"));
  const htmlPath = resolve(join(outArg, "ablation-comparison.html"));
  scene.write(excalidrawPath);
  await scene.writeHtml(htmlPath, ABLATION_HTML_OPTIONS);
  return { scene, excalidrawPath, htmlPath };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outArg = process.argv[2] ?? join(here, "..", "out", "ablation-comparison");
  const written = await writeAblationComparisonOutputs(outArg);
  if (written.excalidrawPath) console.log(`Wrote scene: ${written.excalidrawPath}`);
  if (written.htmlPath) console.log(`Wrote HTML:  ${written.htmlPath}`);
}
