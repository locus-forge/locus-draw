# Heatmap in JavaScript

## When to use it

Compare numeric measurements at the intersections of two ordered categories.
Here each service has one row, each day has one column, and darker blue means
more failed requests. A measured zero and a missing observation look different.

## Related types

Use the [access matrix](../plantuml/type-dp-security-matrix.md) for categorical
policy decisions. Use a [bar chart](../plantuml/type-bar.md) to compare counts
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

## Walk through the complete example

Read the [full source](../../assets/types/heatmap/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public builder. |
| 3–5 | Select the heatmap template and supply the measure shown above the matrix. |
| 6–7 | Give the service rows and day columns their display order. |
| 8 | Record zero failures for Search on Monday and a missing measurement for Orders on Monday. |
| 9–10 | Fix the color scale at zero through forty for comparison across reports, then build the scene. |
| 12 | Stop on an invalid matrix or range before writing an output. Diagnostics identify the input path. |
| 13 | Save to the filename supplied on the command line or to the example default. |

## Limits

Values must form a rectangle matching the named axes. A finite value uses the
numeric scale. A null uses a gray cell and an em dash. Omit `range` to derive
the scale from the measurements. Each rectangle and its value move together
in the editor. Rebuild from the data to recalculate colors and the legend.

A PlantUML table can display these same observations. This template additionally
checks matrix dimensions and computes the legend and colors from the input.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the source.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/heatmap/draw-code.mjs" heatmap.excalidraw
```

Open the scene in Excalidraw and export it as PNG.

[Source](../../assets/types/heatmap/draw-code.mjs) · [Editable scene](../../assets/types/heatmap/draw-code.excalidraw)

![Failed requests by service and day](../../assets/types/heatmap/draw-code.png)
