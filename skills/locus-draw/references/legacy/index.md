# Maintain legacy Draw sources

Use this section for schema-v1 JSON and the C4 dialect with `LM_*` calls or
`locus-map.puml`. Ordinary PlantUML with comment-only details or grid records
uses [PlantUML transfer](../diagrams-plantuml/authoring.md).

1. Check the input against the [C4 macros](plantuml-macros.md) or [JSON schema](source-schema.md).
2. Choose the [card profile](card-profiles.md) and [per-node appearance](node-appearance.md).
   Keep essential facts visible and put supporting material in [element descriptions](element-descriptions.md).
3. Set the [layout and main path](layout.md). Use [arrow ports](arrow-ports.md) to control individual attachments.
4. [Build or preview](build-and-preview.md). For `.puml` use `build --mode legacy`.
   Schema-v1 JSON selects this mode automatically.
5. Check the [diagnostics](diagnostics.md) and the [visible result](../composition-types/reader-checks.md).
   Locus Map owns its document, Inspector and save checks.
