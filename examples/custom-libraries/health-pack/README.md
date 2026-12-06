# Health, Nutrition & Fitness External Asset Pack (`health`)

64 monochrome `currentColor` SVG icons for clinical care, body systems, vitals monitoring, nutrition, exercise, and recovery. Shipped as an optional external pack wired via `assetPacks`.

## Groups

| Group | Count | Examples |
| --- | --- | --- |
| `care` | 16 | `clinic`, `clinician`, `care-appointment`, `lab-test`, `prescription`, `telehealth` |
| `body-vitals` | 16 | `heart-anatomy`, `lungs`, `blood-pressure`, `heart-rate`, `oxygen-saturation`, `blood-glucose` |
| `nutrition` | 16 | `balanced-meal`, `hydration`, `protein-foods`, `food-allergy`, `meal-prep`, `meal-timing` |
| `fitness-recovery` | 16 | `daily-steps`, `strength-training`, `interval-training`, `sleep-schedule`, `stress-recovery`, `habit-tracker` |

## Wire into `.locus/locus.draw.json`

```json
{
  "assetPacks": [
    { "name": "health", "path": "../examples/custom-libraries/health-pack" }
  ]
}
```

Then discover icons progressively from the CLI:

```bash
locus-draw assets packs
locus-draw assets --pack health groups
locus-draw assets --pack health list --group body-vitals --limit 16 --offset 0
locus-draw assets search "spo2" --pack health --limit 5
```

Or load directly in JavaScript/TypeScript:

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const health = AssetRegistry.loadPack("./examples/custom-libraries/health-pack", { pack: "health" });
const scene = new Scene({ style: "handwritten", assetRegistry: health });
scene.placeAsset("heart-rate", 40, 40, 36, { tint: "#be123c" });
```
