import { AssetRegistry, Scene, diagram } from "../../../src/index.ts";

const scene = new Scene({ seed: 20260629, assetRegistry: AssetRegistry.bundled() });

const g = diagram.flow(scene, {
  title: "Document publishing - one release pass",
  subtitle: "Style check first, then optional editorial review for PUBLISH requests.",
  theme: diagram.theme({
    base: "mono-blue",
    accents: { risk: "#b45309", changed: "#7c3aed" },
  }),
  defaults: {
    node: { width: 300, strict: true },
    edge: { label: { width: 160, maxLines: 2, overflow: "ellipsis" } },
    layout: { preset: "two-row-flow", columnGap: 84, rowGap: 104 },
  },
});

g.node("draftStore", { title: "DraftStore", bullets: ["per author / folder"] });
g.node("styleLintRunner", { title: "StyleLintRunner", bullets: ["async_check", "spelling pass"] });
g.node("lintReport", { title: "collect_lint_report", bullets: ["issues -> report"] });
g.node("publishRequest", { title: "PublishRequest", bullets: ["PUBLISH or HOLD", "target site"] });
g.node("publishDocument", {
  title: "publish_document_with_optional_review",
  role: "changed",
  bullets: ["PUBLISH -> queue review", "max_pages_per_batch"],
});
g.node("siteDeploymentGateway", {
  title: "SiteDeploymentGateway",
  role: "risk",
  bullets: ["single deployer", "cache purge"],
});

g.row("check", ["draftStore", "styleLintRunner", "lintReport"]);
g.row("release", ["siteDeploymentGateway", "publishDocument", "publishRequest"]);
g.edge("draftStore", "styleLintRunner", { label: "drafts" });
g.edge("styleLintRunner", "lintReport", { label: "async check" });
g.edge("lintReport", "publishRequest", { label: "report input", direction: "top-down" });
g.edge("publishRequest", "publishDocument", { label: "PUBLISH request", direction: "right-to-left" });
g.edge("publishDocument", "siteDeploymentGateway", { label: "deploy", kind: "risk", direction: "right-to-left" });
g.note("publishOnly", {
  title: "PUBLISH-only",
  bullets: ["HOLD stays in the draft store", "pages over limit -> split"],
  width: 300,
}).attachTo("publishDocument", { side: "bottom" });
g.note("auditTrail", {
  title: "audit trail",
  bullets: ["review id in DeployRecord.meta", "lint run status"],
  width: 290,
}).attachTo("siteDeploymentGateway", { side: "bottom" });
g.annotation("annotation", {
  title: "flow markers",
  maxWidth: 220,
  items: [
    { text: "normal flow", role: "default" },
    { text: "changed integration", role: "changed" },
    { text: "deployment", role: "risk" },
    { text: "notes and audit", role: "note" },
  ],
});

const result = g.layout();
const health = g.assertHealthy();

const outPath = process.argv[2];
scene.write(outPath);

console.log(JSON.stringify({
  excalidrawPath: outPath,
  elements: scene.elements.length,
  nodes: Object.keys(result.nodes).length,
  notes: Object.keys(result.notes).length,
  edges: result.edges.length,
  validation: { ok: health.ok, warnings: health.warnings.length, errors: health.errors.length },
}, null, 2));
