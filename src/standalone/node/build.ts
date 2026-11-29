import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { DrawSourceError, buildWithDefaultRouting, type DiagramSource, type SourceDiagnostic } from "../../source/index.js";
import { startExportClient } from "./clientServer.js";
import { browserFailure, checkBrowserOptions, type BrowserOptions } from "./exportSession.js";

const fail = (code: string, path: string, message: string) =>
  new DrawSourceError([{ code, path, message }]);

/** Own only this finite browser instance and the loopback server of the prebuilt page. */
type LegacyOptions = BrowserOptions & {style?: "default" | "handwritten"};
export async function buildDrawing(
  source: Readonly<DiagramSource>,
  { chromiumPath, timeoutMs = 60000, style }: LegacyOptions = {},
) {
  const executablePath = await checkBrowserOptions({ chromiumPath, timeoutMs });
  const server = await startExportClient();
  let browser: Browser | undefined;
  try {
    // The page, Excalidraw, fonts and layout WASM were bundled at package build time.
    const { chromium } = await import("playwright-core");
    const launched = browser = await chromium.launch({
      executablePath,
      headless: true,
      timeout: timeoutMs,
    });
    // One deadline per routing attempt, as Map gives each browser build its own.
    const withinDeadline = async <T>(work: () => Promise<T>): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              fail(
                "BROWSER_TIMEOUT",
                "/browser",
                "The finite browser build deadline expired.",
              ),
            ),
          timeoutMs,
        );
      });
      try {
        return await Promise.race([work(), deadline]);
      } finally {
        clearTimeout(timer);
      }
    };
    const failures: string[] = [];
    const openPage = async () => {
      const opened = await launched.newPage({
        viewport: { width: 1600, height: 1000 },
      });
      opened.on("pageerror", (error) => failures.push(error.message));
      // Layout, fonts and conversion must be supplied by this installation.
      await opened.route("**/*", (route) =>
        new URL(route.request().url()).origin === server.origin
          ? route.continue()
          : route.abort(),
      );
      await opened.goto(server.url, {
        waitUntil: "load",
        timeout: timeoutMs,
      });
      await opened.waitForFunction(
        () => typeof window.__drawBuild === "function",
        null,
        { timeout: timeoutMs },
      );
      return opened;
    };
    let page: Page | undefined;
    const attempt = await buildWithDefaultRouting(source, (attemptSource) =>
      withinDeadline(async () => {
        page ??= await openPage();
        const result = await page.evaluate(async ({source, style}) => {
          try {
            return { ok: true as const, result: await window.__drawBuild(source, style) };
          } catch (error) {
            return {
              ok: false as const,
              code: error && typeof error === "object" && "code" in error ? error.code : undefined,
              message: error instanceof Error ? error.message : String(error),
              diagnostics: error && typeof error === "object" && "diagnostics" in error ? error.diagnostics : undefined,
            };
          }
        }, {source: attemptSource, style});
        if (!result.ok) throw browserFailure(result);
        return result.result;
      }),
    );
    if (failures.length)
      throw fail("BROWSER_BUILD_FAILED", "/browser", failures.join("\n"));
    return { ...attempt.result, diagnostics: [...attempt.result.diagnostics, ...attempt.diagnostics] };
  } finally {
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  }
}

export async function legacyBuild(
  { source, diagnostics }: { source: Readonly<DiagramSource>; diagnostics: SourceDiagnostic[] },
  destination: string,
  options: LegacyOptions,
): Promise<number> {
  const result = await buildDrawing(source, options);
  await mkdir(dirname(destination), { recursive: true });
  await mkdir(destination);
  await writeFile(
    join(destination, "source.map.json"),
    JSON.stringify(source, null, 2) + "\n",
    { flag: "wx" },
  );
  await writeFile(
    join(destination, source.id + ".excalidraw"),
    JSON.stringify(result.scene, null, 2) + "\n",
    { flag: "wx" },
  );
  await writeFile(
    join(destination, source.id + ".png"),
    Buffer.from(result.png, "base64"),
    { flag: "wx" },
  );
  await writeFile(
    join(destination, "diagnostics.json"),
    JSON.stringify(
      {
        diagnostics: [...diagnostics, ...result.diagnostics],
        checks: result.checks,
      },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
  process.stdout.write(
    JSON.stringify({ output: destination, ...result.checks, diagnostics: [...diagnostics, ...result.diagnostics] }) + "\n",
  );
  return 0;
}
