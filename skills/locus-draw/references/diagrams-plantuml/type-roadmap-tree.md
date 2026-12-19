# Roadmap tree in PlantUML

## When to use it

Use a two-sided mind map to show what belongs to one topic. Put broad groups
on either side of the root, then let the reader follow the curves out to
specific skills, capabilities or tasks. Use plain text for the deeper levels.

## Related types

Use a [task tree](type-task-tree.md) for explicit prerequisites or a
[timeline](type-timeline.md) for dated milestones. Use
[JavaScript](../diagrams-js/type-roadmap-tree.md) to distribute changing
branches automatically and keep connectors attached to their nodes.

## Minimal source

```plantuml
@startmindmap
* On-call skills
** Response
***_ Mitigation
***_ Recovery
left side
** Investigation
***_ Metrics
***_ Logs
@endmindmap
```

## Limits

Each extra `*` descends one level. Append `_` to the stars to hide that
node's frame. PlantUML starts on the right. Use `left side` before a new
top-level branch to place its entire subtree on the left. Balance the
number of leaf rows on each side when space is tight.

Draw transfers the PlantUML positions. The curves are separate lines in
Excalidraw. After reorganizing branches, rebuild from the source.
