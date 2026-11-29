import { readFile } from "node:fs/promises";
import { inspectPresentation } from "../../src/geometry/index.js";

const { input, snapshot, persistedGroups } = JSON.parse(
  await readFile(process.argv[2], "utf8"),
);
const result = inspectPresentation(input, snapshot, { persistedGroups });
if (!result.valid) {
  process.stderr.write(JSON.stringify(result.diagnostics));
  process.exitCode = 1;
} else process.stdout.write(JSON.stringify(result.counts));
