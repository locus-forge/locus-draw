import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 712, now: SCENE_EPOCH, background: "#ffffff" });
const node = (id, title, ...children) => ({ id, title, children });

const investigation = node("investigation", "Investigation",
  node("triage", "Triage",
    node("alert", "Confirm alert"),
    node("severity", "Check severity"),
    node("users", "Find affected users")),
  node("metrics", "Metrics",
    node("baselines", "Compare baselines"),
    node("saturation", "Check saturation"),
    node("percentiles", "Read percentiles")),
  node("logs", "Logs",
    node("region", "Filter by region"),
    node("requests", "Match request IDs"),
    node("errors", "Group errors")),
  node("traces", "Traces",
    node("spans", "Find slow spans"),
    node("dependencies", "Check dependencies",
      node("queries", "Query latency"),
      node("cache", "Cache misses")),
    node("timeouts", "Spot timeouts")),
  node("changes", "Changes",
    node("releases", "Compare releases"),
    node("flags", "Inspect flags"),
    node("config", "Review config")));

const response = node("response", "Response",
  node("coordination", "Coordination",
    node("roles", "Assign roles"),
    node("channel", "Open a channel"),
    node("cadence", "Set update times")),
  node("mitigation", "Mitigation",
    node("load", "Reduce load",
      node("retries", "Limit retries"),
      node("traffic", "Shed traffic")),
    node("rollback", "Roll back"),
    node("failover", "Switch regions")),
  node("updates", "Updates",
    node("impact", "Describe impact"),
    node("workarounds", "Share workarounds"),
    node("recovery-time", "Post recovery time")),
  node("recovery", "Recovery",
    node("journeys", "Verify key journeys"),
    node("queues", "Drain queues"),
    node("limits", "Lift limits")),
  node("follow-up", "Follow-up",
    node("timeline", "Rebuild timeline"),
    node("fixes", "Assign fixes"),
    node("runbooks", "Update runbooks")));

const root = node("on-call", "On-call skills", investigation, response);
layout.roadmapTree(scene, { root });
scene.write(process.argv[2] ?? "roadmap-tree.excalidraw");
