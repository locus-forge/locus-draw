---
title: "Bind two offset cards"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Move Review or Build in the editor. The arrow should follow both frames and leave each port with a straight lead."
---

# Bind two offset cards

[Diagram examples](../README.md)

Move Review or Build in the editor. The arrow should follow both frames and leave each port with a straight lead.

| JavaScript |
| --- |
| ![Bind two offset cards from JavaScript](../../../skills/locus-draw/assets/common-cases/review-build.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/review-build.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/review-build.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/review-build.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/authoring.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/review-build.mjs" out/review-build
```
