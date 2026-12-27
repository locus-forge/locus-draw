---
title: "Trace a job and its receipt"
type: guide
status: active
updated: "2026-12-27T23:21:09Z"
source_commit: "854f4ed3a0b1"
update_event: "user_request"
context: "changes=XL files=41"
description: "Follow a job down to the gateway, then trace its receipt through the dispatcher to the ledger."
---

# Trace a job and its receipt

[Diagram examples](../README.md)

Follow a job down to the gateway, then trace its receipt through the dispatcher to the ledger.

![Trace a job and its receipt](../../../skills/locus-draw/assets/common-cases/delivery-receipt.png)

[Source](../../../skills/locus-draw/assets/common-cases/delivery-receipt.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/delivery-receipt.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/delivery-receipt.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/layout.md#custom-composition)

Start at Scheduler. The retry worker joins Dispatcher from the side. The receipt returns on the left, leaving the forward path clear. Move a card in a copy of the editable scene and check its arrow ends.

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/delivery-receipt.mjs" out/delivery-receipt
```
