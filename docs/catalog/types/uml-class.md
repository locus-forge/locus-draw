---
title: "UML class"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How do attributes, operations, ownership and inheritance differ? Class compartments, multiplicities and six relationship kinds."
---

# UML class

[Diagram examples](../README.md)

How do attributes, operations, ownership and inheritance differ? Class compartments, multiplicities and six relationship kinds.

| PlantUML | JavaScript |
| --- | --- |
| ![UML class from PlantUML](../../../skills/locus-draw/assets/types/uml-class/plantuml.png) | ![UML class from JavaScript](../../../skills/locus-draw/assets/types/uml-class/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/uml-class/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/uml-class/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/uml-class/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-uml-class.md) | [Source](../../../skills/locus-draw/assets/types/uml-class/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/uml-class/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/uml-class/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-uml-class.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-uml-class.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/uml-class/plantuml.puml" \
  --out-dir out/uml-class-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/uml-class/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–6 | Open the diagram, keep visibility signs as text, set horizontal and vertical spacing, and hide empty compartments and classifier icons. |
| 8–11 | Give Order a private identifier and a public total operation. PlantUML puts the operation in a separate compartment. |
| 12–15 | Give ExpressOrder a protected surcharge and a public quote operation. |
| 16–19 | Give LineItem a private quantity and a public subtotal operation. |
| 20–22 | Declare Billable as an interface with a public total operation. The explicit stereotype keeps the interface recognizable when the icon is hidden. |
| 23–25 | Declare Catalog, Product and TaxService as name-only classes. |
| 27 | Put the solid inheritance link's hollow triangle at the superclass Order. |
| 28 | Use a dashed realization link with the hollow triangle at Billable. Order implements Billable. |
| 29 | Put the filled composition diamond at Order. Each LineItem belongs to one Order, and each Order contains one or more LineItems. The trailing `\n` lifts the `1` label above the diamond. |
| 30 | Draw a solid directed association to Product. A LineItem refers to one Product, and a Product can appear in zero or more LineItems. The trailing `\n` clears the arrowhead. |
| 31 | Put the hollow aggregation diamond at Catalog. Products can exist independently of the catalog. |
| 32–33 | Draw the dashed dependency from Order to TaxService and close the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-uml-class.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/uml-class/draw-code.mjs" uml-class.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/uml-class/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–32 | Keep visibility markers and methods on their owning types. Separate the interface, superclass and subclass vertically. |
| 34–47 | Use triangles for inheritance and realization, diamonds for composition and aggregation, and preserve association multiplicities. Route the catalog edge outside the member row. |
| 49 | Write the editable scene to the requested path. |
