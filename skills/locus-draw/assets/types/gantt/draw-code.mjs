import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 613, now: 0, background: "#ffffff" });
const ink = "#243247";
const blue = "#245c96";
const axisX = 138;
const dayWidth = 84;
const firstRow = 128;
const rowHeight = 50;
const dayX = (day) => axisX + day * dayWidth;
const rowY = (row) => firstRow + row * rowHeight;
scene.text(24, 24, "Handbook release", { color: ink, family: 2, size: 28 });

scene.text(axisX, 59, "May 2026", { color: ink, family: 2, size: 15 });
const days = ["May 4", "May 5", "May 6", "May 7", "May 8"];
days.forEach((date, day) => {
  scene.text(dayX(day), 77, date, { color: ink, family: 2, align: "center", width: dayWidth, size: 16 });
});
for (let day = 0; day <= days.length; day++) {
  scene.line([[dayX(day), 104], [dayX(day), 254]], { color: "#a0aec0" });
}
const barInset = 24;
const draft = { name: "Draft", start: 0, days: 2 };
const review = { name: "Review", start: draft.start + draft.days, days: 2 };
const tasks = [draft, review];
tasks.forEach((task, row) => {
  scene.text(24, rowY(row) - 10, task.name, { color: ink, family: 2, size: 18 });
  const bar = scene.rect(dayX(task.start) + barInset, rowY(row) - 10, task.days * dayWidth - 2 * barInset, 20, { color: blue });
  bar.backgroundColor = "#dbeafe";
});
const handoff = dayX(review.start);
scene.arrow([[handoff - barInset, rowY(0)], [handoff, rowY(0)], [handoff, rowY(1)], [handoff + barInset, rowY(1)]], {
  color: blue, strokeWidth: 2, roughness: 0,
});

scene.text(24, rowY(2) - 10, "Publish", { color: ink, family: 2, size: 18 });
const milestone = scene.diamond(dayX(4.5) - 10, rowY(2) - 10, 20, 20, { color: blue });
milestone.backgroundColor = blue;
scene.write(process.argv[2] ?? "draw-code.excalidraw");
