import { homedir } from "node:os";
import { join } from "node:path";
import { isDirectGlobalNpmInstall, syncBundledAgentSkill } from "./install-agent-skill.js";
import { packageRoot } from "./paths.js";

try {
  const root = packageRoot(import.meta.url);
  if (await isDirectGlobalNpmInstall(root, process.env)) {
    const result = await syncBundledAgentSkill(join(root, "skills", "locus-draw"), homedir(), process.env.npm_package_version ?? "");
    if (result === "preserved") console.warn("locus-draw: kept the existing customized ~/.agents/skills/locus-draw directory.");
  }
} catch (error) {
  // The CLI and bundled skill remain usable even when the home directory is read-only.
  console.warn("locus-draw: skipped agent skill installation:", error instanceof Error ? error.message : error);
}
