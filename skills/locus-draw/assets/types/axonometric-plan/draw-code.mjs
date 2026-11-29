import { Scene } from "@locus-forge/locus-draw";

const floorDepth = 112;
const zones = [
  { name: "Packing", width: 132, fill: "#f1f5f9", objects: [] },
  {
    name: "Intake", width: 144, fill: "#dcfce7",
    objects: [{ name: "Bench", x: 22, y: 20, width: 68, depth: 42, height: 24 }],
  },
];

const scene = new Scene({ seed: 621, now: 0 });
const ink = "#253449";
const project = (x, y, z) => [x - y, (x + y) / 2 - z];

function outline(x, y, width, depth, z) {
  return [[x, y], [x + width, y], [x + width, y + depth], [x, y + depth]]
    .map(([px, py]) => project(px, py, z));
}

function face(corners, fill) {
  const shape = scene.line([...corners, corners[0]], { color: ink, strokeWidth: 1 });
  shape.backgroundColor = fill;
  shape.roughness = 0;
  return shape;
}

function prism(x, y, width, depth, base, top, fills) {
  const [back, right, front, left] = outline(x, y, width, depth, top);
  const [, rightBase, frontBase, leftBase] = outline(x, y, width, depth, base);
  return [
    face([left, front, frontBase, leftBase], fills[1]),
    face([front, right, rightBase, frontBase], fills[2]),
    face([back, right, front, left], fills[0]),
  ];
}

function tag(at, name, size) {
  const label = scene.text(...at, name, { color: ink, size, family: 2 });
  label.x -= label.width / 2;
  label.y -= label.height / 2;
  return label;
}

const width = zones.reduce((total, zone) => total + zone.width, 0);
scene.group(prism(0, 0, width, floorDepth, -10, 0, ["#ffffff", "#dbe4ed", "#bfcbd9"]));

let x = 0;
for (const zone of zones) {
  const floor = face(outline(x, 0, zone.width, floorDepth, 0), zone.fill);
  const members = [floor];
  for (const object of zone.objects) {
    if (object.x < 0 || object.y < 0 || object.x + object.width > zone.width ||
        object.y + object.depth > floorDepth) {
      throw new Error(`${object.name} extends outside ${zone.name}`);
    }
    const left = x + object.x;
    const { y, width, depth, height, name } = object;
    const faces = prism(left, y, width, depth, 0, height, ["#e0f2fe", "#a5d8ee", "#7bbbd7"]);
    const label = tag(project(left + width / 2, y + depth / 2, height), name, 14);
    scene.group([...faces, label]);
    members.push(...faces, label);
  }
  members.push(tag(project(x + zone.width / 2, floorDepth * 0.76, 0), zone.name, 18));
  scene.group(members);
  x += zone.width;
}

scene.text(-floorDepth, -50, "Fulfillment floor", { color: ink, size: 24, family: 2 });
scene.write(process.argv[2] ?? "axonometric-plan.excalidraw");
