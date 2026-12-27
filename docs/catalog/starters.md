---
title: "JavaScript starter"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Build an editable two-card scene with a labeled connection."
---

# JavaScript starter

[Diagram examples](README.md)

Build an editable two-card scene with a labeled connection.

## Shop context in JavaScript

Declare two nodes in a row and connect the customer to the shop. Check the layout before writing the scene.

![Customer submits a cart to the shop](../../skills/locus-draw/assets/examples/minimal-js.png)

[Source](../../skills/locus-draw/assets/examples/minimal.mjs) · [PNG](../../skills/locus-draw/assets/examples/minimal-js.png) · [Reference](../../skills/locus-draw/references/diagrams-js/authoring.md)

From a project with [Draw installed](../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output file.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/examples/minimal.mjs" shop.excalidraw
```
