export const GANTT_THEME = Object.freeze({
  // Canvas & grid chrome
  surface: "#ffffff",
  headerFill: "#f1f5f9",
  laneBodyFill: "#f8fafc",
  border: "#cbd5e1",
  gridLine: "#cbd5e1",
  todayStroke: "#d97706",
  todayFill: "#fef3c7",
  ink: "#0f172a",
  muted: "#475569",

  // Priority lane & task tones
  priorities: Object.freeze({
    P0: Object.freeze({
      stroke: "#dc2626",
      fill: "#fee2e2",
      badgeFill: "#fef2f2",
      role: "removed",
    }),
    P1: Object.freeze({
      stroke: "#1d4ed8",
      fill: "#dbeafe",
      badgeFill: "#eff6ff",
      role: "default",
    }),
    P2: Object.freeze({
      stroke: "#7c3aed",
      fill: "#ede9fe",
      badgeFill: "#f5f3ff",
      role: "changed",
    }),
  }),

  // Semantic task status tones (used when status overrides priority)
  status: Object.freeze({
    done: Object.freeze({ stroke: "#15803d", fill: "#dcfce7", role: "added" }),
    active: Object.freeze({ stroke: "#1d4ed8", fill: "#dbeafe", role: "default" }),
    risk: Object.freeze({ stroke: "#d97706", fill: "#fef3c7", role: "risk" }),
    blocked: Object.freeze({ stroke: "#dc2626", fill: "#fee2e2", role: "removed" }),
    planned: Object.freeze({ stroke: "#64748b", fill: "#f1f5f9", role: "note" }),
  }),

  // Milestone & connector tones
  milestoneStroke: "#d97706",
  milestoneFill: "#fef3c7",
  dependencyBlocking: "#d97706",
  dependencyHandoff: "#1d4ed8",
  dependencyAdvisory: "#64748b",

  // Geometry & typography tokens
  radius: 8,
  barRadius: 6,
  gutterWidth: 216,
  columnWidth: 112,
  headerHeight: 34,
  laneHeaderHeight: 36,
  trackHeight: 42,
  barHeight: 30,
  laneBodyPaddingY: 10,
  laneGap: 12,
  milestoneSize: 22,
  titleSize: 19,
  subtitleSize: 13,
  laneTitleSize: 14,
  barFontSize: 12.5,
  metaFontSize: 11,
});
