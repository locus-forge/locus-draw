# Task tree in PlantUML

## When to use it

Show how an outcome decomposes into parent tasks and subtasks. Use levels
for depth and a separate arrow style for a real prerequisite.

## Related types

Use a [linear process](type-linear-process.md) for execution order. Use a
[branching process](type-branching-process.md) if a result selects branches.
Sibling order in a tree carries no prerequisite by itself.

## Minimal source

```plantuml
@startuml
rectangle "Release" as release
rectangle "Readiness" as readiness
rectangle "Rollout" as rollout
release -- readiness
release -- rollout
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/task-tree/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens the UML diagram and titles the scope under discussion. |
| 4–7 | Removes shadows and chooses a consistent font, size and edge color. |
| 8–9 | Sets sibling spacing via `nodesep` and separation between levels with `ranksep`. |
| 10–15 | Defines one rounded card style for the tree. |
| 17 | Declares Release and accentuates the root. |
| 18–19 | Declares Readiness and Rollout as the two middle-level cards with the same fill. |
| 20–23 | Declares Check migration, Review rollback, Publish bundle and Notify users as the leaves. |
| 25–26 | Connects Release to both branches with arrowless membership lines. |
| 27–28 | Makes migration and rollback review children of Readiness. |
| 29–30 | Makes publishing and notification children of Rollout. |
| 31–32 | Orders siblings within each branch with invisible links. These are layout hints. |
| 33 | Adds the actual cross-branch prerequisite: Review rollback must finish before Publish bundle. |
| 35–38 | Places a legend below the tree and explains each visible line style. |
| 39 | Closes the diagram. |

## Limits

The PlantUML graph layout arranges the hierarchy from these links. Keep
layout hints hidden and distinguish a required dependency from membership.
The [JavaScript pair](../js/type-task-tree.md) uses explicit levels and
orthogonal membership lines with the same independent prerequisite.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/task-tree/plantuml.puml" \
  --out-dir out/task-tree-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/task-tree/plantuml.puml) · [Excalidraw scene](../../assets/types/task-tree/plantuml.excalidraw)

![Task tree example](../../assets/types/task-tree/plantuml.png)
