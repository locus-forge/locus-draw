---
title: "Recognize a crossing"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Follow the copy above the reviewer. The short route crosses the incoming review request once."
---

# Recognize a crossing

[Diagram examples](../README.md)

Follow the copy above the reviewer. The short route crosses the incoming review request once.

| PlantUML |
| --- |
| ![Recognize a crossing from PlantUML](../../../skills/locus-draw/assets/common-cases/crossing.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/crossing.puml) · [Scene](../../../skills/locus-draw/assets/common-cases/crossing.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/crossing.png) · [Reference](../../../skills/locus-draw/references/legacy/arrow-ports.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/common-cases/crossing.puml" --out-dir out/crossing --chromium "$CHROMIUM_PATH"
```

[Compare the lower route](detour.md)
