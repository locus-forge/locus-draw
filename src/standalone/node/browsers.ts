import { access, constants, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join, relative, resolve } from "node:path";
import { DrawSourceError } from "../../source/errors.js";

export type BrowserLocation = { path: string; source: "explicit" | "managed" | "system" };

export function toolCache() {
  const home = homedir();
  const base = process.platform === "win32" ? process.env.LOCALAPPDATA :
    process.platform === "darwin" ? join(home, "Library", "Caches") : process.env.XDG_CACHE_HOME;
  return join(base && isAbsolute(base) ? base : join(home, ".cache"), "locus-draw");
}

async function isExecutable(path: string) {
  try {
    await access(path, constants.X_OK);
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export const browserCache = () => join(toolCache(), "chromium");

// Use Playwright's platform and revision mapping, without changing the host's
// PLAYWRIGHT_BROWSERS_PATH or managing any files in its shared cache.
export function managedBrowser() {
  const require = createRequire(import.meta.url);
  const { registry, registryDirectory } = require("playwright-core/lib/server/registry/index");
  const binary: string | undefined = registry.findExecutable("chromium-headless-shell")?.executablePath();
  if (!binary) return;
  const suffix = relative(registryDirectory, binary);
  if (suffix && !isAbsolute(suffix) && !suffix.startsWith("..")) return join(browserCache(), suffix);
}

function systemBrowsers() {
  if (process.platform === "darwin") {
    return ["/Applications", join(homedir(), "Applications")].flatMap(root =>
      ["Google Chrome", "Chromium"].map(name => join(root, name + ".app", "Contents", "MacOS", name)));
  }
  if (process.platform === "win32") {
    return [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]
      .filter((dir): dir is string => !!dir && isAbsolute(dir))
      .flatMap(dir => [join(dir, "Google", "Chrome", "Application", "chrome.exe"),
        join(dir, "Chromium", "Application", "chrome.exe")]);
  }
  return (process.env.PATH ?? "").split(delimiter).filter(isAbsolute)
    .flatMap(dir => ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser"]
      .map(name => join(dir, name)));
}

export async function browserCandidates(explicit?: string): Promise<BrowserLocation[]> {
  if (explicit !== undefined) {
    const path = resolve(explicit);
    if (explicit && await isExecutable(path)) return [{ path, source: "explicit" }];
    throw browserRequired("The specified Chromium executable is unavailable.");
  }
  const managed = managedBrowser();
  const result: BrowserLocation[] = [];
  if (managed && await isExecutable(managed)) result.push({ path: managed, source: "managed" });
  for (const path of new Set(systemBrowsers())) {
    if (await isExecutable(path)) result.push({ path, source: "system" });
  }
  return result;
}

export class BrowserLaunchError extends Error {}

/** Try only startup again. A failure after startup belongs to the export itself. */
export async function launchBrowser(candidates: BrowserLocation[], timeout: number) {
  const { chromium } = await import("playwright-core");
  const deadline = Date.now() + timeout;
  let failure: unknown;
  for (const location of candidates) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    try {
      const session = await chromium.launch({ executablePath: location.path, headless: true, timeout: remaining });
      return { session, location };
    } catch (error) {
      failure = error;
    }
  }
  throw new BrowserLaunchError(failure instanceof Error ? failure.message : "Browser startup timed out.", { cause: failure });
}

export function browserRequired(message = "No compatible browser found.") {
  return new DrawSourceError([{ code: "BROWSER_REQUIRED", path: "/chromium",
    message: message + " Set chromiumPath or CHROMIUM_PATH, or run locus-draw setup chromium." }]);
}
