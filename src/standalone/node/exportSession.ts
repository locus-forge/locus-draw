import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
import type { Browser, Page } from "playwright-core";
import { DrawSourceError, type SourceDiagnostic } from "../../source/index.js";
import { startExportClient } from "./clientServer.js";

const fail = (code: string, path: string, message: string) => new DrawSourceError([{ code, path, message }]);

export interface BrowserOptions {
  chromiumPath?: string;
  timeoutMs?: number;
}

type Entries = Pick<Window, "__drawTransfer" | "__drawExport">;
type EntryInputs = { [K in keyof Entries]: Parameters<Entries[K]>[0] };
type EntryResults = { [K in keyof Entries]: Awaited<ReturnType<Entries[K]>> };
type EntryCall<K extends keyof Entries> = (input: EntryInputs[K]) => Promise<EntryResults[K]>;

function sourceDiagnostic(value: unknown): value is SourceDiagnostic {
  return !!value && typeof value === "object"
    && "code" in value && typeof value.code === "string"
    && "path" in value && typeof value.path === "string"
    && "message" in value && typeof value.message === "string";
}

export function browserFailure({ code, message, diagnostics }: { code: unknown; message: string; diagnostics: unknown }) {
  return Array.isArray(diagnostics) && diagnostics.every(sourceDiagnostic)
    ? new DrawSourceError(diagnostics)
    : fail(typeof code === "string" && code ? code : "BROWSER_BUILD_FAILED", "/browser", message);
}

/**
 * Check the browser options before any other work, with the codes and
 * messages of `buildDrawing`: `BROWSER_REQUIRED` and `BROWSER_TIMEOUT`.
 * Returns the resolved executable path.
 */
export async function checkBrowserOptions({ chromiumPath, timeoutMs }: BrowserOptions & { timeoutMs: number }) {
  if (!chromiumPath)
    throw fail("BROWSER_REQUIRED", "/chromium", "Pass --chromium or CHROMIUM_PATH to an installed Chromium executable.");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 300000)
    throw fail("BROWSER_TIMEOUT", "/timeout", "Timeout must be a positive integer no greater than 300000 ms.");
  const executablePath = resolve(chromiumPath);
  try {
    await access(executablePath, constants.X_OK);
  } catch {
    throw fail("BROWSER_REQUIRED", "/chromium", "Chromium executable is unavailable.");
  }
  return executablePath;
}

/**
 * Open the prebuilt export page in one finite headless Chromium and hand
 * `work` a `call(input)` that runs `window[entry](input)` on that page, each
 * call under its own deadline. Requests outside the page's loopback origin
 * are aborted; a page error fails the session. The browser and the server
 * are closed when `work` settles.
 *
 * This is the session `buildDrawing` runs inline for `__drawBuild`; the
 * PlantUML transfer uses it for `__drawTransfer`.
 */
export async function withExportPage<K extends keyof Entries, T>(
  { chromiumPath, timeoutMs = 60000, entry }: BrowserOptions & { entry: K },
  work: (call: EntryCall<K>) => Promise<T>,
): Promise<T> {
  const executablePath = await checkBrowserOptions({ chromiumPath, timeoutMs });
  const server = await startExportClient();
  let browser: Browser | undefined;
  try {
    const { chromium } = await import("playwright-core");
    const launched = browser = await chromium.launch({ executablePath, headless: true, timeout: timeoutMs });
    const failures: string[] = [];
    const withinDeadline = async <R>(task: () => Promise<R>): Promise<R> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(fail("BROWSER_TIMEOUT", "/browser", "The finite browser build deadline expired.")), timeoutMs);
      });
      try {
        return await Promise.race([task(), deadline]);
      } finally {
        clearTimeout(timer);
      }
    };
    const openPage = async () => {
      const opened = await launched.newPage({ viewport: { width: 1600, height: 1000 } });
      opened.on("pageerror", (error) => failures.push(error.message));
      await opened.route("**/*", (route) =>
        new URL(route.request().url()).origin === server.origin ? route.continue() : route.abort());
      await opened.goto(server.url, { waitUntil: "load", timeout: timeoutMs });
      await opened.waitForFunction((name) => typeof window[name] === "function", entry, { timeout: timeoutMs });
      return opened;
    };
    let page: Page | undefined;
    const call: EntryCall<K> = (input) => withinDeadline<EntryResults[K]>(async () => {
      page ??= await openPage();
      const result = await page.evaluate(async ({ name, value }) => {
        try {
          const entries: { [E in keyof Entries]: EntryCall<E> } = window;
          return { ok: true as const, result: await entries[name as K](value as EntryInputs[K]) };
        } catch (error) {
          return {
            ok: false as const,
            code: error && typeof error === "object" && "code" in error ? error.code : undefined,
            message: error instanceof Error ? error.message : String(error),
            diagnostics: error && typeof error === "object" && "diagnostics" in error ? error.diagnostics : undefined,
          };
        }
      }, { name: entry, value: input });
      if (!result.ok) throw browserFailure(result);
      if (failures.length) throw fail("BROWSER_BUILD_FAILED", "/browser", failures.join("\n"));
      // Playwright serializes the selected entry’s resolved value at the page boundary.
      return result.result as EntryResults[K];
    });
    return await work(call);
  } finally {
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  }
}
