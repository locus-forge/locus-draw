// Purpose: Show which Scene method to call and when image export can fall back.
// Output: An interactive Locus Map workflow and a PNG.
// Composition: Follow the browser export down the middle and alternatives on either side.
const scene = "src/authoring/scene.ts";
const renderer = "src/standalone/node/exportDrawing.ts";
const browser = "src/standalone/browser/exportDrawingBrowser.ts";
const raster = "src/standalone/node/staticExport.ts";
const booking = "docs/system-design/source-to-scene/resources/maps/booking.mjs";

const cells = {};
function card(id, row, column, label, body, details, ...sources) {
  cells[id] = [row, column];
  return { id, label, kind: "component", body, details, sources };
}
const nodes = [
  card("compose", 0, 1, "Choose the output", "The reader needs a PNG and\nan editable booking diagram.",
    "The example keeps the booking form and API as separate objects. Each can move independently.", booking + ":1-18"),
  card("script", 1, 1, "Compose a JavaScript scene", "Create the two cards and\nbind the request arrow.",
    "A bound arrow records the two target IDs. Make sure the connection survives a move.", booking + ":6-21"),
  card("write", 1, 0, "Save the editable scene", "Write Excalidraw JSON directly.",
    "scene.write(path) serializes the scene. It does not start a renderer.", scene + ":499-519"),
  card("html", 1, 2, "Create an HTML viewer", "Embed the diagram as SVG\nin a self-contained file.",
    "scene.writeHtml(path) returns the render result and writes the HTML document.", scene + ":486-496"),
  card("select", 2, 1, "Select an image renderer", "Take a scene snapshot.\nTry Chromium in auto mode.",
    "The script may require Chromium, request resvg or let Draw select the renderer. An explicit browser path prevents fallback.", scene + ":520-531", renderer + ":14-34"),
  card("refuse", 2, 0, "Report a startup error", "The requested browser could\nnot start. Publish no files.",
    "A required browser or a configured executable is a constraint. The error reaches the caller.", renderer + ":20-26"),
  card("fallback", 2, 2, "Use the static fallback", "No browser path was set.\nDiscovery or startup failed.",
    "Only automatic mode can switch after a browser availability or launch failure. A failed launch adds a warning.", renderer + ":24-35"),
  card("browser", 3, 1, "Render with Chromium", "Restore with Excalidraw.\nVerify the arrow bindings.",
    "The export client checks identities, measures text and verifies both ends of bound arrows after restore.", browser + ":46-88"),
  card("static", 3, 2, "Render with resvg", "Rasterize SVG in Node.js.\nSkip Excalidraw restore.",
    "The static renderer supports a limited set of fonts and images. Check the diagnostics before delivery.", raster + ":76-97"),
  card("error", 3, 0, "Report a rendering error", "Stop after a failed render.\nLeave the output untouched.",
    "For example, a lost binding prevents publication. Draw does not retry a failed render with another renderer.", browser + ":75-81", renderer + ":22-27"),
  card("save", 4, 1, "Check and deliver both files", "Inspect scene.png and move a\ncard in scene.excalidraw.",
    "Draw writes the scene, PNG and diagnostics together in a new directory. The svg option adds scene.svg. Check the renderer and officialRestore fields.", renderer + ":38-48"),
];

function link(from, to, label, ports) {
  return { id: from + "-" + to, from, to, label, ...(ports && { ports }) };
}
const relations = [
  link("compose", "script", "booking request"),
  link("script", "write", "scene.write"),
  link("script", "html", "scene.writeHtml"),
  link("script", "select", "scene.export"),
  link("select", "refuse", "required browser\nunavailable"),
  link("select", "fallback", "auto fallback"),
  link("select", "browser", "browser starts"),
  link("select", "static", "explicit resvg", { from: { side: "bottom", at: 0.86 }, to: { side: "left", at: 0.5 } }),
  link("fallback", "static", "supported scene"),
  link("browser", "error", "restore or\nrender fails"),
  link("browser", "save", "checks pass"),
  link("static", "save", "static export", { from: { side: "bottom", at: 0.5 }, to: { side: "right", at: 0.5 } }),
];

export default {
  schemaVersion: 1, id: "scene", title: "One Scene, three ways to share it", language: "en",
  question: "How does a JavaScript drawing become an editable file, a viewer or an image?",
  profile: "editorial-v5", accent: "compose", nodes, relations,
  mainPath: ["compose", "script", "select", "browser", "save"],
  layout: { mode: "grid", cells, gap: [180, 72] },
  page: { legend: false, footer: "The image export includes diagnostics.json and an optional SVG." },
};
