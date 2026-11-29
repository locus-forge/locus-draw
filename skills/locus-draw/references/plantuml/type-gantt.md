# Gantt chart in PlantUML

## When to use it

Show when tasks run, how long they take, and which tasks depend on earlier work. Use a milestone for a dated event with no duration.

## Related types

Use a [task tree](type-task-tree.md) when the reader needs a hierarchy of work. Use a [staged process](type-staged-process.md) when the sequence of handoffs and ownership matter more than calendar dates.

## Minimal source

```plantuml
@startgantt
Project starts 2026-05-04
[Draft] lasts 2 days
[Review] lasts 2 days
[Review] starts at [Draft]'s end
@endgantt
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/gantt/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–4 | Starts a native Gantt diagram titled Handbook release and sets the project start and daily scale. |
| 6–7 | Gives Draft and Review two days each. |
| 8 | Starts Review after Draft, which draws a dependency between the bars. |
| 9–10 | Places the independent Publish milestone on May 8 and closes the diagram. |

## Limits

PlantUML calculates the bars from the source dates and dependency. The transferred scene contains editable drawing elements. Update and rebuild the source to recalculate the schedule. The [JavaScript pair](../js/type-gantt.md) renders the same dates and durations from a fixed daily grid.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/gantt/plantuml.puml" \
  --out-dir out/gantt-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
For native rendering, use the [PlantUML PNG command](../transfer.md#native-png).

[Source](../../assets/types/gantt/plantuml.puml) · [Excalidraw scene](../../assets/types/gantt/plantuml.excalidraw)

![Gantt chart example](../../assets/types/gantt/plantuml.png)
