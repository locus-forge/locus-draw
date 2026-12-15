---
title: "Let Draw choose ports"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Trace the split from the research question. Automatic attachment shortens the path but puts both ends near corners on the team card."
---

# Let Draw choose ports

[Diagram examples](../README.md)

Trace the split from the research question. Automatic attachment shortens the path but puts both ends near corners on the team card.

| PlantUML |
| --- |
| ![Let Draw choose ports from PlantUML](../../../skills/locus-draw/assets/common-cases/fork-auto.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/fork-auto.puml) · [Scene](../../../skills/locus-draw/assets/common-cases/fork-auto.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/fork-auto.png) · [Reference](../../../skills/locus-draw/references/legacy/arrow-ports.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/common-cases/fork-auto.puml" --out-dir out/fork-auto --chromium "$CHROMIUM_PATH"
```

[Compare explicit ports](fork-ports.md)
