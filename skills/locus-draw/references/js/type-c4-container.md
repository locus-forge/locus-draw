# C4 container in JavaScript

## When to use it

Show the runtime units and persistent stores inside one system, with
responsibilities on cards and protocols on links. The internal-only case
fits the `c4.container` template.

## Related types

Use [C4 context](type-c4-context.md) to put people and outside systems
in focus. Use [C4 component](type-c4-component.md) for responsibility inside
one running unit.

## Minimal source

```js
import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec({
  template: "c4.container",
  title: "Library Loans",
  system: {
    id: "library",
    name: "Library Loans",
    description: "Processes library loan requests",
    containers: [
      { id: "web", name: "Reader Web", technology: "React", description: "Provides the interface" },
      { id: "api", name: "Loan API", technology: "Node.js", description: "Handles loan requests" },
    ],
  },
  relationships: [
    { id: "request", from: "web", to: "api", description: "Requests a loan", technology: "HTTPS" },
  ],
});
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
result.scene.write("containers.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/c4-container/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public strict template builder. |
| 3–7 | Accepts a destination and selects the internal C4 template, its blue palette, and the deployment title. |
| 8–12 | Declares one named system boundary with the internal container array. |
| 13–18 | Adds Reader Web as the React interface where readers request loans. |
| 19–24 | Adds Loan API as the independently running Node.js request handler. |
| 25–30 | Adds the PostgreSQL Loan Store. Its description communicates persistence. |
| 31–33 | Closes the boundary declarations and starts the relationship list. |
| 34–40 | Sends a loan request from Reader Web to Loan API. The action and HTTPS protocol occupy separate fields. |
| 41–47 | Sends a loan write from Loan API to Loan Store via SQL. |
| 48–49 | Closes the list and builds with a fixed seed. |
| 51–53 | Prints every template diagnostic with its code, source path, and message. |
| 54–55 | Exits on rejection and saves the editable scene on success. |

## Limits

This [template](../semantic-templates.md#c4container-internal-structure)
supports one system, two to six internal containers, and up to eight
relationships under its topology rules. Cards have template styling and
arrows are editable and unbound. The
[PlantUML pair](../plantuml/type-c4-container.md) uses a cylindrical store,
centered text, and near-line protocol labels. If those shapes or placement
are important, use [manual composition](../javascript-layout.md).

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-container/draw-code.mjs" c4-container-js.excalidraw
```

Open `c4-container-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/c4-container/draw-code.mjs) · [Excalidraw scene](../../assets/types/c4-container/draw-code.excalidraw)

![C4 container example](../../assets/types/c4-container/draw-code.png)
