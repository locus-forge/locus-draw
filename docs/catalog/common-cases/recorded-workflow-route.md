---
title: "Trace a recorded workflow retry and next step"
type: guide
status: active
updated: "2027-01-01T00:15:00Z"
source_commit: "3e743e6"
update_event: "user_request"
context: "changes=M files=10"
description: "Project an ordered run onto one workflow graph to show retries, unused branches, parallel joins and a selected next step."
---

# Trace a recorded workflow retry and next step

[Diagram examples](../README.md)

Project an ordered run onto one workflow graph to show retries, unused branches, parallel joins and a selected next step.

![Trace a recorded workflow retry and next step](../../../skills/locus-draw/assets/common-cases/recorded-workflow-route.png)

[Source](../../../skills/locus-draw/assets/common-cases/recorded-workflow-route.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/recorded-workflow-route.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/recorded-workflow-route.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/recorded-workflow-routes.md)

Steps 4 and 5 satisfy the required two-input join on Step 6. Step 6 records two visits on the same card: attempt 1 needed changes and sent the report through Revise the report, while attempt 2 confirmed the figures and selected Step 7. Inspect source figures stays marked unused for visits 1 and 2, and Step 7 remains Next until a start record arrives.

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a fresh output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/recorded-workflow-route.mjs" out/recorded-workflow-route
```
