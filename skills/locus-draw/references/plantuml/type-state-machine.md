# State machine in PlantUML

## When to use it

Show the states of one subject and the event or guard that allows each transition. Use distinct symbols for entry and completion.

## Related types

Use a [branching process](type-branching-process.md) for the order of work across activities. Use [sequence](type-sequence.md) for messages exchanged by several participants.

## Minimal source

```plantuml
@startuml
state Draft
state Published
[*] --> Draft
Draft --> Published : Approve [checks passed]
Published --> [*]
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/state-machine/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–3 | Opens and titles the diagram and hides empty state descriptions. |
| 4–6 | Declares Draft, In review and Published. The alias Review is used in transitions. |
| 8 | Enters Draft from the initial marker. |
| 9 | Submit moves Draft to In review. |
| 10 | Request changes returns In review to Draft. |
| 11 | Approve reaches Published when checks have passed. |
| 12–13 | Links Published to the final marker and closes the diagram. |

## Limits

Direction hints place the three states across one row. The tested transfer leaves transition ends at state boxes unbound. The transitions and labels remain editable, so move their ends when rearranging a state. The [JavaScript pair](../js/type-state-machine.md) binds arrows at both ends and places transition text separately.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/state-machine/plantuml.puml" \
  --out-dir out/state-machine-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
For native rendering, use the [PlantUML PNG command](../transfer.md#native-png).

[Source](../../assets/types/state-machine/plantuml.puml) · [Excalidraw scene](../../assets/types/state-machine/plantuml.excalidraw)

![State machine example](../../assets/types/state-machine/plantuml.png)
