import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Orders · data quality and access", { size: 25, color: "#19324b", family: 2 });

function card(x, y, label, fill = "#e6f0fb", width = 204, height = 84) {
  const frame = scene.rect(x, y, width, height, {
    color: "#617f99", backgroundColor: fill, roughness: 0, strokeWidth: 1.4,
  });
  const text = scene.text(x + 8, y + (height - label.split("\n").length * 20) / 2, label, {
    width: width - 16, size: 16, family: 2, align: "center", color: "#17324b",
  });
  return scene.group([frame, text]).withBindingTarget(frame);
}

function connect(a, b, from = "right", to = "left", options = {}) {
  return layout.connect(scene, a, b, {
    from, to, path: "straight", bindings: true, color: "#446780", ...options,
  });
}

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const bronze = card(0, 78, "Bronze\nRaw events\nIngest team only", "#fae6d3");
const silver = card(366, 78, "Silver\nValidated orders\nData engineers", "#e4eaf2");
const gold = card(732, 78, "Gold\nDaily sales\nReporting readers", "#ffefb7");

connect(bronze, silver);
connect(silver, gold);
note(244, 92, "schema valid");
note(593, 92, "reconciled totals");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
