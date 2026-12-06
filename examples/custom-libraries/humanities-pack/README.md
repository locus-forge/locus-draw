# Mind & Humanities External Asset Pack (`humanities`)

64 monochrome `currentColor` SVG icons for philosophy, argumentation, epistemology, cognitive psychology, emotion, and social dynamics. Shipped as an optional external pack wired via `assetPacks`.

## Groups

| Group | Count | Examples |
| --- | --- | --- |
| `philosophy-logic` | 16 | `thinker-bust`, `socratic-dialogue`, `ethics-scales`, `argument-tree`, `synthesis-bridge`, `paradox-mobius` |
| `philosophy-concepts` | 16 | `cause-effect-domino`, `occam-razor`, `cave-shadows`, `ship-of-theseus`, `map-territory`, `web-beliefs` |
| `psychology-cognition` | 16 | `neural-brain`, `conscious-iceberg`, `habit-loop`, `working-memory-slots`, `flow-state-wave`, `mental-model-box` |
| `psychology-emotion-social` | 16 | `empathy-heart`, `persona-mask`, `maslow-pyramid`, `emotion-spectrum`, `boundary-shield`, `resilience-phoenix` |

## Wire into `.locus/locus.draw.json`

```json
{
  "assetPacks": [
    { "name": "humanities", "path": "../examples/custom-libraries/humanities-pack" }
  ]
}
```

Then discover icons progressively from the CLI:

```bash
locus-draw assets packs
locus-draw assets --pack humanities groups
locus-draw assets --pack humanities list --group psychology-cognition --limit 16 --offset 0
locus-draw assets search "emotion" --pack humanities --limit 5
```

Or load directly in JavaScript/TypeScript:

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const humanities = AssetRegistry.loadPack("./examples/custom-libraries/humanities-pack", { pack: "humanities" });
const scene = new Scene({ style: "handwritten", assetRegistry: humanities });
scene.placeAsset("ship-of-theseus", 40, 40, 36, { tint: "#4338ca" });
```
