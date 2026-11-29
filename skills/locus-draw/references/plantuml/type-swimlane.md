# Swimlane workflow in PlantUML

## When to use it

Show who acts at each step and where work crosses ownership boundaries.
Owner columns suit a top-down flow, especially when a branch returns work to
an earlier owner.

## Related types

Use a [branching process](type-branching-process.md) if ownership is
irrelevant. Use a [staged process](type-staged-process.md) when both ownership
and a separate stage axis must be visible.

## Minimal source

```plantuml
@startuml
|Employee|
start
:Submit claim;
|Manager|
:Review claim;
stop
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/swimlane/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Starts and titles the approval workflow. |
| 4–7 | Sets flat styling and common font and arrow color. |
| 8–12 | Gives each lane a border and a consistent title strip. |
| 13–16 | Sets the fill, outline and lettering for action cards. |
| 17–21 | Distinguishes decision shapes and styles start and end nodes. |
| 23–25 | Declares the columns in Employee, Manager, Finance order. |
| 26–28 | Selects Employee again, starts there, and submits the claim. |
| 29–30 | Hands work to Manager to review the claim. |
| 31 | Tests the review outcome. The first branch carries the Declined guard. |
| 32–34 | Switches to Employee for the decline notification and ends that branch there. |
| 35–38 | Starts the Approved branch, switches to Finance, records reimbursement, and ends. |
| 39–40 | Closes the conditional and the diagram. |

## Limits

The lane and Activity nodes in this source have no editable position
records. Keep geometry decisions in the PlantUML source. The
[JavaScript pair](../js/type-swimlane.md) also uses vertical owner columns and
shows end states as terminal activities.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/swimlane/plantuml.puml" \
  --out-dir out/swimlane-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/swimlane/plantuml.puml) · [Excalidraw scene](../../assets/types/swimlane/plantuml.excalidraw)

![Swimlane workflow example](../../assets/types/swimlane/plantuml.png)
