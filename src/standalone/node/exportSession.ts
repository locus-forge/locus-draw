import { browserRequired, browserCandidates, launchBrowser } from "./browsers.js";
import type { Browser } from "playwright-core";
import { DrawSourceError, type SourceDiagnostic } from "../../source/index.js";
import { startExportClient } from "./clientServer.js";

const fail = (code: string, path: string, message: string) => new DrawSourceError([{ code, path, message }]);

export interface BrowserOptions {
  chromiumPath?: string;
  timeoutMs?: number;
}

type ExportInput = Parameters<typeof import("../browser/exportDrawingBrowser.js").exportDrawingScene>[0];

function sourceDiagnostic(value: unknown): value is SourceDiagnostic {
  return !!value && typeof value === "object"
    && "code" in value && typeof value.code === "string"
    && "path" in value && typeof value.path === "string"
    && "message" in value && typeof value.message === "string";
}

function browserFailure({ code, message, diagnostics }: { code: unknown; message: string; diagnostics: unknown }) {
  return Array.isArray(diagnostics) && diagnostics.every(sourceDiagnostic)
    ? new DrawSourceError(diagnostics)
    : fail(typeof code === "string" && code ? code : "BROWSER_BUILD_FAILED", "/browser", message);
}

async function checkBrowserOptions({ chromiumPath, timeoutMs }: BrowserOptions & { timeoutMs: number }) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 300000)
    throw fail("BROWSER_TIMEOUT", "/timeout", "Timeout must be a positive integer no greater than 300000 ms.");
  const candidates = await browserCandidates(chromiumPath);
  if (!candidates.length) throw browserRequired();
  return candidates;
}

/** Render one snapshot in an isolated browser. Limit all page work to one deadline. */
export async function exportWithChromium(input: ExportInput, { chromiumPath, timeoutMs = 60000 }: BrowserOptions) {
  const candidates = await checkBrowserOptions({ chromiumPath, timeoutMs });
  const server = await startExportClient();
  let browser: Browser | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { session, location } = await launchBrowser(candidates, timeoutMs);
    browser = session;
    const render = async () => {
      const failures: string[] = [];
      const page = await session.newPage({ viewport: { width: 1600, height: 1000 } });
      page.on("pageerror", (error) => failures.push(error.message));
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === server.origin ? route.continue() : route.abort());
      await page.goto(server.url, { waitUntil: "load", timeout: timeoutMs });
      await page.waitForFunction(() => typeof window.__drawExport === "function", undefined, { timeout: timeoutMs });
      const result = await page.evaluate(async (value) => {
        try {
          return { ok: true as const, result: await window.__drawExport(value) };
        } catch (error) {
          return {
            ok: false as const,
            code: error && typeof error === "object" && "code" in error ? error.code : undefined,
            message: error instanceof Error ? error.message : String(error),
            diagnostics: error && typeof error === "object" && "diagnostics" in error ? error.diagnostics : undefined,
          };
        }
      }, input);
      if (!result.ok) throw browserFailure(result);
      if (failures.length) throw fail("BROWSER_BUILD_FAILED", "/browser", failures.join("\n"));
      return {
        ...result.result,
        png: Buffer.from(result.result.png, "base64"),
        checks: { ...result.result.checks, renderer: "chromium" as const, browserSource: location.source },
      };
    };
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(fail("BROWSER_TIMEOUT", "/browser", "The browser export deadline expired.")), timeoutMs);
    });
    return await Promise.race([render(), deadline]);
  } finally {
    clearTimeout(timer);
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  }
}
