import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({
  style: "handwritten",
  seed: 710,
  now: SCENE_EPOCH,
  background: "#ffffff",
});

scene.text(32, 20, "Billing v2 Release Plan", { size: 24, color: "#0f172a" });
scene.text(32, 52, "Compact open-leaf horizontal tree — one concise line per node", { size: 13.5, color: "#475569" });

layout.horizontalTree(scene, {
  root: {
    id: "ship",
    title: "Ship billing v2",
    children: [
      {
        id: "migrate",
        title: "Migrate payment data",
        children: [
          { id: "backfill", title: "Backfill invoice records" },
          { id: "ledger", title: "Verify ledger totals" },
          { id: "tax", title: "Reconcile tax rates" },
        ],
      },
      {
        id: "harden",
        title: "Harden checkout flow",
        children: [
          { id: "webhooks", title: "Retry failed webhooks" },
          { id: "dups", title: "Guard duplicate charges" },
          { id: "throttle", title: "Throttle burst traffic" },
        ],
      },
      {
        id: "rollout",
        title: "Roll out safely",
        children: [
          { id: "canary", title: "Enable 5% canary" },
          { id: "budget", title: "Watch error budget" },
          { id: "rollback", title: "Keep instant rollback" },
        ],
      },
    ],
  },
}, {
  x: 32,
  y: 100,
  nodeStyle: "open-leaf",
});

await scene.export(process.argv[2] ?? "out/compact-tree-open-leaf", { overwrite: true });
