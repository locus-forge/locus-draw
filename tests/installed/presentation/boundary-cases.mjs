import assert from "node:assert/strict";

const source = {
  schemaVersion: 1,
  id: "boundary",
  title: "Dispatch",
  question: "Who receives it?",
  profile: "c4-reference-v1",
  nodes: [
    { id: "sender", label: "Sender" },
    { id: "receiver", label: "Receiver" },
  ],
  relations: [
    {
      id: "dispatch",
      from: "sender",
      to: "receiver",
      label: "sends",
      ports: { from: { side: "right" }, to: { side: "left" } },
    },
  ],
  layout: {
    mode: "explicit", routing: "orthogonal",
    positions: { sender: { x: 0, y: 0 }, receiver: { x: 700, y: 0 } },
  },
  page: { legend: false },
};
const guide = {
  title: "Dispatch",
  scope: "Declared view",
  roles: [
    {
      id: "service",
      label: "Service",
      shape: "rectangle",
      glyph: null,
      fill: "#fff",
      stroke: "#000",
      ink: "#000",
      panel: "#fff",
      roundness: { type: 3, value: 4 },
    },
  ],
  relationKeys: [
    { id: "flow", label: "Flow", stroke: "#000", arrowhead: "arrow" },
  ],
  fillLabel: "Key",
  appearance: "Declared symbols",
  claims: "Authored content",
  orderHint: "Read the arrows",
};

