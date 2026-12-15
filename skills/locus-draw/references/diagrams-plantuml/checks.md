# Check PlantUML output

## Native rendering

Open every requested [PNG](authoring.md#native-png) or [SVG](authoring.md#native-svg).
Check that the diagram rendered on each expected page. If a page is missing
or shows a syntax error, inspect the source and PlantUML error output.
Native rendering ignores Draw placement and detail comments.

## Transfer to Excalidraw

1. Read `diagnostics.json` for the page list, official restore, simplifications
   and unbound endpoints. Use the [diagnostic codes](authoring.md#diagnose-a-refusal)
   to investigate warnings or refusals.
2. Compare each exported image with the native layout. Check labels, line ends
   and grouped elements in the editable scene. Move a bound shape to test the link.
3. For [placement records](layout.md), verify the named shapes in `<stem>.grid.json`.
   For [details and sources](details.md), verify their targets in `<stem>.details.json`.
4. Apply the [reader checks](../composition-types/reader-checks.md) at delivery size.
