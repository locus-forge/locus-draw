import { AssetRegistry, Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({
  style: "handwritten",
  seed: 713,
  now: SCENE_EPOCH,
  background: "#ffffff",
  assetRegistry: AssetRegistry.bundled(),
});

scene.text(32, 20, "Billing v2 Release — Annotated Specs", { size: 24, color: "#0f172a" });
scene.text(32, 52, "Slim annotated cards: top-left icon spanning title + non-redundant metadata", { size: 13.5, color: "#475569" });

layout.horizontalTree(scene, {
  root: {
    id: "ship",
    title: "Ship billing v2",
    iconId: "model_deployment",
    note: "Target: Q3 cutover",
    children: [
      {
        id: "migrate",
        title: "Migrate payment data",
        iconId: "etl_pipeline_dag",
        note: "Zero-downtime dual write",
        children: [
          { id: "backfill", title: "Backfill invoice records", iconId: "audit_log", note: "2.4M rows · async batch" },
          { id: "ledger", title: "Verify ledger totals", iconId: "compliance_scale", note: "0.00 diff vs v1 ledger" },
          { id: "tax", title: "Reconcile tax rates", iconId: "signal_quality_magnifier", note: "EU VAT + US state rules" },
        ],
      },
      {
        id: "harden",
        title: "Harden checkout flow",
        iconId: "guardrails",
        note: "99.95% payment SLA",
        children: [
          { id: "webhooks", title: "Retry failed webhooks", iconId: "model_refresh", note: "Exp. backoff · 5 attempts" },
          { id: "dups", title: "Guard duplicate charges", iconId: "kill_switch", note: "Idempotency key per order" },
          { id: "throttle", title: "Throttle burst traffic", iconId: "optimization_sliders", note: "Cap 2k req/s per tenant" },
        ],
      },
      {
        id: "rollout",
        title: "Roll out safely",
        iconId: "agent_planner",
        note: "Staged traffic ramp",
        children: [
          { id: "canary", title: "Enable 5% canary", iconId: "experiment_flask", note: "24h soak · US-East first" },
          { id: "budget", title: "Watch error budget", iconId: "monitoring_dashboard", note: "Alert if burn > 2x" },
          { id: "rollback", title: "Keep instant rollback", iconId: "rollback_version", note: "Feature flag < 30s flip" },
        ],
      },
    ],
  },
}, {
  x: 32,
  y: 100,
  nodeStyle: "slim-card",
});

await scene.export(process.argv[2] ?? "out/slim-annotated-tree", { overwrite: true });
