# C4 system context in PlantUML

## When to use it

Show who uses one system and which outside systems it depends on. Put the
system in focus between the person who starts the work and the external
services it calls. Use action labels to make those calls readable.

## Related types

Use [C4 container](type-c4-container.md) to open the system and show its
running units. Use [sequence](type-sequence.md) when the order of interactions
matters to the reader.

## Minimal source

```plantuml
@startuml
!include <C4/C4_Context>
Person(visitor, "Visitor")
System(portal, "Permit Portal")
Rel(visitor, portal, "Submits details")
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/c4-context/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Opens a UML diagram. |
| 2 | Loads the standard C4 context macros for people, systems, and relations. |
| 4 | Names the service the view explains. |
| 5 | Sets the preferred left-to-right reading direction for the C4 layout. |
| 6 | Removes shadows so the transfer needs no shadow approximation. |
| 7 | Gives external systems a muted fill to distinguish them from the portal. |
| 8 | Overrides C4's default `#666666` gray relation labels with crisp black text and slate-gray arrows. |
| 10 | Declares the initiating human as the alias `visitor`. |
| 11 | Makes `portal` the focus and states its purpose in a short description. |
| 12 | Places Identity Registry outside the system in scope. |
| 13 | Places Mail Relay outside the same scope. |
| 15 | Draws the Visitor-to-Portal submission. |
| 16 | Draws the verification request from the Portal to Identity Registry. |
| 17 | Draws permit delivery from the Portal through Mail Relay. |
| 18 | Closes the diagram. |

## Limits

The C4 library owns the person glyph and card sizing. Check the
[grid](../placement.md) for transferred aliases before moving a card.
The [JavaScript pair](../js/type-c4-context.md) composes the centered C4 person
silhouette manually on a rounded card with half-step elbow branches. The scope
and relation directions agree.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/c4-context/plantuml.puml" \
  --out-dir out/c4-context-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/c4-context/plantuml.puml) · [Excalidraw scene](../../assets/types/c4-context/plantuml.excalidraw)

![C4 system context example](../../assets/types/c4-context/plantuml.png)
