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

A global install adds the `locus-draw` CLI and installs the agent skill in
`~/.agents/skills/locus-draw/`. Run the same command to update both.

Use Node.js 20.19 or later in the 20.x series, or Node.js 22.12 or newer.

With npm 12, allow the install script for Draw in this command.

```sh
npm install -g --allow-scripts=@locus-forge/locus-draw @locus-forge/locus-draw
locus-draw --help
```

With npm 10 or 11 and default settings, use `npm install -g @locus-forge/locus-draw`.
Use `--ignore-scripts` to skip the skill installation. Local installs and
dependencies of other global packages leave your agent directory alone.
Draw preserves customized copies. To update one, move it out of the skills
directory first, then reinstall. The [bundled skill][package-skill] is always
available inside the package.

## What you need

The standard install includes resvg and fonts. It looks for a compatible Chrome or Chromium first, then uses resvg for supported JS/TS scenes if no browser is available.

| Capability | Draw (default) | resvg | Chromium | PlantUML | Graphviz |
| --- | :---: | :---: | :---: | :---: | :---: |
| **Default install** | ✅ | ✅ | ❌ (auto-detected) | ❌ | ❌ |
| Scene or HTML (JS/TS) | ✅ | — | — | — | — |
| PNG without a browser (JS/TS) | ✅ | ✅ | — | — | — |
| Excalidraw PNG/SVG (JS/TS) | ✅ | — | ✅ | — | — |
| PNG/SVG (PlantUML only) | — | — | — | ✅ | ✅¹ |
| `.puml` → editable scene + PNG/SVG | ✅ | — | ✅ | ✅ | ✅¹ |

¹ [Graphviz](https://plantuml.com/graphviz-dot) is required only for certain PlantUML diagram types, such as DOT graphs. Sequence diagrams work without it.

[Java runs PlantUML](https://plantuml.com/starting). For an image alone, [PlantUML exports standard PNG or SVG](https://plantuml.com/command-line). For an editable diagram, Draw converts the SVG to Excalidraw shapes and uses Chromium to check the scene and export the image.

## Manage optional tools

| Global CLI command | Purpose |
| --- | --- |
| `locus-draw doctor` | Check available tools without downloading anything |
| `locus-draw setup chromium` | Add Chromium if no compatible browser is available |
| `locus-draw setup java` | Install Java with the system package manager |
| `locus-draw setup plantuml` | Download the PlantUML JAR after Java is available |
| `locus-draw setup graphviz` | Install Graphviz with the system package manager |
| `locus-draw setup remove chromium` | Remove only the browser copy installed by Draw |
| `npm uninstall -g @locus-forge/locus-draw` | Remove the global CLI |

Only `setup` downloads tools. It reuses working installations. Draw keeps its
Chromium and PlantUML downloads in a per-user cache shared by projects.
Removing that Chromium copy affects every project using it. Uninstalling the CLI
leaves the cache and system tools intact.

Java and Graphviz setup uses Homebrew on macOS, APT on Debian-based Linux
or WinGet on Windows. Run it with the permissions your package manager needs.
On other systems, install those tools separately. [Runtime details][package-runtime]

## Try once without a global install

Run this in an empty directory to create `demo/locus-draw-architecture.excalidraw` without Chromium.

```sh
npx --yes @locus-forge/locus-draw example locus-draw-architecture --out-dir demo
```

[npx](https://docs.npmjs.com/cli/v10/commands/npx/) downloads Draw into the npm cache if needed. `--yes` skips npm’s confirmation prompt.

## Import Draw in JS/TS

Install Draw locally in the project that imports it.

```sh
npm install @locus-forge/locus-draw
```

For a renderer that stays the same across machines, choose one in your script.

```js
// From a JS or TS project with Draw installed locally
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.text(0, 0, "Reservation");
await scene.export("out/seat", { renderer: "resvg", svg: true });
```

Omit `renderer` for automatic selection. Use `"chromium"` to require Excalidraw’s
text and binding checks. The static renderer writes editable scene data and an
outlined SVG when requested. It skips those checks and can change typography.
[Export options][package-js-export]

## Build the reservation example

The bundled sequence diagram shows a client reserving a seat. The API asks
inventory to hold the seat, then confirms the reservation. This example uses a local npm installation, Java, PlantUML and
a compatible browser. Run `locus-draw doctor` with the global CLI to check
available tools. Use `CHROMIUM_PATH` to choose a specific browser.
[Runtime setup][package-transfer]

```sh
cp node_modules/@locus-forge/locus-draw/skills/locus-draw/assets/types/sequence/plantuml.puml reservation.puml
./node_modules/.bin/locus-draw build --source reservation.puml --out-dir out/reservation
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
The separate [resvg WASM dependency](https://github.com/thx/resvg-js/tree/v2.6.2)
is distributed under [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/).
Its [corresponding source](https://github.com/thx/resvg-js/tree/9ca058462ac529120c8cc84ddcd6fef644cc5406)
is available from the upstream project.

[package-runtime]: skills/locus-draw/references/setup/installation.md#install-draw
[package-js-export]: skills/locus-draw/references/diagrams-js/authoring.md#export-a-scene-and-png
[package-overview]: locus-draw.png
[package-overview-scene]: docs/guides/author-with-an-agent/resources/draw-overview.excalidraw
[package-overview-source]: docs/guides/author-with-an-agent/resources/author-with-an-agent.mjs
[package-candidate]: CONTRIBUTING.md#verify-an-npm-release-candidate
[package-transfer]: skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build
[package-placement]: skills/locus-draw/references/diagrams-plantuml/layout.md
[package-details]: skills/locus-draw/references/diagrams-plantuml/details.md
[package-legacy]: skills/locus-draw/references/legacy/build-and-preview.md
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
