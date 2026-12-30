import assert from "node:assert/strict";

function fixture(api) {
  const input = api.toDrawing({schemaVersion: 1, id: "references", title: "References", question: "What is connected?",
    profile: "c4-reference-v1", nodes: [{id: "a", label: "A"}, {id: "b", label: "B"}],
    relations: [{id: "e", from: "a", to: "b", label: "uses", ports: {from: {side: "right"}, to: {side: "left"}}}],
    layout: {mode: "explicit", routing: "orthogonal", positions: {a: {x: 0, y: 0}, b: {x: 700, y: 0}}}, page: {legend: false}});
  input.layout.areas = [{id: "area", title: "Area", nodeIds: ["a", "b"], notes: [{id: "note", text: "Area note"}]}];
  input.page.notes = [{id: "note", text: "Page note", below: "a", area: "area"}];
  input.page.legend = {mode: "declared", items: [{id: "key", label: "Node", sample: {node: "a"}}]};
  input.guide = {title: "Key", scope: "", fillLabel: "", appearance: "", claims: "", orderHint: "",
    roles: [{id: "key", label: "Role", shape: "rectangle", fill: "#fff", stroke: "#000", ink: "#000", panel: "#fff"}],
    relationKeys: [{id: "key", label: "Relation", stroke: "#000", arrowhead: "arrow"}]};
  return input;
}
const access = (input, path) => path.split("/").slice(1).reduce((value, key) => value[key], input);

