# Travel & Transit External Asset Pack (`travel`)

64 monochrome `currentColor` SVG icons for transport modes, border and luggage logistics, route navigation, lodging, and local visits. Shipped as an optional external pack wired via `assetPacks`.

## Groups

| Group | Count | Examples |
| --- | --- | --- |
| `transport` | 16 | `flight`, `train`, `metro`, `ferry`, `rideshare`, `charging-station` |
| `documents-luggage` | 16 | `passport`, `boarding-pass`, `currency-exchange`, `travel-atm`, `sim-card`, `checked-baggage` |
| `navigation` | 16 | `map-pin`, `itinerary`, `transfer-station`, `street-map`, `gps-offline`, `time-zone` |
| `stay-visit` | 16 | `hotel`, `campsite`, `check-in`, `restaurant`, `museum`, `visitor-center` |

## Wire into `.locus/locus.draw.json`

```json
{
  "assetPacks": [
    { "name": "travel", "path": "../examples/custom-libraries/travel-pack" }
  ]
}
```

Then discover icons progressively from the CLI:

```bash
locus-draw assets packs
locus-draw assets --pack travel groups
locus-draw assets --pack travel list --group documents-luggage --limit 16 --offset 0
locus-draw assets search "gps" --pack travel --limit 5
```

Or load directly in JavaScript/TypeScript:

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const travel = AssetRegistry.loadPack("./examples/custom-libraries/travel-pack", { pack: "travel" });
const scene = new Scene({ style: "handwritten", assetRegistry: travel });
scene.placeAsset("boarding-pass", 40, 40, 36, { tint: "#1d4ed8" });
```
