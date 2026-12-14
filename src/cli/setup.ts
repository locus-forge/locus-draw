import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { findDot, findPlantuml, locatePlantuml, plantumlEnvironment } from "../plantuml-transfer/runner.js";
import { browserCache, browserCandidates, launchBrowser, managedBrowser, BrowserLaunchError, type BrowserLocation } from "../standalone/node/browsers.js";
import { isExecutable, javaBinary, managedPlantuml, PLANTUML_VERSION, toolCache } from "../standalone/node/tools.js";
import { DrawSourceError } from "../source/errors.js";

export const SETUP_HELP = [
  "  locus-draw doctor [--json]",
  "  locus-draw setup chromium|java|plantuml|graphviz",
  "  locus-draw setup remove chromium",
].join("\n");

const fail = (message: string, code = "SETUP_FAILED") =>
  new DrawSourceError([{ code, path: "/setup", message }]);

async function runInstaller(executable: string, args: string[], env: NodeJS.ProcessEnv) {
  await new Promise<void>((done, reject) => {
    const child = spawn(executable, args, {
      env, windowsHide: true, stdio: ["ignore", process.stderr, process.stderr], timeout: 600000,
    });
    child.once("error", error => reject(fail(`Could not run ${executable}: ${error.message}`)));
    child.once("close", (code, signal) => {
      if (code === 0) done();
      else reject(fail(`${executable} install failed (${signal ?? code}). Check permissions or install the tool separately.`));
    });
  });
}

async function workingBrowser(candidates: BrowserLocation[]) {
  if (!candidates.length) return;
  try {
    const { session, location } = await launchBrowser(candidates, 10000);
    await session.close();
    return location;
  } catch (error) {
    if (!(error instanceof BrowserLaunchError) || candidates[0].source === "explicit") throw error;
  }
}

async function ensureCache() {
  const root = toolCache();
  await mkdir(root, { recursive: true, mode: 0o700 });
  if (!(await lstat(root)).isDirectory()) throw fail("Draw's tool cache must be a real directory.");
  return root;
}

async function setupBrowser(remove: boolean) {
  const path = browserCache();
  if (!remove) {
    const browser = await workingBrowser(await browserCandidates(process.env.CHROMIUM_PATH || undefined));
    if (browser) return { status: "available", browser };
  }
  await ensureCache();
  const entry = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (entry && !entry.isDirectory()) throw fail("Draw's Chromium cache must be a real directory.");
  if (remove) {
    if (entry) await rm(path, { recursive: true });
    return { status: entry ? "removed" : "absent", path };
  }

  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve("playwright-core/package.json")), "cli.js");
  await runInstaller(process.execPath, [cli, "install", "--only-shell", "chromium"], {
    ...process.env, PLAYWRIGHT_BROWSERS_PATH: path, PLAYWRIGHT_SKIP_BROWSER_GC: "1",
  });
  const binary = managedBrowser();
  if (!binary || !await workingBrowser([{ source: "managed", path: binary }]))
    throw fail("Chromium could not start after installation. Check its system dependencies.");
  return { status: "installed", path: binary };
}

async function setupPlantuml() {
  const current = await locatePlantuml(undefined, process.env);
  if (current) return { status: "available", ...await findPlantuml({ plantumlPath: current }) };
  if (!await javaBinary(plantumlEnvironment(process.env))) throw fail("Run locus-draw setup java first.", "JAVA_REQUIRED");
  const root = await ensureCache();
  const url = `https://repo.maven.apache.org/maven2/net/sourceforge/plantuml/plantuml/${PLANTUML_VERSION}/plantuml-${PLANTUML_VERSION}.jar`;
  const download = async (source: string) => {
    const response = await fetch(source, { signal: AbortSignal.timeout(120000), redirect: "error" });
    if (!response.ok) throw fail(`PlantUML download failed (HTTP ${response.status}).`);
    return response;
  };
  // Reject a truncated or corrupted upstream release before launching the downloaded JAR.
  const expected = (await (await download(url + ".sha512")).text()).trim();
  const bytes = Buffer.from(await (await download(url)).arrayBuffer());
  if (createHash("sha512").update(bytes).digest("hex") !== expected) throw fail("Invalid PlantUML download.");
  const stage = await mkdtemp(join(root, ".plantuml-"));
  try {
    const jar = join(stage, "plantuml.jar");
    await writeFile(jar, bytes, { flag: "wx" });
    const { version } = await findPlantuml({ plantumlPath: jar });
    if (version !== PLANTUML_VERSION) throw fail("Unexpected PlantUML version.");
    await rename(jar, managedPlantuml());
    return { status: "installed", path: managedPlantuml(), version };
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

async function systemTool(tool: "java" | "graphviz") {
  return tool === "java" ? javaBinary(plantumlEnvironment(process.env)) : findDot(process.env);
}

async function setupSystemTool(tool: "java" | "graphviz") {
  const path = await systemTool(tool);
  if (path) return { status: "available", path };
  const java = tool === "java";
  const env = { ...process.env, HOMEBREW_NO_AUTO_UPDATE: "1", DEBIAN_FRONTEND: "noninteractive" };
  if (process.platform === "darwin") {
    await runInstaller("brew", ["install", java ? "openjdk" : "graphviz"], env);
  } else if (process.platform === "win32") {
    await runInstaller("winget.exe", ["install", "--id", java ? "EclipseAdoptium.Temurin.21.JRE" : "Graphviz.Graphviz",
      "--exact", "--silent", "--disable-interactivity"], env);
  } else if (process.platform === "linux" && await isExecutable("/usr/bin/apt-get")) {
    await runInstaller("/usr/bin/apt-get", ["install", "-y", java ? "default-jre-headless" : "graphviz"], env);
  } else {
    throw fail(`Install ${tool} with your system package manager and run locus-draw doctor.`);
  }
  const installed = await systemTool(tool);
  if (!installed) throw fail(`Installer finished but ${tool} is not on PATH. Refresh your shell and run locus-draw doctor.`);
  return { status: "installed", path: installed };
}

async function doctor() {
  const browser = await workingBrowser(await browserCandidates(process.env.CHROMIUM_PATH || undefined));
  const plantuml = await findPlantuml().catch(() => undefined);
  return {
    chromium: browser ?? null, resvg: true, java: await systemTool("java") ?? null,
    plantuml: plantuml ?? null, graphviz: await systemTool("graphviz") || null,
    jsRenderer: browser ? "chromium" : "resvg", plantumlTransfer: !!(browser && plantuml),
  };
}

export async function setupMain([command, ...args]: string[]) {
  if (args.length === 1 && args[0] === "--help") {
    process.stdout.write(SETUP_HELP + "\n");
    return 0;
  }
  const action = args.length === 2 && args[0] === "remove" && args[1] === "chromium"
    ? "remove chromium" : args.length === 1 && !args[0].includes(" ") ? args[0] : "";
  let result;
  if (command === "doctor" && (!args.length || action === "--json")) result = await doctor();
  else if (command !== "setup") throw fail(SETUP_HELP, "CLI_ARGUMENT");
  else if (action === "chromium" || action === "remove chromium") result = await setupBrowser(action === "remove chromium");
  else if (action === "plantuml") result = await setupPlantuml();
  else if (action === "java" || action === "graphviz") result = await setupSystemTool(action);
  else throw fail(SETUP_HELP, "CLI_ARGUMENT");
  process.stdout.write(JSON.stringify(result) + "\n");
  return 0;
}
