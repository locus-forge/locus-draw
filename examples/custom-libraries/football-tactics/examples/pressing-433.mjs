import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AssetRegistry, Scene, assertNativeBindings } from "@locus-forge/locus-draw";
import { PITCH_THEME } from "../themes/pitch.mjs";
import { drawPitch, playerCard, tacticNoteCard } from "../components/cards.mjs";
import { passLink } from "../components/connectors.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const packDir = join(here, "..", "packs", "football");

export function build433PressingScene() {
  // Merge the custom football pack (SVG icons + PNG club crest) on top of core.
  const footballPack = AssetRegistry.loadPack(packDir, { pack: "football" });
  const registry = AssetRegistry.merge(
    AssetRegistry.bundled("core"),
    { registry: footballPack, prefix: "football" },
  );

  const scene = new Scene({
    style: "handwritten",
    seed: 433,
    assetRegistry: registry,
  });

  // 1. Pitch canvas with embedded PNG crest and pressing trap highlight.
  drawPitch(scene, 40, 104, 940, 580, {
    title: "4-3-3 High Pressing Trap (Touchline Lock)",
    subtitle: "Attacking left -> right | Curved ST press forces pass wide, RW + RCM close the trap",
    registry,
    pressZone: {
      dx: 620,
      dy: 310,
      w: 300,
      h: 245,
      label: "Pressing trap zone",
    },
  });

  // 2. Home 4-3-3 structure (blue) — attacking left to right.
  const gk = playerCard(scene, 68, 367, {
    number: 1,
    name: "Keeper",
    role: "Sweeper GK",
    icon: "goalkeeper_gloves",
    registry,
  });
  const lcb = playerCard(scene, 232, 240, {
    number: 6,
    name: "LCB",
    role: "High line",
    registry,
  });
  const rcb = playerCard(scene, 232, 480, {
    number: 4,
    name: "RCB",
    role: "Ball-side step",
    registry,
  });
  const dm = playerCard(scene, 408, 367, {
    number: 41,
    name: "Pivot",
    role: "Screen #10",
    isCaptain: true,
    registry,
  });
  const lcm = playerCard(scene, 534, 200, {
    number: 8,
    name: "LCM",
    role: "Far-side tuck",
    registry,
  });
  const rcm = playerCard(scene, 534, 520, {
    number: 10,
    name: "RCM",
    role: "Jump to FB",
    registry,
  });
  const lw = playerCard(scene, 684, 140, {
    number: 11,
    name: "LW",
    role: "Pin far CB",
    registry,
  });
  const st = playerCard(scene, 684, 344, {
    number: 9,
    name: "ST",
    role: "Curved press",
    registry,
  });
  const rw = playerCard(scene, 684, 588, {
    number: 7,
    name: "RW",
    role: "Lock touchline",
    registry,
  });

  // 3. Opponent build-up targets (red) with match ball on the trapped full-back.
  const oppCb = playerCard(scene, 834, 250, {
    number: 5,
    name: "Opp CB",
    role: "Forced wide",
    team: "away",
    registry,
  });
  const oppFb = playerCard(scene, 822, 472, {
    number: 2,
    name: "Opp RB",
    role: "Ball carrier",
    team: "away",
    hasBall: true,
    registry,
  });

  // 4. Tactical links using Draw's native bound routing.
  passLink(scene, st, oppCb, {
    kind: "press",
    from: "right",
    to: "left",
    label: "Cut switch",
    labelOffset: { dx: -96, dy: -12 },
  });
  passLink(scene, oppCb, oppFb, {
    kind: "pass",
    from: "bottom",
    to: "top",
    color: PITCH_THEME.awayStroke,
    label: "Trigger pass",
    labelOffset: { dx: -52, dy: 28 },
  });
  passLink(scene, rw, oppFb, {
    kind: "press",
    from: "right",
    to: "bottom",
    label: "Close down",
  });
  passLink(scene, rcm, oppFb, {
    kind: "press",
    from: "right",
    to: "left",
    label: "Inside lock",
    labelOffset: { dx: -28, dy: -24 },
  });
  passLink(scene, lcm, dm, {
    kind: "run",
    from: "bottom",
    to: "top",
    label: "Compact",
  });
  passLink(scene, rcb, dm, {
    kind: "run",
    from: "right",
    to: "bottom",
    label: "Squeeze",
  });
  passLink(scene, gk, lcb, {
    kind: "pass",
    from: "right",
    to: "left",
    label: "High cover",
  });

  // 5. Measured coaching sidebar cards stacked with explicit vertical gaps.
  const note1 = tacticNoteCard(scene, 1016, 104, {
    id: "note_triggers",
    title: "Pressing Triggers",
    icon: "referee_whistle",
    accentColor: PITCH_THEME.pressZoneStroke,
    fillColor: "#fffbeb",
    registry,
    bullets: [
      "Square pass to Opp RB starts the trap",
      "ST bends run to shadow the back-pass",
      "RW + RCM double-team along touchline",
    ],
  });

  const note2 = tacticNoteCard(scene, 1016, note1.bounds.bottom + 18, {
    id: "note_rest_defense",
    title: "Rest Defense & Cover",
    icon: "training_cone",
    accentColor: PITCH_THEME.grassLine,
    fillColor: "#f0fdf4",
    registry,
    bullets: [
      "Pivot screens central #10 passing lane",
      "LW & LCM tuck narrow to deny switch",
      "CB pair holds halfway line; GK sweeps",
    ],
  });

  tacticNoteCard(scene, 1016, note2.bounds.bottom + 18, {
    id: "note_recovery",
    title: "5-Second Recovery",
    icon: "stopwatch",
    accentColor: PITCH_THEME.homeStroke,
    fillColor: PITCH_THEME.homeFill,
    registry,
    bullets: [
      "Win possession within 5 seconds wide",
      "First pass vertical into ST or far LW",
      "Attack box before opponent resets 4-4-2",
    ],
  });

  assertNativeBindings(scene.elements);
  return scene;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outArg = process.argv[2] ?? join(here, "..", "out", "433-pressing.excalidraw");
  const scene = build433PressingScene();

  if (outArg.endsWith(".excalidraw")) {
    scene.write(outArg);
    console.log(`Wrote scene: ${resolve(outArg)}`);
  } else if (process.env.CHROMIUM_PATH) {
    await scene.export(outArg);
    console.log(`Exported scene + PNG to: ${resolve(outArg)}`);
  } else {
    const scenePath = join(outArg, "433-pressing.excalidraw");
    scene.write(scenePath);
    console.log(`Wrote scene: ${resolve(scenePath)} (set CHROMIUM_PATH to export PNG)`);
  }
}
