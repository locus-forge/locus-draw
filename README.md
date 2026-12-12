# Locus Draw

Locus Draw turns JavaScript, TypeScript or PlantUML into editable
[Excalidraw](https://excalidraw.com) scenes and ready-to-share PNGs.

[**Diagram examples**](docs/catalog/README.md) · [Documentation][package-docs] · [SVG icons][package-icons-home] · [Agent skill][package-skill]

Generate diagrams from data, reuse a PlantUML source, or let an agent choose
the diagram and build it. Keep the source alongside your code and rebuild
when the system changes.

## From source to editable diagrams

![Plain PlantUML, PlantUML with Draw extensions, and the default JavaScript or TypeScript route produce editable Excalidraw scenes and PNGs][package-overview]

[Open the editable overview][package-overview-scene] · [See how it was drawn][package-overview-source]

- **PlantUML.** Reuse a plain `.puml` source and transfer its PlantUML layout
  into an editable scene.
- **PlantUML with Draw extensions.** Add [grid placement][package-placement]
  or [Markdown details and source references][package-details] with
  `LM_Details(...)` and `LM_Sources(...)` comment records that native PlantUML
  ignores. Supporting details are saved in a separate JSON file for a consuming
  document or Inspector.
- **JavaScript or TypeScript — the skill's recommended default.** Build from
  data, use a diagram template, or place cards and connectors with the `Scene`
  API. The skill chooses this route when neither the request nor saved
  preferences specify one.
- **Edit or share the result.** Refine shapes and labels in Excalidraw, or
  embed the PNG in documentation. The default agent recommendation uses
  handwritten Excalifont; explicit requests and saved preferences take priority.

## Install

Use Node.js `^20.19.0 || >=22.12.0`. To install the current release, run this in the project where you want to draw:

```sh
npm install @locus-forge/locus-draw
```

Before the first release, you can install the verified candidate tarball in
the same project using `npm install "$DRAW_ARCHIVE"`, with `DRAW_ARCHIVE` set
to its file path. To build that tarball from a checkout, follow the
[candidate instructions][package-candidate].

## Build the reservation example

The bundled sequence diagram shows a client reserving a seat. The API asks
inventory to hold the seat, then confirms the reservation. To build it, make
PlantUML available on your path and set `CHROMIUM_PATH` to an installed Chrome
or Chromium executable. Some other diagram types also need Graphviz.
[Runtime setup][package-transfer]

```sh
cp node_modules/@locus-forge/locus-draw/skills/locus-draw/assets/types/sequence/plantuml.puml reservation.puml
npx --no-install locus-draw build --source reservation.puml --out-dir out/reservation
```

Open `out/reservation/reservation.png` to see the result. Open
`out/reservation/reservation.excalidraw` in Excalidraw to move a participant
or edit an arrow. To change the exchange at its source, edit `reservation.puml`
and build into a new directory. [View the example PNG][package-reservation-image] ·
[Read the PlantUML][package-reservation-source]

## Choose an authoring route

| What you want to do | Where to start |
| --- | --- |
| Turn an existing PlantUML diagram into an editable scene | The [PlantUML guide][package-getting-started] builds and inspects a diagram step by step. |
| Add placement, details or citations to a PlantUML diagram | Use the optional [Draw placement][package-placement] and [details][package-details] comment records. |
| Generate a new diagram without a route preference, or work from data in JavaScript or TypeScript | The [JS/TS guide][package-js] covers the skill's default authoring route, templates, layout and exporting a scene with its PNG. |
| Have an agent choose a diagram type, build it and check the result | The [Draw skill][package-skill] guides selection, authoring and verification. It ships with the package as `@locus-forge/locus-draw/skill`. |

![Authoring a diagram with Locus Draw, from a PlantUML or JS/TS source through export, inspection, and revision][package-author-workflow]

[See how it was drawn][package-author-workflow-source] · [Rebuild an editable copy][package-repository-figure-rebuild]

Existing Draw sources that use `LM_*` calls remain supported through
[`--mode legacy`][package-legacy].

The [documentation index][package-docs] links to the API, CLI and design
guides. After installation you can also read it offline at
`node_modules/@locus-forge/locus-draw/docs/index.md`.

## Repository map

![Selected paths in the Locus Draw repository, with notes on the drawing code, the agent skill, its JavaScript references, and runnable examples][package-repository-map]

[Work in the Locus Draw repository][package-repository-guide] shows how to build a
diagram from a checkout, change Draw, or update its authoring guidance.

## Acknowledgments

Locus Draw targets the scene format of [Excalidraw](https://github.com/excalidraw/excalidraw)
and uses [`@excalidraw/excalidraw`](https://www.npmjs.com/package/@excalidraw/excalidraw)
to export PNGs. Locus Draw is an independent project and is not affiliated with Excalidraw.

## License

Locus Draw is distributed under the [MIT license][package-license]. The
bundled SVG icons have [documented provenance][package-provenance]. The
renderer and its native libraries carry their own notices in the package.

[package-overview]: locus-draw.png
[package-overview-scene]: docs/guides/author-with-an-agent/resources/draw-overview.excalidraw
[package-overview-source]: docs/guides/author-with-an-agent/resources/author-with-an-agent.mjs
[package-candidate]: CONTRIBUTING.md#verify-an-npm-release-candidate
[package-transfer]: skills/locus-draw/references/transfer.md#run-a-build
[package-placement]: skills/locus-draw/references/placement.md
[package-details]: skills/locus-draw/references/details.md
[package-legacy]: skills/locus-draw/references/runtime.md#legacy-source-commands
[package-reservation-image]: skills/locus-draw/assets/types/sequence/plantuml.png
[package-reservation-source]: skills/locus-draw/assets/types/sequence/plantuml.puml
[package-getting-started]: docs/guides/draw-a-diagram.md
[package-js]: docs/guides/javascript-authoring.md
[package-skill]: skills/locus-draw/SKILL.md
[package-docs]: docs/index.md
[package-author-workflow]: docs/guides/working-in-the-repository/resources/author-workflow.png
[package-author-workflow-source]: docs/guides/working-in-the-repository/resources/author-workflow.mjs
[package-repository-map]: docs/guides/working-in-the-repository/resources/repository-tree.png
[package-repository-guide]: docs/guides/working-in-the-repository/working-in-the-repository.md
[package-repository-figure-rebuild]: docs/guides/working-in-the-repository/working-in-the-repository.md#rebuild-these-figures
[package-license]: LICENSE
[package-provenance]: assets/PROVENANCE.md

[package-icons-home]: assets/README.md
