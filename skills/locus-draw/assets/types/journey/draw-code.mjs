import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Booking a visit · customer journey", { size: 25, color: "#19324b", family: 2 });

const rows = [
  ["Stage", "Discover", "Reserve", "Arrive"],
  ["Action", "Compare visits", "Enter details", "Find desk"],
  ["Experience", "Curious", "Unsure about fee", "Reassured"],
  ["Customer says", "A short visit suits me", "Is this the full price?", "I found my booking"],
];

rows.forEach((row, i) => {
  row.forEach((value, j) => {
    const x = j * 226;
    const y = 60 + i * 74;
    const fill = i === 0 ? "#d9e9f9" : i % 2 ? "#f1f5f9" : "#ffffff";
    const tile = scene.rect(x, y, 224, 72, { backgroundColor: fill, color: "#b0c2d2", roughness: 0, roundness: null, strokeWidth: 1 });
    const text = scene.text(x + 10, y + (value.includes("\n") ? 14 : 25), value, {
      family: 2, size: 17, width: 204, align: "center", color: "#183650",
    });
    scene.group([tile, text]);
  });
});

scene.write(process.argv[2] ?? "draw-code.excalidraw");
