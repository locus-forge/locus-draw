# Science & Math External Asset Pack (`science`)

64 monochrome `currentColor` SVG icons for mathematics, statistics, formal logic, physics, chemistry, astronomy, and biology. Designed as an optional external pack loaded via `assetPacks` so domain icons stay out of the core npm bundle unless needed.

## Groups

| Group | Count | Examples |
| --- | --- | --- |
| `math-core` | 16 | `coordinate-axes`, `function-fx`, `derivative-tangent`, `integral-area`, `matrix-grid`, `proof-qed` |
| `math-stats-logic` | 16 | `venn-sets`, `normal-bell-curve`, `histogram-bars`, `box-plot`, `logic-and-or`, `truth-table` |
| `physics-mechanics-em` | 16 | `force-vectors`, `pendulum`, `prism-optics`, `magnet-field`, `electric-circuit`, `inductor-coil` |
| `science-modern-bio` | 16 | `atom-orbits`, `thermometer-heat`, `planet-orbit`, `microscope`, `dna-helix`, `periodic-tile` |

## Wire into `.locus/locus.draw.json`

```json
{
  "assetPacks": [
    { "name": "science", "path": "../examples/custom-libraries/science-pack" }
  ]
}
```

Then discover icons progressively from the CLI:

```bash
locus-draw assets packs
locus-draw assets --pack science groups
locus-draw assets --pack science list --group physics-mechanics-em --limit 16 --offset 0
locus-draw assets search "inductor" --pack science --limit 5
```

Or load directly in JavaScript/TypeScript:

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const science = AssetRegistry.loadPack("./examples/custom-libraries/science-pack", { pack: "science" });
const scene = new Scene({ style: "handwritten", assetRegistry: science });
scene.placeAsset("dna-helix", 40, 40, 36, { tint: "#1d4ed8" });
```
