# Locus Draw

Locus Draw turns JavaScript into editable [Excalidraw](https://excalidraw.com)
scenes, images and self-contained HTML viewers. Keep a small `.mjs` file with
your code and run it again when the data changes.

[**Diagram examples**](docs/catalog/README.md) · [Documentation][package-docs] · [SVG icons][package-icons-home] · [Agent skill][package-skill]

## From data to an editable diagram

![Project data and JavaScript feed one Scene that can produce an editable drawing, a PNG or SVG, or an HTML viewer][package-overview]

[Open the editable overview][package-overview-scene] · [See how it was drawn][package-overview-source]

Use a template for a sequence, a swimlane or a small internal container view.
For [C4 architecture][package-c4], choose the scope before placing cards.
Open one component for a Code view or trace one scenario in a Dynamic view.
With the `Scene` API you can place your own cards and connect their ports.
The same library works in TypeScript projects.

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

Saving an editable scene or a self-contained HTML viewer only requires
Node.js and Draw. For images, Draw looks for Chrome or Chromium. If it
cannot find or start a browser and no browser path was supplied, it can
render supported scenes with the bundled resvg renderer and fonts.

| Command | Purpose |
| --- | --- |
| `locus-draw doctor` | Check renderer availability without downloading anything |
| `locus-draw setup chromium` | Add Chromium if no compatible browser is available |
| `locus-draw setup remove chromium` | Remove the browser copy installed by Draw for this user |
| `npm uninstall -g @locus-forge/locus-draw` | Remove the global CLI |

The managed browser is shared by projects under your user account.
Removing it affects those projects. Uninstalling the CLI leaves the browser
cache intact. [Runtime details][package-runtime]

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

The client asks the Reservation API to reserve a seat. The API asks
Inventory to hold it, then confirms the hold. Copy the JavaScript example
into a project with Draw installed locally and run it with Node.js.

```sh
cp node_modules/@locus-forge/locus-draw/skills/locus-draw/assets/types/sequence/draw-code.mjs reservation.mjs
node reservation.mjs out/reservation.excalidraw
```

Open `out/reservation.excalidraw` in Excalidraw. Follow the solid calls
to Inventory and the dashed replies back through Reservation API.
The [classic sequence][package-sequence] uses `presentation: "classic"`.
Omit that field to retain the original layout. Edit `reservation.mjs`
to change the exchange on the next build.
[View the example PNG][package-reservation-image] ·
[Read the JavaScript][package-reservation-source]

## Write your own diagram

- [Build a first diagram][package-getting-started] and inspect the files.
- [Choose a template or compose a scene][package-js] for a specific layout.
- [Ask an agent][package-skill] to select a diagram type, write the module
  and verify the result.

![Two ways to build a JavaScript scene, inspect the exports and revise the source][package-author-workflow]

[See how it was drawn][package-author-workflow-source] · [Rebuild an editable copy][package-repository-figure-rebuild]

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

[package-c4]: skills/locus-draw/references/composition-types/c4-review.md
[package-sequence]: skills/locus-draw/references/diagrams-js/type-sequence.md
[package-runtime]: skills/locus-draw/references/setup/installation.md#install-draw
[package-js-export]: skills/locus-draw/references/diagrams-js/authoring.md#export-a-scene-and-png
[package-overview]: locus-draw.png
[package-overview-scene]: docs/guides/author-with-an-agent/resources/draw-overview.excalidraw
[package-overview-source]: docs/guides/author-with-an-agent/resources/author-with-an-agent.mjs
[package-reservation-image]: skills/locus-draw/assets/types/sequence/draw-code.png
[package-reservation-source]: skills/locus-draw/assets/types/sequence/draw-code.mjs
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
