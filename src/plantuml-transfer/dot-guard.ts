/**
 * The `dot` that Draw gives PlantUML with `--dot-path`. It checks the DOT text
 * PlantUML actually sends to Graphviz, after PlantUML's preprocessor has built
 * it, so an attribute name assembled from variables is seen too.
 *
 * Run as `node dot-guard.js <record-file> <real-dot> [dot arguments...]`.
 * Every refusal and every failure is appended to `<record-file>` as one JSON
 * line, because PlantUML turns a failed `dot` into an image and exits 0:
 *
 * - `{"attribute": name}`: the DOT sets `image`, `shapefile`, `imagepath` or
 *   `fontpath` ({@link dotFileAttribute}); Graphviz is not run, exit code 3;
 * - `{"ambiguous": what}`: a string or HTML label never ends, or the text has
 *   a NUL character, so the DOT cannot be read the way dot reads it; exit
 *   code 3;
 * - `{"failure": "missing"}`: there is no real `dot`;
 * - `{"failure": reason}`: the real `dot` did not start, exited with a code
 *   other than 0 or was stopped by a signal.
 *
 * With `-V` (PlantUML asks for the version first) the real `dot` runs as is;
 * otherwise clean DOT from stdin goes to it with the same arguments and
 * `SERVER_NAME` set. Its output and exit code are passed on.
 *
 * The runner selects the compiled worker in the package and uses local tsx
 * for the TypeScript worker in a source checkout.
 */
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { dotFileAttribute } from './dot-lexicon.js';

const [records, dot, ...args] = process.argv.slice(2);

type DotGuardRecord = { attribute: string } | { ambiguous: string } | { failure: string };
function record(entry: DotGuardRecord) {
  appendFileSync(records, `${JSON.stringify(entry)}\n`);
}

function runDot(dotArgs: string[], input?: Buffer) {
  if (!dot) {
    record({ failure: 'missing' });
    process.stderr.write('locus-draw: Graphviz dot was not found (GRAPHVIZ_DOT or dot on PATH).\n');
    process.exit(1);
  }
  const child = spawn(dot, dotArgs, {
    stdio: [input ? 'pipe' : 'inherit', 'inherit', 'inherit'],
    env: { ...process.env, SERVER_NAME: process.env.SERVER_NAME || 'locus-draw' },
  });
  child.once('error', (error) => {
    record({ failure: `${dot} did not start: ${error.message}` });
    process.exit(1);
  });
  child.once('close', (code, signal) => {
    if (signal) record({ failure: `${dot} was stopped by ${signal}` });
    else if (code !== 0) record({ failure: `${dot} ${dotArgs.join(' ')} exited with code ${code}` });
    process.exit(code ?? 1);
  });
  if (input) child.stdin?.end(input);
}

if (!records || dot === undefined) {
  process.stderr.write('usage: dot-guard <record-file> <real-dot> [dot arguments]\n');
  process.exit(2);
} else if (args.includes('-V')) {
  runDot(args);
} else {
  const chunks: Buffer[] = [];
  process.stdin.on('data', (chunk: Buffer) => chunks.push(chunk));
  process.stdin.once('end', () => {
    const input = Buffer.concat(chunks);
    const found = dotFileAttribute(input.toString('utf8'));
    if (found) {
      record(found.ambiguous ? { ambiguous: found.name } : { attribute: found.name });
      process.stderr.write(`locus-draw: refused ${found.ambiguous ? found.name : `the Graphviz attribute ${found.name}`}\n`);
      process.exit(3);
    }
    runDot(args, input);
  });
}
