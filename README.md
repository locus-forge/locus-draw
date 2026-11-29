# Locus Draw

Locus Draw turns PlantUML or JavaScript into diagrams you can edit in
[Excalidraw](https://excalidraw.com). Keep the source alongside your code,
rebuild it when the system changes, and share the PNG in a design document.
The editable scene lets a reviewer move shapes, change labels and follow connections.

![How PlantUML and JavaScript feed Locus Draw to produce an editable scene and a PNG][package-overview]

[Open the editable overview][package-overview-scene] · [See how it was drawn][package-overview-source]

## Install

Use Node.js `^20.19.0 || >=22.12.0`. To install version 0.1.0 once it is
published to npm, run this in the project where you want to draw:

```sh
npm install @locus-forge/locus-draw@0.1.0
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
| Generate diagrams from data in JavaScript or TypeScript | The [JS/TS guide][package-js] covers templates, layout and exporting a scene with its PNG. |
| Have an agent choose a diagram type, build it and check the result | The [Draw skill][package-skill] includes runnable examples and a diagram type catalog. It ships with the package as `@locus-forge/locus-draw/skill`. |

The [documentation index][package-docs] links to the API, CLI and design
guides. After installation you can also read it offline at
`node_modules/@locus-forge/locus-draw/docs/index.md`.

## License

Locus Draw is distributed under the [MIT license][package-license]. The
bundled SVG icons have [documented provenance][package-provenance]. The
renderer and its native libraries carry their own notices in the package.

[package-overview]: locus-draw.png
[package-overview-scene]: docs/guides/author-with-an-agent/resources/draw-overview.excalidraw
[package-overview-source]: docs/guides/author-with-an-agent/resources/author-with-an-agent.mjs
[package-candidate]: CONTRIBUTING.md#verify-an-npm-release-candidate
[package-transfer]: skills/locus-draw/references/transfer.md#run-a-build
[package-reservation-image]: skills/locus-draw/assets/types/sequence/plantuml.png
[package-reservation-source]: skills/locus-draw/assets/types/sequence/plantuml.puml
[package-getting-started]: docs/guides/draw-a-diagram.md
[package-js]: docs/guides/javascript-authoring.md
[package-skill]: skills/locus-draw/SKILL.md
[package-docs]: docs/index.md
[package-license]: LICENSE
[package-provenance]: assets/PROVENANCE.md
