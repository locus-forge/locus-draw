---
title: "Bind two offset cards"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Move Review or Build in the editor. The arrow should follow both frames and leave each port with a straight lead."
---

# Bind two offset cards

[Diagram examples](../README.md)

Move Review or Build in the editor. The arrow should follow both frames and leave each port with a straight lead.

![Bind two offset cards](../../../skills/locus-draw/assets/common-cases/review-build.png)

[Source](../../../skills/locus-draw/assets/common-cases/review-build.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/review-build.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/review-build.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/authoring.md)

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory. Set `CHROMIUM_PATH` to use a specific browser.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/review-build.mjs" out/review-build
```
