# State machine in PlantUML

## When to use it

Show the states of one subject and the event or guard that allows each transition. Use distinct symbols for entry and completion, and apply [state machine craft](../composition-types/craft-state-machine.md) for noun-state naming, composite states, and perpetual-machine rules.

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

## Limits

Direction hints place the three states across one row. The tested transfer leaves transition ends at state boxes unbound. The transitions and labels remain editable, so move their ends when rearranging a state. The [JavaScript pair](../diagrams-js/type-state-machine.md) binds arrows at both ends and places transition text separately.
