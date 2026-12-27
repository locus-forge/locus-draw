---
title: Getting started
type: guide
status: active
updated: "2026-12-27T22:08:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=32"
description: "Build a diagram, inspect the result and adjust the reading path."
---

# Getting started

Build the bundled reservation sequence with PlantUML, then edit a message and
rebuild it. The later shop example covers older C4 sources that use Draw's
schema-v1 commands. For programmatic diagrams, see
[JavaScript/TypeScript authoring](javascript-authoring.md).

## 1. Install the package

For a published release, install the scoped package from npm. Before
publication, set `DRAW_ARCHIVE` to the candidate tarball and use
`npm install "$DRAW_ARCHIVE"` in place of the first command below.

You need Node.js `^20.19.0 || >=22.12.0` and, for `build`, an installed Chromium
or Chrome executable. The default transfer route also uses PlantUML and,
for some diagram types, Graphviz. See the [runtime requirements](../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build).

```sh
# in the project that will hold your diagrams
npm install @locus-forge/locus-draw
npx --no -- locus-draw doctor
```

Installation is an operator step. An agent drawing a diagram uses the installed
dependency or the available `locus-draw` command and does not run `npm install`
itself. If the package is missing, it stops and tells the user which install
command to run. When drawing another repository, treat that repository as
read-only source material: do not install from it or run its checkout `dist/bin`.

## Build a PlantUML sequence

Copy the installed example to your project so you can edit it.

```sh
cp node_modules/@locus-forge/locus-draw/skills/locus-draw/assets/types/sequence/plantuml.puml reservation.puml
npx --no-install locus-draw build --source reservation.puml --out-dir out/reservation
```

Open `out/reservation/reservation.png` to read the exchange. Open
`out/reservation/reservation.excalidraw` to move the participants or edit
an arrow in Excalidraw. In the source, change the message `Reserve seat` and
repeat the command with a new output directory.

## Legacy C4 walkthrough

Use these steps for existing Draw sources that need schema-v1 output,
`LM_*` calls or the `c4-reference-v1` profile. This route uses the installed
layout engines and Chromium and runs without PlantUML or Java.

Install the optional engines for this example's automatic layout:

```sh
npm install @hpcc-js/wasm-graphviz@1.29.2 libavoid-js@0.5.0-beta.5
```

### 2. Write `shop.puml`

```plantuml
@startuml shop
!include <C4/C4_Context>
title Shop context
Person(buyer, "Buyer", "Places an order")
System(shop, "Shop", "Accepts orders")
Rel(buyer, shop, "places an order")
@enduml
```

`@startuml shop` gives the diagram a stable identity and `title` is its visible
name. The aliases `buyer` and `shop` identify the relation's endpoints. The C4
include selects the available macros; Draw recognizes it by name without reading a
file or accessing the network. With no placement statements, Draw measures and
places the graph automatically.

### 3. Compile and build

Run these from the folder that contains `shop.puml`:

```sh
npx --no-install locus-draw compile --source shop.puml --out shop.map.json
npx --no-install locus-draw build --source shop.puml --out-dir out/shop-1 --mode legacy
```

`compile` checks syntax and meaning and writes the admitted source as JSON; it is
optional because `build` accepts `.puml` directly. Each command refuses an
existing output, so use a new file or directory every time. The build writes:

| File | Meaning |
| --- | --- |
| `out/shop-1/shop.png` | PNG exported by the official Excalidraw 0.18.1 renderer |
| `out/shop-1/shop.excalidraw` | Editable visual scene; it carries no element details |
| `out/shop-1/source.map.json` | Admitted source used for this build |
| `out/shop-1/diagnostics.json` | Import, layout and official conversion checks |

Open the PNG and check that the buyer, the shop and the action are clear. A
successful build does not prove that the diagram's claims are true.

### 4. Change the story

Before `@enduml`, add a payment system and its relation. A system must be declared
before a relation uses it:

```plantuml
System_Ext(payments, "Payments", "Processes payments")
Rel(shop, payments, "requests payment")
```

Rebuild into `out/shop-2` and check that the new action is visible. Keep IDs
stable when you revise wording. Changing an alias also requires updating the
relation endpoints. Start at the top and follow the path down. Use
`LAYOUT_LEFT_RIGHT()` when the path reads more clearly from left to right.

## 5. Add a reader question and details

For `LM_*` calls, copy the [preview stub](../../skills/locus-draw/references/legacy/build-and-preview.md)
to `artifacts/locus-map.puml` relative to the source. Add
`!include artifacts/locus-map.puml` after the C4 include. Then add a question when
it helps the reader:

```plantuml
LM_Question("How does an order reach payment?")
```

Details explain an element without crowding the card. Address the alias with a raw
CommonMark block. The exact, case-sensitive delimiter on its own line, without
indentation or trailing spaces, ends the body; the body keeps literal text,
indentation and meaningful line breaks:

````plantuml
LM_Details(shop) <<MARKDOWN
Accepts the buyer's order and requests **payment**.

1. Validate the cart.
2. Store the result before requesting payment.
MARKDOWN
````

Details stay in `source.map.json` and in Locus Map's document and Inspector; they
are not drawn on the canvas or stored in the standalone `.excalidraw`. Add
`LM_Sources(shop, "src/orders.js:12-48")` only after reading that real file; this
path is an invented syntax example. Older quoted calls and comment blocks remain
legacy forms; read [details blocks](../../skills/locus-draw/references/legacy/plantuml-macros.md#details-blocks)
before mixing or converting them.
[Meaningful descriptions](../../skills/locus-draw/references/legacy/element-descriptions.md)
separates brief canvas copy from supporting detail.

## 6. Export a PlantUML preview

```sh
npx --no-install locus-draw preview --source shop.puml --out-dir out/preview-1
```

This writes `shop.preview.puml` and `artifacts/locus-map.puml` without details, for
your own PlantUML installation. It needs no Chromium. The command does not run
PlantUML, and a source with a raw details block is not directly runnable PlantUML.
Draw's PNG and layout checks still come only from `build`.

## 7. Control layout after inspection

- Start with automatic placement. Use `LM_MainPath` to keep the main handoffs
  together. Let branches grow beyond the viewport.
- When maintaining a source with explicit cells, give each node one `LM_Cell`.
  Keep `LM_Position` in a separate placement mode.
- Leave ports and waypoints out until the rendered result shows a problem.
- Four line shapes exist: `curved` (primary default), `rounded` (soft bends for
  dense grids), `straight`, and `orthogonal` (explicit opt-in for sharp 90° corners).
  Without a global setting, a fresh Draw CLI build tries `curved` and may retry with
  `rounded` alongside the `DEFAULT_ROUTING_FALLBACK` warning.

Use [layout controls](../../skills/locus-draw/references/legacy/layout.md) for manual
choices and [diagnostics](../../skills/locus-draw/references/legacy/diagnostics.md) for a
refusal. PlantUML does not display Draw's grid or exact routing.

## Next steps

- [How the agent skill works](author-with-an-agent/author-with-an-agent.md) follows two requests from
  purpose to handover.
- The [diagram type catalog](../../docs/catalog/README.md) links available sources, scenes and images.
- The [language contract](../../skills/locus-draw/references/legacy/plantuml-macros.md) owns
  syntax, IDs, C4 compatibility, `LM_*`, tags and printing; the
  [source schema](../../skills/locus-draw/references/legacy/source-schema.md) owns JSON
  fields and limits.
- The [CLI reference](../contracts/package.md#commands) lists every command.
