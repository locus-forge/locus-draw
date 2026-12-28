---
title: "A numbered walkthrough"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Match the numbered rows on the left to notes on the right. Path labels distinguish similar names without crossing arrows."
---

# A numbered walkthrough

[Diagram examples](../README.md)

Match the numbered rows on the left to notes on the right. Path labels distinguish similar names without crossing arrows.

![A numbered walkthrough](../../../skills/locus-draw/assets/common-cases/windowed-badges.png)

[Source](../../../skills/locus-draw/assets/common-cases/windowed-badges.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/windowed-badges.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/windowed-badges.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/callouts.md#windowed-walkthrough-with-numbered-badges)

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory. Set `CHROMIUM_PATH` to use a specific browser.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/windowed-badges.mjs" out/windowed-badges
```
