# Locus Draw reference

Start with the choice you already know. For the complete workflow, follow
[the skill](../SKILL.md).

| I need to… | Open |
| --- | --- |
| Decide what the reader should learn | [Choose the explanation](explanations/index.md) |
| Find a named diagram, its minimal source and its limits | [Diagram types by reader question](composition-types/index.md) |
| Combine views or compare alternatives | [View conventions](composition-types/view-conventions.md) · [Compare variants](composition-types/compare-variants.md) |
| Prepare the project | [Install Draw](setup/installation.md) · [Resolve preferences](setup/settings.md) · [Find icons](setup/icon-catalog.md) |
| Check the finished drawing | [Reader checks and export limits](composition-types/reader-checks.md) |
| Maintain `LM_*` calls or schema-v1 JSON | [Legacy sources](legacy/index.md) |

## Choose an authoring method

Use the same type name on either side of the [diagram index](composition-types/index.md).
A dash means that only one method has a guide for that type.

| Task | JavaScript or TypeScript | PlantUML |
| --- | --- | --- |
| Write and build | [Compose a scene](diagrams-js/authoring.md) | [Transfer or render natively](diagrams-plantuml/authoring.md) |
| Position elements | [Arrange cards and route links](diagrams-js/layout.md) | [Adjust individual positions after transfer](diagrams-plantuml/layout.md) |
| Set appearance | [Fonts, cards and connectors](diagrams-js/style.md) | [Style includes and contrast](diagrams-plantuml/style.md) |
| Check the output | [Inspect a scene](diagrams-js/checks.md) | [Verify pages and transfer](diagrams-plantuml/checks.md) |
| Trace a request | [Sequence in JavaScript](diagrams-js/type-sequence.md) | [Sequence in PlantUML](diagrams-plantuml/type-sequence.md) |

For JavaScript, see also [semantic templates](diagrams-js/semantic-templates.md),
[compact trees](diagrams-js/tree-authoring.md) and [callouts](diagrams-js/callouts.md).
For PlantUML, [attach details and sources](diagrams-plantuml/details.md) to named elements.
