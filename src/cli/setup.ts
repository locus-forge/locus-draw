import { spawn } from "node:child_process";
import { lstat, mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import {
  browserCache, browserCandidates, launchBrowser, managedBrowser, toolCache, BrowserLaunchError, type BrowserLocation,
} from "../standalone/node/browsers.js";
import { DrawSourceError } from "../source/errors.js";

export const SETUP_HELP = [
  "  locus-draw doctor [--json]",
  "  locus-draw setup chromium",
  "  locus-draw setup remove chromium",
].join("\n");

const fail = (message: string, code = "SETUP_FAILED") =>
  new DrawSourceError([{ code, path: "/setup", message }]);

async function installChromium(path: string) {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve("playwright-core/package.json")), "cli.js");
  await new Promise<void>((done, reject) => {
    const child = spawn(process.execPath, [cli, "install", "--only-shell", "chromium"], {
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: path, PLAYWRIGHT_SKIP_BROWSER_GC: "1" },
      windowsHide: true, stdio: ["ignore", process.stderr, process.stderr], timeout: 600000,
    });
    child.once("error", error => reject(fail(`Could not run the Chromium installer: ${error.message}`)));
    child.once("close", (code, signal) => {
      if (code === 0) done();
      else reject(fail(`Chromium install failed (${signal ?? code}). Check permissions or install it separately.`));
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

  await installChromium(path);
  const binary = managedBrowser();
  if (!binary || !await workingBrowser([{ source: "managed", path: binary }]))
    throw fail("Chromium could not start after installation. Check its system dependencies.");
  return { status: "installed", path: binary };
}

async function doctor() {
  const browser = await workingBrowser(await browserCandidates(process.env.CHROMIUM_PATH || undefined));
  return { chromium: browser ?? null, resvg: true, jsRenderer: browser ? "chromium" : "resvg" };
}

export async function setupMain([command, ...args]: string[]) {
  if (args.length === 1 && args[0] === "--help") {
    process.stdout.write(SETUP_HELP + "\n");
    return 0;
  }
  let result;
  if (command === "doctor" && (!args.length || (args.length === 1 && args[0] === "--json"))) result = await doctor();
  else if (command === "setup" && args.length === 1 && args[0] === "chromium") result = await setupBrowser(false);
  else if (command === "setup" && args.length === 2 && args[0] === "remove" && args[1] === "chromium") result = await setupBrowser(true);
  else throw fail(SETUP_HELP, "CLI_ARGUMENT");
  process.stdout.write(JSON.stringify(result) + "\n");
  return 0;
}
