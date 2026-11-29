---
title: Documentation rules
type: guide
status: active
updated: "2026-11-26T22:51:57Z"
source_commit: "8d6980f379bd"
update_event: "sync"
context: "changes=XL files=82 task=T-16-52-types"
description: "Routes authoring to guides, contracts and design pages."
---

# Documentation rules

Use [index.md](index.md) as the reader entry point. Put usage walkthroughs in
`guides/`, API and package contracts in `contracts/`, and design rationale
in `system-design/`. Keep operator procedures in the checkout-local
`.agents/skills/`. The runnable examples live with the Draw skill.

- Write in English. Link new pages from the index and keep source assets in the owning page's `resources/`.
- Extend the existing owner before adding a page. Link the Draw skill rather than restating its rules.
- Trace links and test consumers before moving a page. In particular, tests read the skill's template reference and the DSL contract, and the distribution check expects the icon guide.
- Stamp new or updated pages with `locus docs info` and run `locus docs lint`.

Documentation metadata that predates this repository refers to source revisions
in the private `locus-forge/locus-draw-initial-scratch` archive.
