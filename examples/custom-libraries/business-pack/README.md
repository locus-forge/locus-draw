# Business & Finance External Asset Pack (`business`)

64 monochrome `currentColor` SVG icons for product teams, sales, marketing, corporate finance, and personal finance. Designed as an optional external pack loaded via `assetPacks` so domain icons stay out of the core npm bundle unless needed.

## Groups

| Group | Count | Examples |
| --- | --- | --- |
| `product-teams` | 16 | `user-persona`, `product-roadmap`, `objectives-results`, `sprint`, `ab-test`, `service-level-agreement` |
| `sales-marketing` | 16 | `sales-pipeline`, `conversion`, `monthly-recurring-revenue`, `acquisition-cost`, `customer-lifetime-value`, `supply-chain` |
| `company-finance` | 16 | `invoice`, `purchase-order`, `cash-flow`, `balance-sheet`, `cash-runway`, `funding-round` |
| `personal-finance` | 16 | `budget-envelopes`, `savings`, `emergency-fund`, `mortgage`, `credit-card`, `retirement-fund` |

## Wire into `.locus/locus.draw.json`

```json
{
  "assetPacks": [
    { "name": "business", "path": "../examples/custom-libraries/business-pack" }
  ]
}
```

Then discover icons progressively from the CLI:

```bash
locus-draw assets packs
locus-draw assets --pack business groups
locus-draw assets --pack business list --group company-finance --limit 16 --offset 0
locus-draw assets search "mrr" --pack business --limit 5
```

Or load directly in JavaScript/TypeScript:

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const business = AssetRegistry.loadPack("./examples/custom-libraries/business-pack", { pack: "business" });
const scene = new Scene({ style: "handwritten", assetRegistry: business });
scene.placeAsset("cash-flow", 40, 40, 36, { tint: "#0f766e" });
```
