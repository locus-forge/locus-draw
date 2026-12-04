import assert from "node:assert/strict";

const guide = {
  title: "Reading key", scope: "", fillLabel: "", appearance: "", claims: "", orderHint: "",
  roles: [{id: "sample", label: "Sample", shape: "rectangle", glyph: null,
    body: "rectangle", fill: "#fff", stroke: "#000", ink: "#000", panel: "#fff",
    roundness: {type: 3, value: 4}}],
  relationKeys: [{id: "relation", label: "Relation", stroke: "#000", arrowhead: "arrow",
    startArrowhead: null, strokeStyle: "solid"}],
};
function fixture(api) {
  const input = api.toDrawing({schemaVersion: 1, id: "admission", title: "Admission", question: "What draws?",
    profile: "c4-reference-v1", nodes: [{id: "a", label: "A"}, {id: "b", label: "B"}],
    relations: [{id: "e", from: "a", to: "b", label: "uses", ports: {from: {side: "right"}, to: {side: "left"}}}],
    layout: {mode: "explicit", routing: "orthogonal", positions: {a: {x: 0, y: 0}, b: {x: 700, y: 0}}}, page: {legend: false}});
  Object.assign(input.nodes[0], {notation: {type: "caller-vocabulary"}, invalidRole: false});
  Object.assign(input.nodes[0].technical, {external: false, technology: "", language: "en", tag: ""});
  Object.assign(input.edges[0], {notation: {type: "caller-vocabulary", mode: "caller-mode", owner: "a"}, order: 0, technology: "", condition: ""});
  Object.assign(input.layout, {direction: "LR", hints: [{row: ["a", "b"]}], nodeHints: {a: {lane: 0, order: 0, rank: 0}},
    grid: {cells: {a: [0, 0], b: [0, 1]}, gap: [48, 64]},
    areas: [{id: "area", title: "Area", nodeIds: ["a", "b"], style: "dashed", subtitle: "", notes: [{id: "copy", text: "Copy"}]}]});
  input.layout.routes.e.waypoints = [{x: 350, y: 0}];
  input.layout.presentation.accent = "a";
  input.layout.presentation.relations.e.labelPosition = {at: 0.5, side: "above", gap: 8};
  Object.assign(input.page, {eyebrow: "", footer: "", notes: [{id: "note", text: "Note", below: "a", tone: "normal", groupOffset: {dx: 0, dy: 0}}],
    legend: {mode: "declared", title: "Key", position: "bottom", items: [{id: "key", label: "Node", sample: {node: "a"}}]}});
  input.guide = structuredClone(guide);
  return input;
}
const parts = path => path.split("/").slice(1).map(p => p.replace(/~1/g, "/").replace(/~0/g, "~"));
function set(root, path, value, remove = false) {
  const keys = parts(path), key = keys.pop();
  const parent = keys.reduce((v, key) => v[key], root);
  if (remove) delete parent[key]; else parent[key] = value;
}

