import { layout } from "@locus-forge/locus-draw";
import { PITCH_THEME } from "../themes/pitch.mjs";

/**
 * Connect two tactical PlacedBlocks using Draw's native bound routing.
 * Supported kinds: "pass" (solid blue), "press" (dashed amber), "run" (dashed green), "switch" (solid purple).
 */
export function passLink(scene, source, target, options = {}) {
  const {
    label = "",
    kind = "pass",
    from,
    to,
    color,
    dashed,
    strokeWidth = 2,
    labelOffset,
    theme = PITCH_THEME,
  } = options;

  const palette = {
    pass: { color: theme.passColor, dashed: false },
    press: { color: theme.pressColor, dashed: true },
    run: { color: theme.runColor, dashed: true },
    switch: { color: theme.switchColor, dashed: false },
  };
  const preset = palette[kind] ?? palette.pass;

  return layout.connectRouted(scene, source, target, {
    from,
    to,
    label,
    color: color ?? preset.color,
    dashed: dashed ?? preset.dashed,
    strokeWidth,
    bindings: true,
    labelOnLine: Boolean(label),
    ...(labelOffset ? { labelOffset } : {}),
  });
}
