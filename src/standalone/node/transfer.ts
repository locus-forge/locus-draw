import { stat } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { DrawSourceError } from "../../source/index.js";
import {
  confirmDetails, convertPlantumlSvg, detailsCallFailure, detailsOf, placeOnGrid, recordsByPage, renderPlantumlPages, scanDrawRecords,
  type DrawRecordScan,
} from "../../plantuml-transfer/index.js";
import { publish } from "./publish.js";
import { checkBrowserOptions, withExportPage, type BrowserOptions } from "./exportSession.js";

const SOURCE_LIMIT = 4 * 1024 * 1024;
function hasErrorCode(error: unknown, ...codes: string[]): boolean {
  return error instanceof Error && "code" in error && typeof error.code === "string"
    && codes.includes(error.code);
}
const fail = (code: string, path: string, message: string) => new DrawSourceError([{ code, path, message }]);

/** Read a PNG's pixel size from its IHDR chunk. */
const pngSize = (bytes: Buffer) => ({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });

/**
 * `locus-draw build` in the transfer mode: run the installed PlantUML, turn
 * every page's SVG into an editable scene, and export each scene's PNG from
 * the prebuilt export page after official `restore`.
 *
 * `'draw:` records in the source move named elements on each page's grid
 * before the browser step; a page without records is transferred unchanged.
 * `LM_Details` and `LM_Sources` comments give named elements details and
 * sources, written as `<stem>.details.json` for each page that has them and
 * confirmed against the exported scene.
 *
 * Every refusal (arguments, existing output, browser options, missing
 * PlantUML, refused include, PlantUML error, raster page, unsupported SVG,
 * Draw record, changed restore, unbound details) happens before the output
 * directory exists; a malformed details record is refused before PlantUML runs.
 * Pages are written as `<stem>.excalidraw`, `<stem>.png`, optional `<stem>.svg` and
 * `<stem>.grid.json` (and `<stem>.details.json`), then `<stem>_001.*` and so
 * on in source order, the names PlantUML gives its own pages.
 */
export async function transferBuild(
  source: string,
  { outDir, out, style, plantumlPath, chromiumPath, timeoutMs = 60000, svg }: BrowserOptions & { outDir?: string; out?: string; plantumlPath?: string; style?: "default" | "handwritten"; svg?: boolean },
): Promise<number> {
  if (!outDir || out)
    throw fail("CLI_ARGUMENT", "/out-dir", "build requires --out-dir and does not accept --out.");
  const destination = resolve(outDir);
  try {
    await stat(destination);
    throw fail("OUTPUT_EXISTS", "/out-dir", "Use a new output directory.");
  } catch (error) {
    if (!hasErrorCode(error, "ENOENT")) throw error;
  }
  const browser = { chromiumPath, timeoutMs };
  await checkBrowserOptions(browser);
  const sourcePath = resolve(source);
  const info = await stat(sourcePath);
  if (!info.isFile() || info.size > SOURCE_LIMIT)
    throw fail("SOURCE_SIZE", "/source", "Source must be a regular file of at most 4 MiB.");

  let scan: DrawRecordScan | undefined;
  const rendered = await renderPlantumlPages(sourcePath, {
    plantumlPath,
    timeoutMs: browser.timeoutMs,
    // A malformed details record stops the build before PlantUML; 'draw: records are refused with their pages below.
    inspect: ({ text, origins }) => {
      scan = scanDrawRecords(text, origins);
      if (scan.forms.length) throw new DrawSourceError(scan.forms);
    },
  }).catch((error: unknown) => {
    throw detailsCallFailure(error, scan);
  });
  // A successful render always calls inspect on the expanded input.
  const records = recordsByPage(scan!, rendered.pages.length);
  const transfers = rendered.pages.map(({ page, file, svg }) => {
    const name = basename(file, ".svg");
    const scene = `${name}.excalidraw`;
    const placed = placeOnGrid(convertPlantumlSvg(svg, { page, style }), records.get(page), { pageNumber: page, scene });
    const details = detailsOf(placed.page, records.get(page)?.details, { pageNumber: page, scene });
    return { page, name, transfer: placed.page, grid: placed.grid, details, placementDiagnostics: placed.diagnostics };
  });
  const exported = await withExportPage({ ...browser, entry: "__drawTransfer" }, async (call) => {
    const results = [];
    for (const item of transfers) results.push(await call({ page: item.transfer, svg }));
    return results;
  });

  const diagnostics = [...rendered.diagnostics, ...transfers.flatMap((item) => [...item.transfer.diagnostics, ...item.placementDiagnostics])];
  const pages = transfers.map((item, index) => {
    const renderedPage = exported[index];
    const png = Buffer.from(renderedPage.png, "base64");
    const svgFile = renderedPage.svg === undefined ? undefined : { name: `${item.name}.svg`, content: renderedPage.svg };
    if (item.details) confirmDetails(item.details, renderedPage.scene);
    return {
      png, svgFile, scene: renderedPage.scene, grid: item.grid, details: item.details?.report,
      checks: {
        page: item.page,
        diagramType: item.transfer.diagramType,
        scene: `${item.name}.excalidraw`,
        png: `${item.name}.png`,
        ...(svgFile ? { svg: svgFile.name } : {}),
        grid: `${item.name}.grid.json`,
        ...(item.details ? { details: `${item.name}.details.json`, detailsElements: item.details.report.elements.length } : {}),
        elements: renderedPage.checks.elements,
        pngBytes: png.length,
        ...pngSize(png),
        ...item.transfer.stats,
      },
    };
  });
  const checks = {
    mode: "transfer",
    plantumlVersion: rendered.plantuml.version,
    rendererVersion: exported[0].checks.rendererVersion,
    officialScene: true,
    officialRestore: true,
    pages: pages.map((page) => page.checks),
  };
  await publish(destination, [
    ...pages.flatMap((page): Array<readonly [string, string | Buffer]> => [
      [page.checks.scene, JSON.stringify(page.scene, null, 2) + "\n"], [page.checks.png, page.png],
      ...(page.svgFile ? [[page.svgFile.name, page.svgFile.content] as const] : []),
      [page.checks.grid, JSON.stringify(page.grid, null, 2) + "\n"],
      ...(page.checks.details ? [[page.checks.details, JSON.stringify(page.details, null, 2) + "\n"] as const] : []),
    ]),
    ["diagnostics.json", JSON.stringify({ diagnostics, checks }, null, 2) + "\n"],
  ]);
  process.stdout.write(JSON.stringify({
    output: destination,
    mode: checks.mode,
    plantumlVersion: checks.plantumlVersion,
    rendererVersion: checks.rendererVersion,
    pages: pages.map(({ checks: page }) => ({
      page: page.page, scene: page.scene, png: page.png, grid: page.grid,
      ...(page.svg ? { svg: page.svg } : {}), ...(page.details ? { details: page.details } : {}),
    })),
    diagnostics,
  }) + "\n");
  return 0;
}
