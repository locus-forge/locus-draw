import { buildDiagramSpec } from "@locus-forge/locus-draw";

const orderedStages = [
  { id: "receive", lane: "intake", title: "Receive" },
  { id: "register", lane: "intake", title: "Register" },
  { id: "diagnose", lane: "repair-team", title: "Diagnose" },
  { id: "repair", lane: "repair-team", title: "Repair" },
  { id: "inspect", lane: "quality", title: "Inspect", type: "decision" },
  { id: "pack", lane: "repair-team", title: "Pack" },
  { id: "release", lane: "quality", title: "Release" },
];

const spec = {
  template: "flow.band",
  title: "Return repair",
  legend: "none",
  layout: { maxBandWidth: 2500 },
  lanes: [
    { id: "intake", label: "Intake" },
    { id: "repair-team", label: "Repair" },
    { id: "quality", label: "Quality" },
  ],
  stages: orderedStages.map(({ id }, index) => ({ id: `stage-${id}`, label: String(index + 1) })),
  nodes: orderedStages.map(({ id, lane, title, type = "step" }) => ({
    id, lane, title, type, stage: `stage-${id}`,
  })),
  edges: [
    { id: "receive-register", from: "receive", to: "register" },
    { id: "register-diagnose", from: "register", to: "diagnose", label: "Return ticket" },
    { id: "diagnose-repair", from: "diagnose", to: "repair" },
    { id: "repair-inspect", from: "repair", to: "inspect" },
    { id: "inspect-pack", from: "inspect", to: "pack", label: "Pass" },
    { id: "pack-release", from: "pack", to: "release" },
    { id: "inspect-diagnose", from: "inspect", to: "diagnose", kind: "feedback", label: "Inspection fails" },
  ],
};

const result = buildDiagramSpec(spec, { seed: 610 });
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics, null, 2));
for (const diagnostic of result.diagnostics) console.warn(JSON.stringify(diagnostic));
result.scene.write(process.argv[2] ?? "draw-code.excalidraw");