/** Direct JS consumers exercise every nested record family with a meaningful unsupported field. */
export function verifyNestedInputs(api) {
  const initial = api.toDrawing(source);
  const cases = [
    [
      "/nodes/0/evidence",
      (input) => {
        input.nodes[0].evidence = [];
      },
    ],
    [
      "/nodes/0/customData",
      (input) => {
        input.nodes[0].customData = { owner: "document" };
      },
    ],
    [
      "/nodes/0/technical/sources",
      (input) => {
        input.nodes[0].technical.sources = ["source.ts"];
      },
    ],
    [
      "/nodes/0/notation/schemaVersion",
      (input) => {
        input.nodes[0].notation = {
          type: "application-component",
          schemaVersion: 1,
        };
      },
    ],
    [
      "/edges/0/evidence",
      (input) => {
        input.edges[0].evidence = [];
      },
    ],
    [
      "/edges/0/notation/customData",
      (input) => {
        input.edges[0].notation = { type: "flow", customData: {} };
      },
    ],
    [
      "/layout/schemaVersion",
      (input) => {
        input.layout.schemaVersion = 1;
      },
    ],
    [
      "/layout/hints/0/evidence",
      (input) => {
        input.layout.hints = [{ row: ["sender", "receiver"], evidence: [] }];
      },
    ],
    [
      "/layout/nodeHints/sender/customData",
      (input) => {
        input.layout.nodeHints = { sender: { order: 0, customData: {} } };
      },
    ],
    [
      "/layout/positions/sender/evidence",
      (input) => {
        input.layout.positions.sender.evidence = [];
      },
    ],
    [
      "/layout/routes/dispatch/evidence",
      (input) => {
        input.layout.routes.dispatch.evidence = [];
      },
    ],
    [
      "/layout/routes/dispatch/waypoints/0/schemaVersion",
      (input) => {
        input.layout.routes.dispatch.waypoints = [
          { x: 350, y: 0, schemaVersion: 1 },
        ];
      },
    ],
    [
      "/layout/grid/evidence",
      (input) => {
        input.layout.grid = {
          cells: { sender: [0, 0], receiver: [0, 1] },
          gap: [60, 80],
          evidence: [],
        };
      },
    ],
    [
      "/layout/areas/0/notes/0/customData",
      (input) => {
        input.layout.areas = [
          {
            id: "services",
            title: "Services",
            nodeIds: ["sender", "receiver"],
            notes: [{ id: "note", text: "Declared note", customData: {} }],
          },
        ];
      },
    ],
    [
      "/layout/areas/0/schemaVersion",
      (input) => {
        input.layout.areas = [
          {
            id: "services",
            title: "Services",
            nodeIds: ["sender", "receiver"],
            schemaVersion: 1,
          },
        ];
      },
    ],
    [
      "/layout/presentation/evidence",
      (input) => {
        input.layout.presentation.evidence = [];
      },
    ],
    [
      "/layout/presentation/relations/dispatch/evidence",
      (input) => {
        input.layout.presentation.relations.dispatch.evidence = [];
      },
    ],
    [
      "/layout/presentation/relations/dispatch/labelPosition/customData",
      (input) => {
        input.layout.presentation.relations.dispatch.labelPosition = {
          at: 0.5,
          side: "above",
          gap: 8,
          customData: {},
        };
      },
    ],
    [
      "/layout/presentation/relations/dispatch/ports/customData",
      (input) => {
        input.layout.presentation.relations.dispatch.ports.customData = {};
      },
    ],
    [
      "/layout/presentation/relations/dispatch/ports/from/evidence",
      (input) => {
        input.layout.presentation.relations.dispatch.ports.from.evidence = [];
      },
    ],
    [
      "/page/schemaVersion",
      (input) => {
        input.page.schemaVersion = 1;
      },
    ],
    [
      "/page/notes/0/evidence",
      (input) => {
        input.page.notes = [
          { id: "note", text: "Note", below: "sender", evidence: [] },
        ];
      },
    ],
    [
      "/page/notes/0/groupOffset/version",
      (input) => {
        input.page.notes = [
          {
            id: "note",
            text: "Note",
            below: "sender",
            groupOffset: { dx: 0, dy: 0, version: 1 },
          },
        ];
      },
    ],
    [
      "/page/legend/evidence",
      (input) => {
        input.page.legend = { mode: "auto", evidence: [] };
      },
    ],
    [
      "/page/legend/items/0/customData",
      (input) => {
        input.page.legend = {
          mode: "declared",
          items: [
            {
              id: "service",
              label: "Service",
              sample: { node: "sender" },
              customData: {},
            },
          ],
        };
      },
    ],
    [
      "/page/legend/items/0/sample/evidence",
      (input) => {
        input.page.legend = {
          mode: "declared",
          items: [
            {
              id: "service",
              label: "Service",
              sample: { node: "sender", evidence: [] },
            },
          ],
        };
      },
    ],
    [
      "/guide/schemaVersion",
      (input) => {
        input.guide = { ...structuredClone(guide), schemaVersion: 1 };
      },
    ],
    [
      "/guide/roles/0/evidence",
      (input) => {
        input.guide = structuredClone(guide);
        input.guide.roles[0].evidence = [];
      },
    ],
    [
      "/guide/roles/0/roundness/customData",
      (input) => {
        input.guide = structuredClone(guide);
        input.guide.roles[0].roundness.customData = {};
      },
    ],
    [
      "/guide/relationKeys/0/customData",
      (input) => {
        input.guide = structuredClone(guide);
        input.guide.relationKeys[0].customData = {};
      },
    ],
    [
      "/layout/positions/a~1b~0c/evidence",
      (input) => {
        input.layout.positions["a/b~c"] = { x: 0, y: 0, evidence: [] };
      },
    ],
  ];
  for (const [path, mutate] of cases) {
    const input = structuredClone(initial);
    mutate(input);
    const before = structuredClone(input);
    assert.throws(
      () => api.buildScene(input),
      (error) =>
        error instanceof api.DrawSceneError &&
        error.diagnostics.some(
          (row) => row.code === "INVALID_DRAW_INPUT" && row.path === path,
        ),
      path,
    );
    assert.deepEqual(input, before, `${path}: rejected input mutated`);
  }
  const positive = { ...initial, guide: structuredClone(guide) },
    before = structuredClone(positive);
  api.buildScene(positive);
  assert.deepEqual(positive, before);
  return {
    nestedRefusals: cases.length,
    precisePaths: true,
    nonmutation: true,
    declaredGuideAccepted: true,
  };
}

/** Official-like defaults only; installed CLI/browser checks cover real conversion. */
function snapshot(build) {
  const elements = [];
  for (const skeleton of build.elements) {
    const { start, end, label, ...rest } = skeleton,
      points = rest.points ?? [[0, 0]];
    const element = {
      angle: 0,
      isDeleted: false,
      groupIds: [],
      boundElements: [],
      width:
        Math.max(...points.map((p) => p[0])) -
        Math.min(...points.map((p) => p[0])),
      height:
        Math.max(...points.map((p) => p[1])) -
        Math.min(...points.map((p) => p[1])),
      ...rest,
    };
    if (start) {
      element.startBinding = { elementId: start.id, focus: 0, gap: 0 };
      element.endBinding = { elementId: end.id, focus: 0, gap: 0 };
    }
    elements.push(element);
    if (label)
      elements.push({
        angle: 0,
        isDeleted: false,
        groupIds: [],
        boundElements: null,
        x: element.x,
        y: element.y,
        width: 100,
        height: 25,
        type: "text",
        containerId: element.id,
        ...label,
      });
  }
  return { elements, geometry: structuredClone(build.geometry) };
}

