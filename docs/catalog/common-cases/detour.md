---
title: "Route below the reviewer"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Move both interior waypoints below the reviewer. The copy takes a longer route but clears the request."
---

# Route below the reviewer

[Diagram examples](../README.md)

Move both interior waypoints below the reviewer. The copy takes a longer route but clears the request.

| PlantUML |
| --- |
| ![Route below the reviewer from PlantUML](../../../skills/locus-draw/assets/common-cases/detour.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/detour.puml) · [Scene](../../../skills/locus-draw/assets/common-cases/detour.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/detour.png) · [Reference](../../../skills/locus-draw/references/legacy/arrow-ports.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/common-cases/detour.puml" --out-dir out/detour --chromium "$CHROMIUM_PATH"
```

[Compare the upper route](crossing.md)

The lower passage clears both the reviewer and the other arrow. At the same positions and ports, the copy route grows from **621.54 to 747.31 canvas units**. The intersecting-pair count drops from **one to zero**. Both versions enter **zero unrelated cards**. Choose the lower passage when a reader might mistake the crossing for a dependency. The shorter upper passage fits when that single crossing reads clearly.
