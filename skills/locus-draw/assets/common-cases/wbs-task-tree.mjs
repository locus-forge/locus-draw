import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({
  style: "handwritten",
  seed: 711,
  now: SCENE_EPOCH,
  background: "#ffffff",
});

scene.text(32, 20, "Billing v2 Work Breakdown", { size: 24, color: "#0f172a" });
scene.text(32, 52, "Top-down WBS hybrid with hanging leaf spines and one cross-branch prerequisite", { size: 13.5, color: "#475569" });

layout.wbsTree(scene, {
  root: {
    id: "ship",
    title: "Ship billing v2",
    children: [
      {
        id: "migrate",
        title: "Migrate payment data",
        children: [
          { id: "backfill", title: "Backfill invoice records", status: "done" },
          { id: "ledger", title: "Verify ledger totals", status: "done" },
          { id: "tax", title: "Reconcile tax rates", status: "active" },
        ],
      },
      {
        id: "harden",
        title: "Harden checkout flow",
        children: [
          { id: "webhooks", title: "Retry failed webhooks", status: "done" },
          { id: "dups", title: "Guard duplicate charges", status: "active" },
          { id: "throttle", title: "Throttle burst traffic", status: "queued" },
        ],
      },
      {
        id: "rollout",
        title: "Roll out safely",
        children: [
          { id: "canary", title: "Enable 5% canary", status: "queued" },
          { id: "budget", title: "Watch error budget", status: "queued" },
          { id: "rollback", title: "Keep instant rollback", status: "queued" },
        ],
      },
    ],
  },
  secondaryEdges: [
    { from: "ledger", to: "canary", label: "before canary" },
  ],
}, {
  x: 32,
  y: 102,
});

await scene.export(process.argv[2] ?? "out/wbs-task-tree", { overwrite: true });
