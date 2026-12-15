---
title: "Choose the fork ports"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Assign top and bottom midpoints on the two research cards. Check that both branches now read downwards."
---

# Choose the fork ports

[Diagram examples](../README.md)

Assign top and bottom midpoints on the two research cards. Check that both branches now read downwards.

| PlantUML |
| --- |
| ![Choose the fork ports from PlantUML](../../../skills/locus-draw/assets/common-cases/fork-ports.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/fork-ports.puml) · [Scene](../../../skills/locus-draw/assets/common-cases/fork-ports.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/fork-ports.png) · [Reference](../../../skills/locus-draw/references/legacy/arrow-ports.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/common-cases/fork-ports.puml" --out-dir out/fork-ports --chromium "$CHROMIUM_PATH"
```

[Compare automatic placement](fork-auto.md)

```plantuml
LM_Ports("ask-solo", "bottom 0.25", "top 0.5")
LM_Ports("ask-team", "bottom 0.75", "top 0.5")
LM_Ports("solo-review", "bottom 0.5", "top 0.25")
LM_Ports("team-review", "bottom 0.5", "top 0.75")
```

| Measured in the exported scene | Automatic | Chosen ports |
| --- | ---: | ---: |
| Where the incoming arrow meets the team | left 0.0204 | top 0.5 |
| Where the outgoing arrow leaves the team | left 0.9796 | bottom 0.5 |
| Ends in the outer 15% of their side, out of eight | 8 | 0 |
| Question-to-team line length in canvas units | 200.30 | 373.48 |
| Intersecting line pairs | 0 | 0 |

The extra distance buys a consistent reading direction through both researchers. The near-corner count describes this comparison. It uses the distance **along the touched side** to its nearer corner, divided by side length, with a cutoff below 0.15.
