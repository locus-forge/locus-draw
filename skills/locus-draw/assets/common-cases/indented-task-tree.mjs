import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({
  style: "handwritten",
  seed: 712,
  now: SCENE_EPOCH,
  background: "#ffffff",
});

scene.text(32, 20, "Billing v2 Task Checklist", { size: 24, color: "#0f172a" });
scene.text(32, 52, "Narrow indented task tree with native vector status glyphs and rollups", { size: 13.5, color: "#475569" });

layout.indentedTaskTree(scene, {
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
}, {
  x: 32,
  y: 96,
});

await scene.export(process.argv[2] ?? "out/indented-task-tree", { overwrite: true });
