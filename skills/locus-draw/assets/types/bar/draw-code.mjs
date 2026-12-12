import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Resolved tickets · queue", { size: 25, color: "#19324b", family: 2 });

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const queues = [["Help", 12], ["Billing", 24], ["Setup", 36]];
const y = count => 380 - count * 6;
for (let i = 0; i <= 50; i += 10) {
  note(0, y(i) - 9, String(i));
  scene.line([[38, y(i)], [626, y(i)]], { color: "#c8d7e5", strokeWidth: 1, roughness: 0 });
}

queues.forEach(([queue, count], index) => {
  const x = 88 + 184 * index;
  const bar = scene.rect(x, y(count), 94, 380 - y(count), {
    color: "#426b92", backgroundColor: "#426b92", roundness: null, roughness: 0,
  });
  const label = scene.text(x + 36, y(count) - 27, String(count), { size: 16, family: 2 });
  scene.group([bar, label]);
  note(x + 23, 392, queue);
});

scene.write(process.argv[2] ?? "draw-code.excalidraw");