export function verifyActualGroups(api) {
  const input = api.toDrawing(source),
    previous = snapshot(api.buildScene(input));
  assert.equal(api.inspectPresentation(input, previous).valid, true);
  let refused = 0;
  for (const part of previous.geometry.parts.filter((part) =>
    ["node", "edge"].includes(part.kind),
  ))
    for (const groups of [
      undefined,
      [],
      ["foreign-group"],
      [part.groupId, "foreign-group"],
      null,
      "foreign-group",
      7,
      { foreign: true },
    ]) {
      const current = structuredClone(previous),
        element = current.elements.find(
          (element) => element.id === part.elementId,
        );
      if (groups === undefined) delete element.groupIds;
      else element.groupIds = groups;
      assert.deepEqual(current.geometry, previous.geometry);
      const untouched = structuredClone(current),
        checked = api.inspectPresentation(input, current);
      assert.equal(checked.valid, false, part.elementId);
      assert.equal(checked.saveGeometry, undefined);
      const result = api.reconcilePresentation(input, previous, current);
      assert.equal(result.status, "refused", part.elementId);
      assert.deepEqual(result.patches, []);
      assert.deepEqual(result.geometry, current.geometry);
      assert.deepEqual(current, untouched);
      refused++;
    }
  for (const kind of ["node", "edge"]) {
    const current = structuredClone(previous),
      group = previous.geometry.parts.find(
        (part) => part.kind === kind,
      ).groupId;
    current.elements.push({
      id: "foreign-member",
      type: "text",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      groupIds: [group],
    });
    assert.equal(api.inspectPresentation(input, current).valid, false);
    assert.equal(
      api.reconcilePresentation(input, previous, current).status,
      "refused",
    );
    refused++;
  }
  const legacy = {
    ...structuredClone(input),
    profile: "legacy",
    template: "legacy",
    guide: structuredClone(guide),
  };
  delete legacy.page;
  delete legacy.layout.presentation;
  const legacyScene = snapshot(api.buildScene(legacy));
  assert.equal(api.inspectPresentation(legacy, legacyScene).valid, true);
  assert.equal(
    api.reconcilePresentation(legacy, legacyScene, legacyScene).status,
    "unchanged",
  );
  const decision = {
    ...structuredClone(input),
    profile: "c4-2b",
    template: "c4-2b",
    layout: { ...input.layout, family: "decision" },
    guide: structuredClone(guide),
  };
  delete decision.page;
  decision.nodes = structuredClone(input.nodes);
  decision.nodes[0].kind = "decision";
  delete decision.nodes[0].technical.type;
  const decisionScene = snapshot(api.buildScene(decision));
  for (const element of decisionScene.elements)
    if (element.groupIds.includes("lm:node-group:sender"))
      element.groupIds.push("enclosing-group");
  assert.equal(
    api.inspectPresentation(decision, decisionScene).valid,
    true,
    "existing decision grouping remains supported",
  );
  assert.equal(
    api.reconcilePresentation(decision, decisionScene, decisionScene).status,
    "unchanged",
  );
  const regrouped = structuredClone(decisionScene);
  for (const element of regrouped.elements)
    if (element.groupIds.includes("enclosing-group"))
      element.groupIds.push("new-enclosing-group");
  assert.equal(
    api.inspectPresentation(decision, regrouped).valid,
    true,
    "the decision grouping contract allows a parent group",
  );
  assert.equal(
    api.reconcilePresentation(decision, decisionScene, regrouped).status,
    "refused",
    "changing groups is not a geometry-only repair",
  );
  return {
    groupRefusals: refused,
    unchangedCatalog: true,
    noPartialRepair: true,
    legacyAccepted: true,
    decisionParentGroupAccepted: true,
  };
}
