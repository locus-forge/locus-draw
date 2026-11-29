import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [moduleRoot, extension] = process.argv.slice(2);
assert.equal(process.platform, "win32");
assert.ok(extension === "js" || extension === "ts");
const load = name => import(pathToFileURL(resolve(moduleRoot, name + "." + extension)).href);
const { renderPlantumlPages, writeDotGuard } = await load("plantuml-transfer/runner");
const { publish } = await load("standalone/node/publish");
const work = await mkdtemp(join(tmpdir(), "Draw Windows 100% "));
const source = join(work, "request graph.puml");
await writeFile(source, "@startdot\ndigraph Request {\n  Client -> API;\n}\n@enddot\n");
const { pages } = await renderPlantumlPages(source);
assert.equal(pages.length, 1);
assert.match(pages[0].svg, /Client/);
assert.match(pages[0].svg, />API</);

// Exercise the same launcher PlantUML receives, with cmd.exe parsing its arguments.
const records = join(work, "worker records.jsonl");
await writeDotGuard(work, records, process.env.GRAPHVIZ_DOT);
function guard(input) {
  const run = spawnSync(process.env.ComSpec, ["/d", "/c", "dot-guard.cmd", "-Tsvg"], {
    cwd: work, input, encoding: "utf8", timeout: 30000,
  });
  if (run.error) throw run.error;
  return run;
}
const allowed = guard("digraph { Client -> API }");
assert.equal(allowed.status, 0, allowed.stderr);
assert.match(allowed.stdout, /<svg/);
// A missing executable makes accidental forwarding distinguishable from a policy refusal.
await writeDotGuard(work, records, join(work, "unused-dot.exe"));
const refused = guard('digraph { graph [fontpath="fonts"]; Client -> API }');
assert.equal(refused.status, 3, refused.stderr);
assert.deepEqual(JSON.parse((await readFile(records, "utf8")).trim()), { attribute: "fontpath" });

const output = join(work, "published set");
await publish(output, [["result.txt", "original"]]);
await assert.rejects(publish(output, [["result.txt", "replacement"]]),
  error => error.diagnostics?.some(item => item.code === "OUTPUT_EXISTS"));
assert.equal(await readFile(join(output, "result.txt"), "utf8"), "original");
assert.deepEqual(await readdir(output), ["result.txt"]);
console.log(extension + ": native PlantUML, cmd.exe, Graphviz, refusal and existing output passed.");
