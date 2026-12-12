import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Release access", { size: 25, color: "#19324b", family: 2 });

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const team = (x, color, fill) => {
  const ring = scene.ellipse(x, 114, 352, 352, { color, backgroundColor: fill, roughness: 0 });
  ring.opacity = 58;
};
team(0, "#345981", "#91bef0");
team(194, "#88612f", "#ecc487");

note(84, 74, "Engineering");
note(374, 74, "Operations");
note(68, 282, "Build");
note(246, 282, "Deploy");
note(424, 282, "Rollback");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
