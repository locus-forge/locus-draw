import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 716, now: SCENE_EPOCH, background: "#ffffff" });

layout.timelineTree(scene, {
  axis: { mode: "slice", showGaps: true },
  branches: [
    { id: "main", label: "Main track", color: "#2563eb", style: "chain" },
    { id: "trials", label: "Parallel trials", color: "#0f766e", style: "list" },
    { id: "rerank", label: "Reranker track", color: "#7c3aed", style: "chain" },
  ],
  nodes: [
    { id: "baseline", title: "Baseline v1", branch: "main", time: "2026-04-01", status: "done" },
    { id: "bm25", title: "BM25 tuning", sublabel: "+4.2% NDCG", branch: "trials", time: "2026-04-02", parents: ["baseline"], status: "accepted", summary: "Tuned field weights for exact queries." },
    { id: "dense", title: "Dense vectors", sublabel: "+0.3% NDCG", branch: "trials", time: "2026-04-02", parents: ["baseline"], status: "inconclusive" },
    { id: "rules", title: "Manual boosts", sublabel: "tail loss", branch: "trials", time: "2026-04-02", parents: ["baseline"], status: "killed" },
    { id: "shadow", title: "Traffic shadow", sublabel: "10% live", branch: "main", time: "2026-04-03", parents: ["baseline"], status: "done" },
    { id: "rerank", title: "Cross-encoder", sublabel: "+2.1% NDCG", branch: "rerank", time: "2026-04-03", parents: ["bm25"], status: "accepted" },
    { id: "merge", title: "Merge ranker", branch: "main", time: "2026-04-07", parents: ["shadow", "rerank"], status: "accepted", summary: "Combined BM25 weights and cross-encoder on main." },
    { id: "ship", title: "Release v2", sublabel: "50% rollout", branch: "main", time: "2026-04-08", parents: ["merge"], status: "active" },
  ],
  legend: [
    { label: "Main track", kind: "dot", color: "#2563eb" },
    { label: "Parallel trials", kind: "dot", color: "#0f766e" },
    { label: "Reranker track", kind: "dot", color: "#7c3aed" },
  ],
});

scene.write(process.argv[2] ?? "draw-code.excalidraw");
