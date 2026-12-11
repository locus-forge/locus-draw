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
const statusTextRoles = new Set<ColorRole>(["added", "changed", "removed", "risk"]);

const mix = (paint: string, weight: number, surface: string) =>
  `color-mix(in oklab, ${paint} ${weight}%, ${surface})`;
const lightDark = (light: string, dark: string) => `light-dark(${light}, ${dark})`;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const card = "var(--ld-card)";
const foreground = "var(--ld-fg)";
const muted = "var(--ld-muted-fg)";
const primary = roles.default;
const canonicalFills = new Map([
  ["#ffffff", card], ["#f8fafc", card], ["#f4f6f8", card], ["#f9fafb", card],
  ["#f1f5f9", "var(--ld-secondary)"], ["#f3f4f6", "var(--ld-secondary)"],
  ["#e5e7eb", mix(muted, 14, card)],
  ["#eff6ff", mix(primary, 15, card)], ["#e7f1fc", mix(primary, 15, card)], ["#bfd5ed", mix(primary, 15, card)],
  ["#f0f9ff", mix(roles.default, 14, card)], ["#e0f2fe", mix(roles.default, 14, card)], ["#eef2ff", mix(roles.default, 14, card)],
  ["#f0fdf4", mix(roles.added, 14, card)], ["#ecfdf5", mix(roles.added, 14, card)],
  ["#f5f3ff", mix(roles.changed, 14, card)], ["#fdf4ff", mix(roles.changed, 14, card)],
  ["#fffbeb", mix(roles.risk, 14, card)],
  ["#fef2f2", mix(roles.removed, 14, card)], ["#fff1f2", mix(roles.removed, 14, card)],
]);
const canonical = new Map([
  ["#0f172a", foreground], ["#203244", foreground], ["#1e293b", foreground], ["#1f2937", foreground], ["#000000", foreground],
  ["#475569", muted], ["#64748b", muted], ["#475b6d", muted],
  ["#cbd5e1", "var(--ld-border)"], ["#94a3b8", "var(--ld-border)"], ["#718293", "var(--ld-border)"],
  ["#0b1fb3", primary], ["#245c96", primary], ["#2563eb", primary],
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
    const resolved = channel === "fill"
      ? mix(token, 10, card)
      : channel === "text"
        ? role === "default"
          ? foreground
          : statusTextRoles.has(role)
            ? mix(token, 55, foreground)
            : token
        : token;
    return parsed && parsed.opacity < 1
      ? mix(resolved, Math.round(parsed.opacity * 100), "transparent")
      : resolved;
  }
  if (paint === "currentcolor") return foreground;
  if (!parsed) return "none";

  const hex = parsed.opacity === 1 ? parsed.formatHex() : undefined;
  const known = hex
    ? (channel === "fill" ? canonicalFills.get(hex) : undefined) ?? canonical.get(hex)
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
    const h = Math.round(((hue.h % 360) + 360) % 360);
    const sat = saturation * 100;
    const lightS = Math.round(clamp(sat, 25, 88));
    const darkS = Math.round(clamp(sat, 45, 92));
    const baseL = hue.l * 100;
    const highLumHue = h >= 35 && h <= 200;
    if (channel === "fill") {
      const lightL = Math.round(clamp(baseL, 38, 56));
      const darkL = Math.round(clamp(baseL + 18, 60, 72));
      const weight = Math.round(clamp(12 + (100 - lightness) * 0.14, 12, 24));
      resolved = mix(
        lightDark(`hsl(${h} ${lightS}% ${lightL}%)`, `hsl(${h} ${darkS}% ${darkL}%)`),
        weight,
        card,
      );
    } else if (channel === "text") {
      const lightL = Math.round(clamp(baseL, 26, highLumHue ? 30 : 38));
      const darkL = Math.round(clamp(baseL + 40, 76, 86));
      resolved = mix(
        lightDark(`hsl(${h} ${lightS}% ${lightL}%)`, `hsl(${h} ${darkS}% ${darkL}%)`),
        70,
        foreground,
      );
    } else {
      const lightL = Math.round(clamp(baseL, 30, highLumHue ? 36 : 44));
      const darkL = Math.round(clamp(baseL + 34, 68, 78));
      resolved = lightDark(`hsl(${h} ${lightS}% ${lightL}%)`, `hsl(${h} ${darkS}% ${darkL}%)`);
    }
  }
  return parsed.opacity === 1 ? resolved : mix(resolved, Math.round(parsed.opacity * 100), "transparent");
}
