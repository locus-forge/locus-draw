# Heatmap in JavaScript

## When to use it

Compare numeric measurements at the intersections of two ordered categories.
Here each service has one row, each day has one column, and darker blue means
more failed requests. A measured zero and a missing observation look different.

## Related types

Use the [access matrix](../diagrams-plantuml/type-dp-security-matrix.md) for categorical
policy decisions. Use a [bar chart](../diagrams-plantuml/type-bar.md) to compare counts
on a single categorical axis.

## Minimal source

```js
import { buildDiagramSpec } from "@locus-forge/locus-draw";
const result = buildDiagramSpec({
  template: "chart.heatmap", rows: ["Search"], columns: ["Mon", "Tue"], values: [[0, null]],
});
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
result.scene.write("heatmap.excalidraw");
```

## Limits

Values must form a rectangle matching the named axes. A finite value uses the
numeric scale. A null uses a gray cell and an em dash. Omit `range` to derive
the scale from the measurements. Each rectangle and its value move together
in the editor. Rebuild from the data to recalculate colors and the legend.

A PlantUML table can display these same observations. This template additionally
checks matrix dimensions and computes the legend and colors from the input.
