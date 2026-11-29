import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec({
  template: "chart.heatmap",
  title: "Failed requests",
  rows: ["Search", "Orders"],
  columns: ["Mon", "Tue"],
  values: [[0, 18], [null, 37]],
  range: [0, 40],
});

if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
result.scene.write(process.argv[2] ?? "draw-code.excalidraw");
