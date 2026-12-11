import { color, hsl, lab } from "d3-color";
import type { ColorRole } from "../authoring/colors.js";
import type { HtmlSketchPalette, HtmlThemeMode } from "./types.js";

export type PaintChannel = "stroke" | "fill" | "text";

const roles: Record<ColorRole, string> = {
  default: "var(--ld-primary)",
  added: "var(--ld-success)",
  changed: "var(--ld-accent)",
  removed: "var(--ld-destructive)",
  risk: "var(--ld-warning)",
  note: "var(--ld-muted-fg)",
  external: "var(--ld-muted-fg)",
};

const mix = (paint: string, weight: number, surface: string) =>
  `color-mix(in oklab, ${paint} ${weight}%, ${surface})`;
const card = "var(--ld-card)";
const foreground = "var(--ld-fg)";
const muted = "var(--ld-muted-fg)";
const primary = roles.default;
const canonical = new Map([
  ["#ffffff", card], ["#f8fafc", card], ["#f4f6f8", card],
  ["#f1f5f9", "var(--ld-secondary)"],
  ["#0f172a", foreground], ["#203244", foreground], ["#1e293b", foreground], ["#1f2937", foreground], ["#000000", foreground],
  ["#475569", muted], ["#64748b", muted], ["#475b6d", muted],
  ["#cbd5e1", "var(--ld-border)"], ["#94a3b8", "var(--ld-border)"], ["#718293", "var(--ld-border)"],
  ["#eff6ff", mix(primary, 15, card)], ["#e7f1fc", mix(primary, 15, card)], ["#bfd5ed", mix(primary, 15, card)],
  ["#0b1fb3", primary], ["#245c96", primary], ["#2563eb", primary],
]);
/** Pastel background tints for semantic card surfaces: fill channel only so text/stroke never blend into the card. */
const canonicalFill = new Map([
  ["#f9fafb", card],
  ["#f3f4f6", "var(--ld-secondary)"],
  ["#e5e7eb", mix(muted, 14, card)],
  ["#f0f9ff", mix(roles.default, 14, card)], ["#e0f2fe", mix(roles.default, 14, card)], ["#eef2ff", mix(roles.default, 14, card)],
  ["#f0fdf4", mix(roles.added, 14, card)], ["#ecfdf5", mix(roles.added, 14, card)],
  ["#f5f3ff", mix(roles.changed, 14, card)], ["#fdf4ff", mix(roles.changed, 14, card)],
  ["#fffbeb", mix(roles.risk, 14, card)],
  ["#fef2f2", mix(roles.removed, 14, card)], ["#fff1f2", mix(roles.removed, 14, card)],
]);

export function resolveHtmlColor(
  value: string,
  channel: PaintChannel,
  theme: HtmlThemeMode,
  sketchPalette?: HtmlSketchPalette,
  role?: ColorRole,
): string {
  const authored = value.trim();
  const paint = authored.toLowerCase();
  if (paint === "none" || paint === "transparent") return paint;

  const parsed = color(paint);
  // Paint attributes accept URLs in SVG. Accept concrete colors and currentColor only.
  if (theme === "editorial" || (theme === "sketch" && sketchPalette === "paper")) {
    return parsed || paint === "currentcolor" ? authored : "none";
  }
  if (parsed?.opacity === 0) return "transparent";
  if (role && Object.hasOwn(roles, role)) {
    const token = roles[role];
    if (channel === "fill") return mix(token, 10, card);
    return channel === "text" && role === "default" ? foreground : token;
  }
  if (paint === "currentcolor") return foreground;
  if (!parsed) return "none";

  const hex = parsed.opacity === 1 ? parsed.formatHex() : undefined;
  const known = hex
    ? (channel === "fill" ? canonicalFill.get(hex) : undefined) ?? canonical.get(hex)
    : undefined;
  if (known) return known;
  const lightness = lab(parsed).l;
  const hue = hsl(parsed);
  const saturation = hue.s || 0;
  let resolved: string;
  if (saturation < 0.14 || !Number.isFinite(hue.h)) {
    if (channel === "fill") {
      resolved = lightness > 85 ? card : mix(foreground, Math.round(10 + (100 - lightness) * 0.45), card);
    } else {
      resolved = lightness < 40 ? foreground : lightness < 76 || channel === "text" ? muted : "var(--ld-border)";
    }
  } else {
    const chroma = `hsl(${Math.round(hue.h)} ${Math.round(saturation * 100)}% ${Math.round(Math.min(70, Math.max(35, hue.l * 100)))}%)`;
    resolved = channel === "fill" ? mix(chroma, Math.round(12 + (100 - lightness) * 0.45), card)
      : mix(chroma, channel === "text" ? 45 : 64, foreground);
  }
  return parsed.opacity === 1 ? resolved : mix(resolved, Math.round(parsed.opacity * 100), "transparent");
}
