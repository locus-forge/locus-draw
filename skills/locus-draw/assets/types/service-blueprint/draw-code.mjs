import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Booking · service blueprint", { size: 25, color: "#19324b", family: 2 });

const rows = [
  ["Layer", "Request", "Confirm"],
  ["Customer", "Choose visit", "Read confirmation"],
  ["Frontstage", "Submit booking", "Show reference"],
  ["LINE OF VISIBILITY", "", ""],
  ["Backstage", "Reserve seat", "Create reference"],
  ["Support", "Check availability", "Send receipt"],
];

const cells = rows.map((row, i) =>
  row.map((value, j) => {
    const x = j * 226;
    const y = 60 + i * 74;
    const fill = i === 0 ? "#d9e9f9" : i === 3 ? "#dfebf7" : i % 2 ? "#f1f5f9" : "#ffffff";
    const tile = scene.rect(x, y, 224, 72, { backgroundColor: fill, color: "#b0c2d2", roughness: 0, roundness: null, strokeWidth: 1 });
    const text = scene.text(x + 10, y + (value.includes("\n") ? 14 : 25), value, {
      family: 2, size: 17, width: 204, align: "center", color: "#183650",
    });
    return scene.group([tile, text]).withBindingTarget(tile);
  })
);

layout.connect(scene, cells[4][2], cells[2][2], { from: "right", to: "right", bindings: true }).roughness = 0;
scene.text(736, 304, "reference", { family: 2, size: 16 });

scene.write(process.argv[2] ?? "draw-code.excalidraw");