/** Shared direct/installed tests use the public builder, never the private validator. */
export function verifyInputContract(api) {
  const base = fixture(api), counts = {required: 0, types: 0, choices: 0, ranges: 0, unions: 0, positive: 0};
  function refuse(path, mutate, category) {
    const input = structuredClone(base); mutate(input);
    const unchanged = structuredClone(input);
    assert.throws(() => api.buildScene(input), error => {
      assert.ok(error instanceof api.DrawSceneError, `${path}: ${error.stack}`);
      assert.ok(error.diagnostics.some(d => d.code === "INVALID_DRAW_INPUT" && d.path === path), `${path}: ${JSON.stringify(error.diagnostics)}`);
      return true;
    });
    assert.deepEqual(input, unchanged, path);
    counts[category]++;
  }
  function admit(mutate = () => {}, options) {
    const input = structuredClone(base); mutate(input);
    const unchanged = structuredClone(input), build = api.buildScene(input, options);
    assert.ok(build.elements.length); assert.deepEqual(input, unchanged);
    counts.positive++;
    return build;
  }
  admit();
  admit(i => Object.assign(i.guide.roles[0], {body: "document", strokeStyle: "dashed", strokeWidth: 1.7}));
  refuse("/guide/roles/0/strokeStyle", i => {i.guide.roles[0].strokeStyle = "double";}, "choices");
  for (const path of ["/guide/roles/0/strokeWidth", "/guide/relationKeys/0/strokeWidth"]) {
    for (const invalid of [0, -1, 8.01, NaN, Infinity, "1.7"]) refuse(path, i => set(i, path, invalid), "ranges");
    admit(i => set(i, path, 8));
  }
  admit(i => { delete i.layout.grid.gap; });
  // Independent inventory of every required record field, including optional records when present.
  const records = [
    ["", "id title profile nodes edges layout"],
    ["/nodes/0", "id label kind status technical"], ["/nodes/0/notation", "type"],
    ["/edges/0", "id from to label kind status displayText authoredText"], ["/edges/0/notation", "type"],
    ["/layout", "family"], ["/layout/positions/a", "x y"],
    ["/layout/routes/e", "sourceSide targetSide"], ["/layout/routes/e/waypoints/0", "x y"],
    ["/layout/grid", "cells"], ["/layout/areas/0", "id title nodeIds"], ["/layout/areas/0/notes/0", "id text"],
    ["/layout/presentation", "nodeSizes relations routing"], ["/layout/presentation/relations/e", "display line colour"],
    ["/layout/presentation/relations/e/labelPosition", "at side gap"],
    ["/layout/presentation/relations/e/ports/from", "side at"], ["/layout/presentation/relations/e/ports/to", "side at"],
    ["/page", "title notes"], ["/page/notes/0", "id text"], ["/page/notes/0/groupOffset", "dx dy"],
    ["/page/legend", "mode items"], ["/page/legend/items/0", "id label sample"],
    ["/guide", "title scope roles relationKeys fillLabel appearance claims orderHint"],
    ["/guide/roles/0", "id label shape fill stroke ink panel"], ["/guide/roles/0/roundness", "type"],
    ["/guide/relationKeys/0", "id label stroke arrowhead"],
  ];
  for (const [parent, keys] of records) for (const key of keys.split(" ")) {
    const path = `${parent}/${key}`;
    refuse(path, i => set(i, path, undefined, true), "required");
    refuse(path, i => set(i, path, undefined), "required");
  }
  // Every populated leaf and container is checked with an incompatible type.
  function wrongTypes(value, path = "") {
    if (path) {
      const wrong = typeof value === "string" ? 7 : typeof value === "number" ? "7" : typeof value === "boolean" ? "true" : 7;
      refuse(path, i => set(i, path, wrong), "types");
      if (value !== null && !["/page/legend", "/guide/roles/0/roundness", "/guide/relationKeys/0/arrowhead", "/guide/relationKeys/0/startArrowhead", "/guide/roles/0/glyph"].includes(path))
        refuse(path, i => set(i, path, null), "types");
    }
    if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) wrongTypes(item, `${path}/${key}`);
  }
  // Array entries for hint/sample union errors report the union or field itself.
  wrongTypes(base);
  const choices = [
    ["/profile", ["mystery"]], ["/template", ["mystery", null]],
    ["/nodes/0/status", ["retired"]], ["/edges/0/status", ["retired"]],
    ["/layout/family", ["mystery"]], ["/layout/mode", ["mystery"]], ["/layout/direction", ["SIDEWAYS"]],
    ["/layout/routes/e/sourceSide", ["above"]], ["/layout/routes/e/targetSide", ["below"]],
    ["/layout/areas/0/style", ["mystery"]], ["/layout/presentation/nodeSizes/a", ["large"]],
    ["/layout/presentation/routing", ["spline"]], ["/layout/presentation/relations/e/line", ["double"]],
    ["/layout/presentation/relations/e/colour", ["#ff0000"]], ["/layout/presentation/relations/e/labelPosition/side", ["top"]],
    ["/layout/presentation/relations/e/ports/from/side", ["above"]], ["/layout/presentation/relations/e/ports/to/side", ["below"]],
    ["/page/notes/0/tone", ["urgent"]], ["/page/legend/mode", ["mystery"]], ["/page/legend/position", ["top"]],
    ["/guide/roles/0/shape", ["image"]], ["/guide/roles/0/glyph", ["mystery"]], ["/guide/roles/0/body", ["mystery"]],
    ["/guide/roles/0/roundness/type", [0, 4, 1.5]], ["/guide/relationKeys/0/arrowhead", ["mystery"]],
    ["/guide/relationKeys/0/startArrowhead", ["mystery"]], ["/guide/relationKeys/0/strokeStyle", ["double"]],
  ];
  for (const [path, values] of choices) for (const value of values) refuse(path, i => set(i, path, value), "choices");
  const numeric = ["/edges/0/order", "/layout/nodeHints/a/lane", "/layout/nodeHints/a/order", "/layout/nodeHints/a/rank",
    "/layout/positions/a/x", "/layout/positions/a/y", "/layout/routes/e/waypoints/0/x", "/layout/routes/e/waypoints/0/y",
    "/page/notes/0/groupOffset/dx", "/page/notes/0/groupOffset/dy", "/guide/roles/0/roundness/value"];
  for (const path of numeric) for (const value of [NaN, Infinity, -Infinity]) refuse(path, i => set(i, path, value), "ranges");
  for (const [path, min, max] of [["/layout/presentation/relations/e/labelPosition/at", .1, .9],
    ["/layout/presentation/relations/e/labelPosition/gap", 8, 24],
    ["/layout/presentation/relations/e/ports/from/at", .1, .9], ["/layout/presentation/relations/e/ports/to/at", .1, .9]]) {
    for (const value of [NaN, Infinity, -Infinity, min - .001, max + .001]) refuse(path, i => set(i, path, value), "ranges");
    for (const value of [min, max]) admit(i => set(i, path, value));
  }
  for (const [path, invalid] of [["/layout/grid/cells/a/0", [-1, .5, Number.MAX_SAFE_INTEGER + 1]],
    ["/layout/grid/cells/a/1", [-1, .5]], ["/layout/grid/gap/0", [0, -1]], ["/layout/grid/gap/1", [0, -1]]])
    for (const value of [...invalid, NaN, Infinity]) refuse(path, i => set(i, path, value), "ranges");
  for (const value of [[], [1], [1, 2, 3], null]) refuse("/layout/grid/cells/a", i => {i.layout.grid.cells.a = value;}, "ranges");
  for (const value of [[], [1], [1, 2, 3], null]) refuse("/layout/grid/gap", i => {i.layout.grid.gap = value;}, "ranges");
  for (const [value, path] of [[[0, 0, 0], "/page/notes/0/cell/2"], [[-1, 0], "/page/notes/0/cell/0"], [[0, .5], "/page/notes/0/cell/1"], [[0, 0, Infinity], "/page/notes/0/cell/2"], [[0], "/page/notes/0/cell"]])
    refuse(path, i => {i.page.notes[0].cell = value;}, "ranges");
  for (const [value, path] of [[{}, "/layout/hints/0"], [{row: ["a", "b"], column: ["a", "b"]}, "/layout/hints/0"],
    [{place: "top"}, "/layout/hints/0/node"], [{node: "a", place: "above"}, "/layout/hints/0/place"],
    [{row: ["a", "b"], node: "a"}, "/layout/hints/0/node"]]) refuse(path, i => {i.layout.hints = [value];}, "unions");
  refuse("/page/legend/items", i => {i.page.legend.mode = "auto";}, "unions");
  for (const sample of [{}, {node: "a", relation: "e"}]) refuse("/page/legend/items/0/sample", i => {i.page.legend.items[0].sample = sample;}, "unions");
  refuse("/nodes/0", i => {delete i.nodes[0];}, "types");
  refuse("/layout/grid/cells/a/0", i => {delete i.layout.grid.cells.a[0];}, "types");
  refuse("/nodes/0/id", i => {i.nodes[0].id = "";}, "unions");
  refuse("/edges/0/id", i => {i.edges[0].id = "";}, "unions");
  refuse("/layout/positions/a~1~0/x", i => {i.layout.positions["a/~"] = {y: 0};}, "required");
  // Open strings and optional absence stay open; empty prepared relation text is intentional.
  admit(i => {i.nodes[0].kind = "caller-kind"; i.edges[0].kind = "caller-kind"; i.edges[0].displayText = ""; i.edges[0].authoredText = "";});
  admit(i => {delete i.page; delete i.guide; delete i.layout.presentation; delete i.layout.mode; delete i.layout.direction;
    delete i.nodes[0].notation; delete i.edges[0].notation; i.nodes[0].technical = {};});
  admit(i => {i.page.notes = []; i.page.legend = {mode: "auto"}; i.layout.presentation = {nodeSizes: {}, relations: {}, routing: "orthogonal"};});
  admit(i => {i.nodes[0].technical = {responsibility: undefined}; i.guide.roles[0].body = undefined; i.page.legend = false;});
  admit(i => {i.layout.positions.a = {x: -100001, y: 100001}; i.layout.positions.b = {x: -99000, y: 100001}; delete i.layout.routes.e.waypoints;});
  // All supported selector values, including those absent from the Map projection corpus.
  for (const status of ["current", "proposed", "unknown"]) admit(i => {i.nodes[0].status = status; i.edges[0].status = status;});
  for (const line of ["solid", "dashed", "dotted"]) admit(i => {i.layout.presentation.relations.e.line = line;});
  for (const colour of ["default", "api", "accent", "muted"]) admit(i => {i.layout.presentation.relations.e.colour = colour;});
  for (const style of ["dashed", "tinted", "outline"]) admit(i => {i.layout.areas[0].style = style;});
  for (const side of ["above", "below", "left", "right"]) admit(i => {i.layout.presentation.relations.e.labelPosition.side = side;});
  for (const sample of [{node: "a"}, {relation: "e"}, {area: "area"}]) admit(i => {i.page.legend.items[0].sample = sample;});
  const arrows = [null, "arrow", "bar", "dot", "circle", "circle_outline", "triangle", "triangle_outline", "diamond", "diamond_outline", "crowfoot_one", "crowfoot_many", "crowfoot_one_or_many"];
  for (const arrowhead of arrows) admit(i => {i.profile = "e2"; i.guide.relationKeys[0].arrowhead = arrowhead; i.guide.relationKeys[0].startArrowhead = arrowhead;});
  for (const glyph of [null, "person", "software-system", "container", "component", "data-store", "artifact", "decision", "application-process", "application-component", "data-object"])
    admit(i => {i.profile = "e2"; i.guide.roles[0].glyph = glyph;});
  for (const shape of ["rectangle", "diamond", "ellipse"]) admit(i => {i.profile = "e2"; i.guide.roles[0].shape = shape;});
  for (const body of ["rectangle", "hexagon", "cylinder"]) admit(i => {i.profile = "e2"; i.guide.roles[0].body = body;});
  for (const roundness of [null, {type: 1}, {type: 2, value: 0}, {type: 3, value: 12}]) admit(i => {i.profile = "e2"; i.guide.roles[0].roundness = roundness;});
  admit(i => {i.profile = "e2"; delete i.guide.roles[0].glyph; delete i.guide.roles[0].body; delete i.guide.roles[0].roundness;
    delete i.guide.relationKeys[0].startArrowhead; delete i.guide.relationKeys[0].strokeStyle;});
  for (const line of ["solid", "dashed", "dotted"]) admit(i => {i.profile = "e2"; i.guide.relationKeys[0].strokeStyle = line;});
  for (const side of ["top", "right", "bottom", "left"]) admit(i => {
    i.layout.routes.e.sourceSide = side; i.layout.routes.e.targetSide = side;
    i.layout.presentation.relations.e.ports.from.side = side; i.layout.presentation.relations.e.ports.to.side = side;
  });
  for (const value of [{row: ["a", "b"]}, {column: ["a", "b"]}, {lane: ["a", "b"]},
    {node: "a", place: "top"}, {node: "a", below: "b"}, {node: "a", rightOf: "b"}]) admit(i => {i.layout.hints = [value]; if (value.column) i.layout.positions.b = {x: 0, y: 700};});
  for (const key of ["place", "below", "rightOf"]) {
    refuse("/layout/hints/0/node", i => {i.layout.hints = [{[key]: key === "place" ? "top" : "a"}];}, "required");
    refuse(`/layout/hints/0/${key}`, i => {i.layout.hints = [{node: "a", [key]: 7}];}, "types");
  }
  for (const key of ["column", "lane"]) {
    refuse(`/layout/hints/0/${key}`, i => {i.layout.hints = [{[key]: 7}];}, "types");
    refuse(`/layout/hints/0/${key}/0`, i => {i.layout.hints = [{[key]: [7, "b"]}];}, "types");
  }
  for (const key of ["relation", "area"]) refuse(`/page/legend/items/0/sample/${key}`, i => {i.page.legend.items[0].sample = {[key]: 7};}, "types");
  for (const path of ["/layout/areas/0/parentId", "/page/notes/0/area", "/template", "/page/notes/0/cell"])
    refuse(path, i => set(i, path, 7), "types");
  for (const root of [null, [], 7]) {
    assert.throws(() => api.buildScene(root), error => error instanceof api.DrawSceneError && error.diagnostics.some(d => d.code === "INVALID_DRAW_INPUT" && d.path === "/"));
    counts.types++;
  }
  for (const value of ["normal", "wide"]) admit(i => {i.layout.presentation.nodeSizes.a = value;});
  for (const value of ["orthogonal", "rounded"]) admit(i => {i.layout.presentation.routing = value;});
  for (const value of ["normal", "aside"]) admit(i => {i.page.notes[0].tone = value;});
  for (const value of ["bottom", "bottom-right"]) admit(i => {i.page.legend.position = value;});
  admit(i => {i.guide.roles = []; i.guide.relationKeys = []; i.layout.presentation.relations.e.labelPosition = "auto";});
  for (const template of ["c4-2b", "compact-b-structure-v1", "compact-b-scenario-candidate-v1"]) {
    for (const override of [false, true]) {
      const select = i => { if (override) i.template = template; else i.profile = template; };
      for (const absent of [false, true]) refuse("/nodes/0/technical/responsibility", i => {
        select(i); set(i, "/nodes/0/technical/responsibility", undefined, absent);
      }, "required");
      admit(i => {select(i); for (const node of i.nodes) node.technical.responsibility = "";});
    }
    // A legacy override actually removes the strict card-copy prerequisite.
    admit(i => {i.profile = template; i.template = "e2"; for (const node of i.nodes) delete node.technical.responsibility;});
  }
  for (const [profile, template] of [["archimate-application-v1", undefined],
    ["archimate-application-v1", "e2"], ["e2", "archimate-application-v1"]]) {
    const select = i => {
      i.profile = profile; i.template = template;
      for (const node of i.nodes) node.notation = {type: "application-component"};
      i.edges[0].notation = {type: "flow"};
    };
    refuse("/nodes/0/notation", i => {select(i); delete i.nodes[0].notation;}, "required");
    refuse("/nodes/0/notation/type", i => {select(i); delete i.nodes[0].notation.type;}, "required");
    if (profile === "archimate-application-v1") {
      refuse("/edges/0/notation", i => {select(i); delete i.edges[0].notation;}, "required");
      refuse("/edges/0/notation/type", i => {select(i); delete i.edges[0].notation.type;}, "required");
    } else admit(i => {select(i); delete i.edges[0].notation;});
    admit(select);
    const readingInput = structuredClone(base); select(readingInput);
    const unchanged = structuredClone(readingInput);
    const legend = api.presentation.nativeLegend({...readingInput, presentationProfile: profile},
      {template: api.presentation.savedCardTemplate(template ?? profile)});
    assert.ok(legend.roles.length); assert.deepEqual(readingInput, unchanged);
    // Presence is visual admission, not a whitelist of Map's semantic vocabulary.
    admit(i => {select(i); for (const node of i.nodes) node.notation.type = ""; i.edges[0].notation.type = "caller-relation";});
  }
  return {inputContract: counts};
}

/** Actual grid consumer: prove the neutral seam does not inherit source cell/gap quotas. */
export function verifyNeutralGrid(api, runtime) {
  const input = fixture(api);
  input.layout.mode = "grid";
  input.layout.grid = {cells: {a: [64, 0], b: [64, 1]}, gap: [241, 1]};
  input.page.notes = [{id: "note", text: "Span", cell: [65, 0, 2]}];
  delete input.layout.positions; delete input.layout.routes;
  const untouched = structuredClone(input), build = api.buildScene(input, {runtime});
  assert.deepEqual(input, untouched);
  assert.equal(build.layout.grid.rows.length, 66);
  assert.deepEqual(build.layout.grid.gap, [241, 1]);
  assert.ok(build.elements.length);
  return {neutralGrid: {rows: 66, gap: [241, 1], nonmutation: true}};
}