/** All checks run through the public builder, across active and retained catalogs. */
export function verifyVisualReferences(api, runtime) {
  const base = fixture(api), outcomes = [], options = {runtime};
  function refuse(name, path, edit) {
    const input = structuredClone(base); edit(input); const unchanged = structuredClone(input);
    assert.throws(() => api.buildScene(input, options), error => {
      assert.ok(error instanceof api.DrawSceneError, `${name}: ${error.stack}`);
      assert.ok(error.diagnostics.some(d => d.code === "INVALID_DRAW_INPUT" && d.path === path), `${name}: ${JSON.stringify(error.diagnostics)}`);
      return true;
    });
    assert.deepEqual(input, unchanged, name);
    outcomes.push({name, path, result: "boundary-refused"});
  }
  function admit(name, edit = () => {}) {
    const input = structuredClone(base); edit(input); const unchanged = structuredClone(input);
    const build = api.buildScene(input, options);
    assert.ok(build.elements.length);
    assert.equal(new Set(build.elements.map(e => e.id)).size, build.elements.length, name + ": duplicate element IDs");
    for (const element of build.elements) {
      assert.ok(Number.isFinite(element.x) && Number.isFinite(element.y), name + ": nonfinite origin");
      for (const key of ["width", "height"]) if (element[key] !== undefined) assert.ok(Number.isFinite(element[key]), name + ": nonfinite extent");
    }
    assert.deepEqual(input, unchanged, name);
    outcomes.push({name, result: "accepted"});
    return build;
  }
  const grid = input => {
    input.layout.mode = "grid";
    input.layout.grid = {cells: {a: [0, 0], b: [0, 1]}, gap: [48, 64]};
    delete input.layout.positions; delete input.layout.routes;
  };
  admit("distinct identity namespaces share spelling");
  for (const end of ["from", "to"]) refuse(`unknown ${end}`, `/edges/0/${end}`, i => {i.edges[0][end] = "ghost";});
  for (const family of ["semantic", "component", "sequence", "decision"]) {
    for (const [key, item] of [["nodeHints", {order: 0}], ["positions", {x: 0, y: 0}], ["routes", {sourceSide: "right", targetSide: "left"}]])
      refuse(`${family} unknown ${key}`, `/layout/${key}/ghost~1~0`, i => {
        i.layout.family = family; i.layout[key] ??= {}; i.layout[key]["ghost/~"] = item;
      });
    refuse(`${family} unknown grid node`, "/layout/grid/cells/ghost", i => {grid(i); i.layout.family = family; i.layout.grid.cells.ghost = [1, 0];});
  }
  for (const [key, item] of [["nodeSizes", "wide"], ["relations", {display: true, line: "solid", colour: "default"}]])
    refuse(`unknown ${key}`, `/layout/presentation/${key}/ghost`, i => {i.layout.presentation[key].ghost = item;});
  for (const profile of ["c4-reference-v1", "editorial-v1", "e2"])
    refuse(`${profile} unknown accent`, "/layout/presentation/accent", i => {i.profile = profile; i.layout.presentation.accent = "ghost";});
  for (const key of ["row", "column", "lane"]) {
    refuse(`${key} unknown member`, `/layout/hints/0/${key}/1`, i => {i.layout.hints = [{[key]: ["a", "ghost"]}];});
    refuse(`${key} repeated member`, `/layout/hints/0/${key}/1`, i => {i.layout.hints = [{[key]: ["a", "a"]}];});
  }
  for (const key of ["place", "below", "rightOf"]) {
    refuse(`${key} unknown subject`, "/layout/hints/0/node", i => {i.layout.hints = [{node: "ghost", [key]: key === "place" ? "top" : "b"}];});
    if (key !== "place") refuse(`${key} unknown target`, `/layout/hints/0/${key}`, i => {i.layout.hints = [{node: "a", [key]: "ghost"}];});
  }
  for (const key of ["below", "area"]) {
    refuse(`note unknown ${key}`, `/page/notes/0/${key}`, i => {i.page.notes[0][key] = "ghost";});
    refuse(`note empty ${key}`, `/page/notes/0/${key}`, i => {i.page.notes[0][key] = "";});
    refuse(`grid precedence cannot hide unknown ${key}`, `/page/notes/0/${key}`, i => {grid(i); i.page.notes[0].cell = [1, 0, 2]; i.page.notes[0][key] = "ghost";});
  }
  for (const key of ["node", "relation", "area"]) {
    refuse(`legend unknown ${key}`, `/page/legend/items/0/sample/${key}`, i => {i.page.legend.items[0].sample = {[key]: "ghost"};});
    refuse(`legend empty ${key}`, `/page/legend/items/0/sample/${key}`, i => {i.page.legend.items[0].sample = {[key]: ""};});
  }
  refuse("legend missing area namespace", "/page/legend/items/0/sample/area", i => {delete i.layout.areas; i.page.notes = []; i.page.legend.items[0].sample = {area: "area"};});
  refuse("note missing area namespace", "/page/notes/0/area", i => {delete i.layout.areas;});
  refuse("unknown area member", "/layout/areas/0/nodeIds/1", i => {i.layout.areas[0].nodeIds = ["a", "ghost"];});
  refuse("repeated area member", "/layout/areas/0/nodeIds/1", i => {i.layout.areas[0].nodeIds = ["a", "a"];});
  refuse("unknown area parent", "/layout/areas/0/parentId", i => {i.layout.areas[0].parentId = "ghost";});
  refuse("self area parent", "/layout/areas/0/parentId", i => {i.layout.areas[0].parentId = "area";});
  refuse("cyclic area parent", "/layout/areas/1/parentId", i => {i.layout.areas[0].parentId = "parent"; i.layout.areas.push({id: "parent", title: "Parent", nodeIds: [], parentId: "area"});});
  refuse("empty area leaf", "/layout/areas/0/nodeIds", i => {i.layout.areas[0].nodeIds = [];});
  const namespaces = ["/nodes", "/edges", "/layout/areas", "/page/notes", "/layout/areas/0/notes", "/page/legend/items", "/guide/roles", "/guide/relationKeys"];
  for (const path of namespaces) {
    const length = access(base, path).length;
    refuse(`duplicate ${path}`, `${path}/${length}/id`, i => {const items = access(i, path); items.push(structuredClone(items[0]));});
    refuse(`empty ${path} identity`, `${path}/0/id`, i => {access(i, path)[0].id = "";});
    refuse(`unpaired surrogate ${path} identity`, `${path}/0/id`, i => {
      const items = access(i, path); items[0].id = "\ud800";
      // Keep endpoints valid so the identity encoder is the tested boundary.
      if (path === "/nodes") i.edges[0].from = items[0].id;
    });
  }
  refuse("unpaired surrogate drawing identity", "/id", i => {i.id = "\udfff";});
  refuse("missing grid", "/layout/grid", i => {i.layout.mode = "grid";});
  refuse("missing node grid cell", "/layout/grid/cells/b", i => {grid(i); delete i.layout.grid.cells.b;});
  refuse("note cell without grid", "/page/notes/0/cell", i => {i.page.notes[0].cell = [0, 0];});
  refuse("note cell with inactive grid", "/page/notes/0/cell", i => {grid(i); i.layout.mode = "explicit"; i.page.notes[0].cell = [0, 0];});
  refuse("note nonexistent grid column", "/page/notes/0/cell/1", i => {grid(i); i.page.notes[0].cell = [1, 2];});
  refuse("note span exceeds grid columns", "/page/notes/0/cell/2", i => {grid(i); i.page.notes[0].cell = [1, 1, 2];});
  admit("valid grid note extends rows outside source quota", i => {grid(i); i.layout.grid.gap = [241, 1]; i.page.notes[0].cell = [64, 0, 2];});
  admit("valid sparse grid columns", i => {grid(i); i.layout.grid.cells.b = [0, 64]; i.page.notes[0].cell = [1, 0, 65];});
  admit("valid note on last column with implicit one-column span", i => {grid(i); i.page.notes[0].cell = [2, 1];});
  admit("partial visual catalogs", i => {i.layout.nodeHints = {a: {order: 0}}; delete i.layout.positions.b; delete i.layout.routes.e; delete i.layout.presentation.nodeSizes.b; delete i.layout.presentation.relations.e;});
  admit("editorial accent targets real node", i => {i.profile = "editorial-v1"; i.layout.presentation.accent = "a";});
  admit("nested area parent with no own nodes", i => {i.layout.areas[0].parentId = "parent"; i.layout.areas.push({id: "parent", title: "Parent", nodeIds: []});});
  admit("shared membership across areas", i => {i.layout.areas.push({id: "other", title: "Other", nodeIds: ["a"]});});
  admit("same note ID in two areas", i => {i.layout.areas = [{id: "area", title: "A", nodeIds: ["a"], notes: [{id: "note", text: "A"}]}, {id: "other", title: "B", nodeIds: ["b"], notes: [{id: "note", text: "B"}]}];});
  admit("same area and node ID", i => {i.layout.areas[0].id = "a"; i.page.notes[0].area = "a";});
  admit("same edge and node ID", i => {i.edges[0].id = "a"; i.layout.routes.a = i.layout.routes.e; delete i.layout.routes.e; i.layout.presentation.relations.a = i.layout.presentation.relations.e; delete i.layout.presentation.relations.e;});
  admit("all declared legend reference kinds", i => {i.page.legend.items.push({id: "edge", label: "Edge", sample: {relation: "e"}}, {id: "area", label: "Area", sample: {area: "area"}});});
  admit("URI characters and Unicode in all identity namespaces", i => {
    i.id = "view-Δ/~🙂";
    i.nodes[0].id = "node-β/~🙂"; i.edges[0].from = i.nodes[0].id;
    i.layout.positions[i.nodes[0].id] = i.layout.positions.a; delete i.layout.positions.a;
    i.layout.presentation.nodeSizes[i.nodes[0].id] = "normal"; delete i.layout.presentation.nodeSizes.a;
    i.layout.areas[0].nodeIds[0] = i.nodes[0].id; i.page.notes[0].below = i.nodes[0].id;
    i.page.legend.items[0].sample.node = i.nodes[0].id;
    i.guide.roles[0].id = i.guide.relationKeys[0].id = i.page.notes[0].id = "item/~🙂";
  });
  admit("valid relation cycle remains renderable", i => {
    i.layout.family = "component";
    i.edges.push({...i.edges[0], id: "back", from: "b", to: "a"});
  });
  const constrained = structuredClone(base);
  constrained.layout.hints = [{node: "a", place: "top"}, {node: "a", place: "bottom"}];
  const unchanged = structuredClone(constrained);
  assert.throws(() => api.buildScene(constrained, options), error => {
    assert.equal(error.name, "AutoLayoutError");
    assert.ok(error.diagnostics.some(d => d.code === "HINT_CONFLICT"));
    assert.ok(error.diagnostics.every(d => d.code !== "INVALID_DRAW_INPUT"));
    return true;
  });
  assert.deepEqual(constrained, unchanged);
  outcomes.push({name: "known conflicting constraints stay at engine", result: "engine-refused"});
  return {visualReferences: {negative: outcomes.filter(x => x.result === "boundary-refused").length,
    positive: outcomes.filter(x => x.result === "accepted").length, engineControls: 1, nonmutation: true, outcomes}};
}
