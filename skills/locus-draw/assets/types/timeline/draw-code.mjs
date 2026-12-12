import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Pilot milestones · March 2026", { size: 25, color: "#19324b", family: 2 });

const dates = [[3, "Pilot opens"], [3, "Support starts"], [10, "Review"]];
const x = day => 70 + (day - 2) * 82;
scene.line([[x(2), 140], [x(10), 140]], { roughness: 0, color: "#68829b" });

for (let day = 2; day <= 10; day++) {
  scene.text(x(day) + 8, 156, String(day), { family: 2, size: 15, color: "#43576a" });
}
dates.forEach(([day, name], i) => {
  const y = i === 1 ? 232 : 64;
  scene.line([[x(day), 140], [x(day), y + (y < 140 ? 28 : -6)]], { roughness: 0 });
  scene.ellipse(x(day) - 6, 134, 12, 12, { backgroundColor: "#27659a", roughness: 0 });
  scene.text(x(day) - 66, y, name, { width: 132, align: "center", family: 2, size: 18 });
});

scene.write(process.argv[2] ?? "draw-code.excalidraw");
