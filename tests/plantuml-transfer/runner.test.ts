import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, open, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  convertPlantumlSvg, expandIncludes, findPlantuml, plantumlEnvironment, renderPlantumlPages, type PlantumlExecutable,
} from '../../src/plantuml-transfer/index.js';
import { dotFileAttribute, readAdmitted, stripComments, type AdmissionFs } from '../../src/plantuml-transfer/includes.js';
import { dotFileAttributeNames } from '../../src/plantuml-transfer/dot-lexicon.js';
import { reportedPages } from '../../src/plantuml-transfer/runner.js';

const FIXTURES = join(import.meta.dirname, '../fixtures/plantuml-transfer');
let root: string;
const write = async (path: string, text: string) => {
  await mkdir(join(root, path, '..'), { recursive: true });
  await writeFile(join(root, path), text);
  return join(root, path);
};
const diagram = (body: string) => `@startuml\n${body}\n@enduml\n`;
const diagnosticsOf = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    return (error as { diagnostics?: Array<Record<string, unknown>> }).diagnostics ?? [{ message: (error as Error).message }];
  }
  return [];
};

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'draw-plantuml-includes-'));
  await write('src/part.iuml', 'Bob -> Alice : part\n!startsub BLOCK\nBob -> Dan : block\n!endsub\n');
  await write('src/blocks.iuml', '@startuml\nBob -> Fay : first block\n@enduml\n@startuml\nBob -> Gil : second block\n@enduml\n');
  await write('src/sub/p2.iuml', 'Bob -> Carol : sub\n');
  await write('src/sub/back.iuml', '!include ../part.iuml\n');
  await write('src/sub/escape.iuml', '!include ../../other/x.iuml\n');
  await write('other/x.iuml', 'Bob -> Eve : other\n');
  await write('src2/y.iuml', 'Bob -> Mallory : prefix\n');
  await write('resources/style.iuml', 'skinparam shadowing false\n');
  await symlink(join(root, 'other'), join(root, 'src/link'));
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('PlantUML include expansion: Draw reads every local file', () => {
  const roots = () => ({ sourceDir: join(root, 'src'), resourceDirs: [join(root, 'resources')] });
  const expand = async (body: string, name = 'main.puml') => expandIncludes(await write(`src/${name}`, diagram(body)), roots());

  it('inlines the source directory, its subdirectories and Draw resources, and leaves the standard library to PlantUML', async () => {
    const result = await expand('!include <C4/C4_Container>\n!include part.iuml\n!include sub/p2.iuml\n!include_once sub/back.iuml\n!include style.iuml\n!includesub part.iuml!BLOCK\n!include blocks.iuml');
    expect(result.files.map(file => file.slice(file.lastIndexOf('/') + 1))).toEqual(['main.puml', 'part.iuml', 'p2.iuml', 'back.iuml', 'style.iuml', 'blocks.iuml']);
    expect(result.text.split('\n')).toEqual([
      '@startuml', '!include <C4/C4_Container>',
      'Bob -> Alice : part', '!startsub BLOCK', 'Bob -> Dan : block', '!endsub',
      'Bob -> Carol : sub',
      'Bob -> Alice : part', '!startsub BLOCK', 'Bob -> Dan : block', '!endsub',
      'skinparam shadowing false',
      'Bob -> Dan : block',
      'Bob -> Fay : first block',
      '@enduml',
    ]);
    // Each line keeps its origin for PlantUML's line-numbered errors.
    expect(result.origins[6]).toEqual({ sourcePath: join(await realpath(join(root, 'src')), 'sub/p2.iuml'), line: 1 });
    expect(result.origins).toHaveLength(result.text.split('\n').length);
    expect(result.diagnostics).toEqual([]);
  });

  it('inlines the file at every include directive, as PlantUML 1.2026.6 includes it each time', async () => {
    const result = await expand('!include_once style.iuml\n!include_once style.iuml\n!include style.iuml\n!include_many style.iuml');
    expect(result.text.split('\n').filter(line => line === 'skinparam shadowing false')).toHaveLength(4);
    expect(result.repeated).toEqual([await realpath(join(root, 'resources/style.iuml'))]);
    // The text stands where the directive stood, so PlantUML's !if decides whether it counts.
    const branch = await expand('!if (0)\n!include_once style.iuml\n!endif\n!include_once style.iuml', 'branch.puml');
    expect(branch.text.split('\n')).toEqual(['@startuml', '!if (0)', 'skinparam shadowing false', '!endif', 'skinparam shadowing false', '@enduml']);
  });

  const refusals: Array<[string, string, RegExp]> = [
    ['a function called by a computed name', '!$d = %call_user_func("%load" + "_json", "x.json")', /computed function name/],
    ['a procedure called by a variable name', '!$p = "show"\n%invoke_procedure($p)', /computed function name/],
    ['a file function called by its literal name', '!$d = %call_user_func("%load_json", "x.json")', /load_json/],
    ['a computed call with a space in a directive', '!$d = %call_user_func ("%load" + "_json", "x.json")', /computed function name/],
    ['a parent-directory escape', '!include ../other/x.iuml', /source directory/],
    ['a sibling directory sharing the prefix', '!include ../src2/y.iuml', /source directory/],
    ['an absolute path elsewhere', `!include ${'<root>'}/other/x.iuml`, /source directory/],
    ['an HTTPS include', '!include https://example.com/x.iuml', /Network/],
    ['!includeurl', '!includeurl https://example.com/x.iuml', /Network/],
    ['a path built from a variable', '!$p = "part.iuml"\n!include $p', /literal/],
    ['a path built from a function', '!include %dirpath()/part.iuml', /literal/],
    ['a standard library name leaving the library', '!include <../../etc/x>', /library/],
    ['a symlink out of the source directory', '!include link/x.iuml', /resolves outside/],
    ['an escape inside an included file', '!include sub/escape.iuml', /source directory/],
    ['a diagram selected with file!N', '!include blocks.iuml!1', /file!N/],
    ['!includedef', '!includedef part.iuml', /includedef/],
    ['!import', '!import lib.zip', /import/],
    ['a local theme', '!theme mine from ../themes', /theme/],
    ['%load_json', '!$data = %load_json("data.json")', /load_json/],
    ['%load_json with a computed path', '!$data = %load_json(%dirpath() + "/../x.json")', /load_json/],
    ['%file_exists', '!$there = %file_exists("part.iuml")', /file_exists/],
    ['an image from a file', 'Bob -> Alice : <img:pic.png>', /img/],
    ['a Graphviz image', '@enduml\n@startdot\ndigraph g {\n  a [image="pic.png"]\n}\n@enddot\n@startuml', /image/],
    ['a Graphviz shape file in a digraph body', '@enduml\n@startuml\ndigraph g {\n  a [shapefile="x.ps"]\n}', /shapefile/],
  ];
  for (const [name, body, message] of refusals) {
    it(`refuses ${name} and names it`, async () => {
      const text = body.replace('<root>', root);
      const diagnostics = await diagnosticsOf(expand(text, `refuse-${name.replace(/\W+/g, '-')}.puml`));
      expect(diagnostics).toEqual([expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', message: expect.stringMatching(message), line: expect.any(Number), sourcePath: expect.any(String) })]);
      expect(String(diagnostics[0]!.message)).toContain('Refused: ');
    });
  }

  it('keeps !include_once to one diagram, as PlantUML does', async () => {
    const source = await write('src/once-blocks.puml', `${diagram('!include_once style.iuml\nA -> B')}${diagram('!include_once style.iuml\nC -> D')}`);
    const result = await expandIncludes(source, roots());
    expect(result.text.split('\n').filter(line => line === 'skinparam shadowing false')).toHaveLength(2);
  });

  it('leaves directives in comments, and includes it cannot find, to PlantUML', async () => {
    const body = "/'\n!include ../other/x.iuml\n!include absent.iuml\n'/\n' !include link/x.iuml\n/' !include https://example.com/x '/\n!if (0)\n!include absent.iuml\n!endif\nA -> B";
    const result = await expand(body, 'comments.puml');
    expect(result.text).toBe(diagram(body).trimEnd());
    expect(result.files).toHaveLength(1);
    // A comment ending a line, or starting one, hides what is in it.
    const inline = "A -> B : visible /' <img:pic.png> !include ../other/x.iuml '/\n/' <img:pic.png> '/ B -> A : after\n  /' indented\n<img:pic.png>\nclosed '/";
    expect((await expand(inline, 'inline-comments.puml')).text).toBe(diagram(inline).trimEnd());
    // A /' in the middle of a line that does not end with '/ is text, as in PlantUML, so what follows is read.
    expect(await diagnosticsOf(expand("A -> B : q /' unclosed <img:pic.png>", 'mid-line.puml')))
      .toEqual([expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', line: 2, message: expect.stringContaining('img') })]);
    // A comment that ends an include line stays after the included text.
    expect((await expand("!include style.iuml /' why '/", 'after-include.puml')).text.split('\n'))
      .toEqual(['@startuml', 'skinparam shadowing false', "/' why '/", '@enduml']);
    // An existing allowed file is read wherever it stands; a file outside is refused also in an inactive branch.
    expect((await expand('!if (0)\n!include style.iuml\n!endif', 'inactive.puml')).text).toContain('skinparam shadowing false');
    expect(await diagnosticsOf(expand('!if (0)\n!include ../other/x.iuml\n!endif', 'inactive-outside.puml')))
      .toEqual([expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', line: 3 })]);
  });

  it('keeps a call written as text, with a space before (, which PlantUML does not call outside a directive', async () => {
    const body = '!$name = "x"\nA -> B : Document %call_user_func ($name)\nB -> A : Document %invoke_procedure ($name)';
    expect((await expand(body, 'call-text.puml')).text).toBe(diagram(body).trimEnd());
  });

  it('cuts !includesub parts at !endsub also inside a comment, as PlantUML 1.2026.6 does', async () => {
    await write('src/commented-sub.iuml', "!startsub BASIC\n' comment\n/'\n!endsub\n'/\nA -> B : first\n!endsub\nA -> B : between\n!startsub BASIC\nA -> B : second\n!endsub\n");
    const lines = (await expand('!includesub commented-sub.iuml!BASIC', 'commented-sub.puml')).text.split('\n');
    // The comment left open in the section ends with it, as PlantUML reads a section on its own.
    expect(lines).toEqual(['@startuml', "' comment", "/'", 'A -> B : second', "'/", '@enduml']);
    await write('src/open-end.iuml', "!startsub PART\n/'\n!endsub\n'/\nA -> B : discarded\n!endsub\n");
    expect((await expand('!includesub open-end.iuml!PART\nA -> B : tail', 'open-end.puml')).text.split('\n'))
      .toEqual(['@startuml', "/'", "'/", 'A -> B : tail', '@enduml']);
    await write('src/open-file.iuml', "A -> B : frag\n/' open\n");
    expect((await expand('!include open-file.iuml\nA -> B : tail', 'open-file.puml')).text.split('\n'))
      .toEqual(['@startuml', 'A -> B : frag', "/' open", "'/", 'A -> B : tail', '@enduml']);
  });

  it('warns, without switching modes, when the source declares the legacy Draw dialect', async () => {
    const result = await expand('!include style.iuml\nLM_Profile("editorial")');
    expect(result.diagnostics).toEqual([expect.objectContaining({ code: 'TRANSFER_LEGACY_DIALECT', severity: 'warning', line: 3 })]);
  });
});

describe('PlantUML include admission: checked on the opened file before it is read', () => {
  const origin = { sourcePath: 'main.puml', line: 2 };
  const allowedRoot = async () => [await realpath(join(root, 'src'))];
  /** Node's file operations, with the handle's reads recorded and a hook before open. */
  const tracked = (beforeOpen: () => Promise<void> = async () => {}, afterOpen: () => Promise<void> = async () => {}) => {
    const reads: string[] = [];
    const fs: AdmissionFs = {
      realpath: path => realpath(path),
      stat: path => stat(path),
      open: async (path, flags) => {
        await beforeOpen();
        const handle = await open(path, flags);
        await afterOpen();
        return { stat: () => handle.stat(), close: () => handle.close(), readFile: ((options: any) => { reads.push(path); return handle.readFile(options); }) as any };
      },
    };
    return { fs, reads };
  };

  it('reads an allowed file once its identity is confirmed', async () => {
    const { fs, reads } = tracked();
    const read = await readAdmitted(join(root, 'src/part.iuml'), await allowedRoot(), origin, 'part.iuml', fs);
    expect(read?.text).toContain('Bob -> Alice : part');
    expect(reads).toHaveLength(1);
  });

  it('refuses without reading when the opened file is not the file at the allowed real path', async () => {
    const { fs, reads } = tracked();
    const other = await stat(join(root, 'other/x.iuml'));
    const lying: AdmissionFs = { ...fs, stat: async () => ({ dev: other.dev, ino: other.ino }) };
    expect(await diagnosticsOf(readAdmitted(join(root, 'src/part.iuml'), await allowedRoot(), origin, 'part.iuml', lying)))
      .toEqual([expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', line: 2, message: expect.stringContaining('path changed') })]);
    expect(reads).toEqual([]);
  });

  it('refuses without reading when a directory on the path is swapped for a link outside between the check and open', async () => {
    await write('src/swap/doc.iuml', 'INSIDE\n');
    await write('outside-swap/doc.iuml', 'OUTSIDE-SECRET\n');
    const dir = join(root, 'src/swap'), parked = join(root, 'src/swap.parked');
    const { fs, reads } = tracked(async () => {
      await rename(dir, parked);
      await symlink(join(root, 'outside-swap'), dir);
    }, async () => {
      await rm(dir);
      await rename(parked, dir);
    });
    expect(await diagnosticsOf(readAdmitted(join(dir, 'doc.iuml'), await allowedRoot(), origin, 'swap/doc.iuml', fs)))
      .toEqual([expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', message: expect.stringContaining('path changed') })]);
    expect(reads).toEqual([]);
  });

  it('refuses a final link swapped in before open, since open does not follow it', async () => {
    await write('src/final/doc.iuml', 'INSIDE\n');
    const file = join(root, 'src/final/doc.iuml');
    const { fs, reads } = tracked(async () => {
      await rm(file);
      await symlink(join(root, 'other/x.iuml'), file);
    });
    expect(await diagnosticsOf(readAdmitted(file, await allowedRoot(), origin, 'final/doc.iuml', fs)))
      .toEqual([expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', message: expect.stringContaining('regular file') })]);
    expect(reads).toEqual([]);
  });
});

describe('Graphviz file attributes in DOT text', () => {
  it('finds an attribute name, bare or quoted, in any case, and nothing inside strings, HTML labels or comments', () => {
    expect(dotFileAttribute('digraph { a [image="x.png"] }')).toMatchObject({ name: 'image' });
    expect(dotFileAttribute('digraph { a ["shapefile" = "x.ps"] }')).toMatchObject({ name: 'shapefile' });
    expect(dotFileAttribute('digraph { imagepath="/etc"; a }')).toMatchObject({ name: 'imagepath' });
    expect(dotFileAttribute('digraph { a [image /* a comment */ = "x.png"] }')).toMatchObject({ name: 'image' });
    expect(dotFileAttribute('digraph { a ["ima" + "ge"="x.png"] }')).toMatchObject({ name: 'image' });
    expect(dotFileAttribute('digraph { graph [fontpath="/etc"]; a }')).toMatchObject({ name: 'fontpath' });
    // # inside a string or an HTML label is not a comment.
    expect(dotFileAttribute('digraph { a [label="# x", image="y.png"] }')).toMatchObject({ name: 'image' });
    expect(dotFileAttribute('digraph { a [label=<<b>#</b>>, image="y.png"] }')).toMatchObject({ name: 'image' });
    for (const text of [
      'digraph { a -> b [label="image=field"] }',
      'digraph { a [label="say \\"image=x\\" twice"] }',
      'digraph { a [label=<<b>image=x</b> <i>shapefile="y"</i>>] }',
      'digraph { // image=x\n /* fontpath=y */ a }',
      '# imagepath=z\ndigraph { a }',
      'digraph { image -> b; a [label=image] }',
      'digraph { a [préimage="x"]; b [image_x="y", ximage="z"] }',
      'digraph { a [Image="x", FontPath="/etc"] }',
      'digraph { a -> b; # image=illustration\n c }',
      'digraph { a -> b; // %call_user_func ($x)\n }',
      'digraph { a [label="a" + "image=x"] }',
    ]) expect(dotFileAttribute(text), text).toBeUndefined();
  });
});

// The DOT inputs whose string ends Graphviz decides by its escapes: `\\` is one element, `\"` is a quote.
const ESCAPES = [
  String.raw`digraph g { a [label="x\\" fontpath="/tmp"] }`,
  String.raw`digraph g { a [label="x\\\\" image="x.png"] }`,
  String.raw`digraph g { a [label="x\"" fontpath="/tmp"] }`,
  String.raw`digraph g { a [label="x\" fontpath=\"/tmp" ] }`,
  String.raw`digraph g { a [label="x\\" + "y", fontpath="/tmp"] }`,
  'digraph g { a [label="a\\\nb", image="x.png"] }',
  String.raw`digraph g { a [label="c:\\dir\\", shapefile="x.ps"] }`,
  String.raw`digraph g { a [label="say \"image=x\"" ] }`,
  // Quoted and HTML strings joined with + in any mix, across lines and comments.
  'digraph g { a ["font"+<path>="/tmp/x"] }',
  'digraph g { a [<font>+"path"="/tmp/x"] }',
  'digraph g { a [<font>+<path>="/tmp/x"] }',
  'digraph g { a [<font> + <path>="/tmp/x"] }',
  'digraph g { a ["font"\n+\n"path"="/tmp/x"] }',
  'digraph g { a ["font" /* c */ + /* d */ "path"="/tmp/x"] }',
  'digraph g { a ["font" // c\n + "path"="/tmp/x"] }',
  'digraph g { a ["ima" + "ge" + <path>="/tmp"] }',
  'digraph g { a [label=<a>+<b>, image="x.png"] }',
  'digraph g { a [<image>="x.png", label="x"+<y>] }',
  'digraph g { a [image /* a=b */ = "x.png", shape<x>=1, fontpath="/tmp"] }',
  'digraph g { graph [<image>+"path"="/tmp"]; a -> b [<shape>+<file>="x.ps"] }',
];
describe('Graphviz string escapes', () => {
  it('ends a string where Graphviz 15 does, so no file attribute hides behind \\\\"', () => {
    expect(dotFileAttribute(ESCAPES[0]!)).toMatchObject({ name: 'fontpath' });
    expect(dotFileAttribute(ESCAPES[1]!)).toMatchObject({ name: 'image' });
    expect(dotFileAttribute(ESCAPES[2]!)).toMatchObject({ name: 'fontpath' });
    expect(dotFileAttribute(ESCAPES[3]!)).toBeUndefined();
    expect(dotFileAttribute(ESCAPES[7]!)).toBeUndefined();
    expect(dotFileAttribute('digraph g { a [label="never ends] }')).toMatchObject({ ambiguous: true });
    expect(dotFileAttribute('digraph g { a [label=<<b>never ends] }')).toMatchObject({ ambiguous: true });
    expect(dotFileAttribute('digraph g { a ["font"+<path>="/tmp/x"] }')).toMatchObject({ name: 'fontpath' });
    expect(dotFileAttribute('digraph g { a [<font> + <path>="/tmp/x"] }')).toMatchObject({ name: 'fontpath' });
    expect(dotFileAttribute('digraph g { a ["font"+<path') ).toMatchObject({ ambiguous: true });
    // Graphviz drops a line from a NUL on, so what follows a NUL is read differently: refused.
    expect(dotFileAttribute('digraph G {\na \u0000/*\nb [fontpath="fonts"]\n# */\n}')).toMatchObject({ name: 'a NUL character', ambiguous: true });
    expect(dotFileAttribute('digraph G { a [label="x\u0000"] }')).toMatchObject({ ambiguous: true });
  });

  const dot = spawnSync('dot', ['-V']).status === 0 ? 'dot' : undefined;
  it.skipIf(!dot)('finds the same set of file attributes that dot itself parses from each input (dot -Tjson0)', () => {
    const FILE_ATTRIBUTES = ['image', 'shapefile', 'imagepath', 'fontpath'];
    let compared = 0;
    for (const input of ESCAPES) {
      const parsed = spawnSync(dot!, ['-Tjson0'], { input, encoding: 'utf8', env: { ...process.env, SERVER_NAME: 'locus-draw' } });
      const found = new Set(dotFileAttributeNames(input));
      if (parsed.status !== 0) {
        // dot refuses the input itself; Draw may refuse it too, but must not miss an attribute it would read.
        continue;
      }
      const graph = JSON.parse(parsed.stdout) as Record<string, unknown> & { objects?: Array<Record<string, unknown>>; edges?: Array<Record<string, unknown>> };
      const seen = new Set([graph, ...(graph.objects ?? []), ...(graph.edges ?? [])].flatMap(object => FILE_ATTRIBUTES.filter(name => name in object)));
      expect([...found].sort(), input).toEqual([...seen].sort());
      compared += 1;
    }
    expect(compared).toBeGreaterThanOrEqual(18);
  });
});

describe('the dot guard PlantUML runs as dot', () => {
  const TSX = createRequire(import.meta.url).resolve('tsx/cli');
  const GUARD = join(import.meta.dirname, '../../src/plantuml-transfer/dot-guard.ts');
  const guard = async (input: string, args: string[]) => {
    const dir = await mkdtemp(join(tmpdir(), 'draw dot guard-'));
    // A stand-in for Graphviz that echoes its arguments and input.
    const dot = join(dir, 'dot');
    await writeFile(dot, '#!/bin/sh\necho "args: $* server: $SERVER_NAME"\ncat\n', { mode: 0o755 });
    const refusals = join(dir, 'refusals.jsonl');
    const result = spawnSync(process.execPath, [TSX, GUARD, refusals, dot, ...args], { cwd: dir, input, encoding: 'utf8', env: { ...process.env, SERVER_NAME: '' } });
    const refused = existsSync(refusals) ? readFileSync(refusals, 'utf8') : '';
    await rm(dir, { recursive: true, force: true });
    return { ...result, refused };
  };

  it('refuses DOT with a NUL character, which dot would read differently', async () => {
    const result = await guard('digraph G {\na \u0000/*\nb [fontpath="fonts"]\n# */\n}\n', ['-Tsvg']);
    expect(result.status).toBe(3);
    expect(result.stdout).toBe('');
    expect(JSON.parse(result.refused)).toEqual({ ambiguous: 'a NUL character' });
  });

  it('refuses a file attribute in the DOT it receives, without running dot', async () => {
    for (const name of ['image', 'shapefile', 'imagepath', 'fontpath']) {
      const result = await guard(`digraph g {\n graph [${name}="x"];\n a -> b;\n}\n`, ['-Tsvg']);
      expect(result.status, name).toBe(3);
      expect(result.stdout, name).toBe('');
      expect(JSON.parse(result.refused), name).toEqual({ attribute: name });
    }
  });

  it('passes clean DOT and the version query to dot, with SERVER_NAME set', async () => {
    const result = await guard('digraph g { a [label="image=field"]; a -> b; # fontpath=x\n}\n', ['-Tsvg']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('args: -Tsvg server: locus-draw\ndigraph g { a [label="image=field"]; a -> b; # fontpath=x\n}\n');
    expect(result.refused).toBe('');
    expect((await guard('', ['-V'])).stdout).toBe('args: -V server: locus-draw\n');
  });

  it('records a missing dot and a dot that fails, which PlantUML would only draw as an image', async () => {
    const missing = spawnSync(process.execPath, [TSX, GUARD, join(root, 'missing.jsonl'), '', '-V'], { encoding: 'utf8' });
    expect(missing.status).toBe(1);
    expect(readFileSync(join(root, 'missing.jsonl'), 'utf8')).toBe('{"failure":"missing"}\n');
    const failing = join(root, 'failing-dot');
    await writeFile(failing, '#!/bin/sh\ncat > /dev/null\nexit 1\n', { mode: 0o755 });
    const failed = spawnSync(process.execPath, [TSX, GUARD, join(root, 'failed.jsonl'), failing, '-Tsvg'], { input: 'digraph g { a }', encoding: 'utf8' });
    expect(failed.status).toBe(1);
    expect(JSON.parse(readFileSync(join(root, 'failed.jsonl'), 'utf8'))).toEqual({ failure: `${failing} -Tsvg exited with code 1` });
  });
});

describe('PlantUML comments', () => {
  it('separates code from comments the way PlantUML 1.2026.6 does', () => {
    expect(stripComments("' !include x", false)).toEqual({ code: '', inBlock: false });
    expect(stripComments("A -> B : it's fine", false)).toEqual({ code: "A -> B : it's fine", inBlock: false });
    expect(stripComments("A -> B : x /' y '/", false)).toEqual({ code: 'A -> B : x ', inBlock: false, trailing: 11 });
    expect(stripComments("A : one /' a '/ two /' b '/", false)).toEqual({ code: "A : one /' a '/ two ", inBlock: false, trailing: 20 });
    expect(stripComments("A : one /' a '/ two", false)).toEqual({ code: "A : one /' a '/ two", inBlock: false });
    expect(stripComments("/' a '/ B -> C", false)).toEqual({ code: ' B -> C', inBlock: false });
    expect(stripComments("  /' opens", false)).toEqual({ code: '', inBlock: true });
    expect(stripComments("'/ not the end", true)).toEqual({ code: '', inBlock: true });
    expect(stripComments("the end '/", true)).toEqual({ code: '', inBlock: false });
  });
});

describe('PlantUML -v page log', () => {
  it('lists the files PlantUML created, their sizes when logged, and the total', () => {
    const log = [
      '(0.2 - 32 Mo) 19 Mo - Creating file: /tmp/w/svg/a.svg', '(0.3 - 32 Mo) 20 Mo - File size : 3415',
      '(0.3 - 32 Mo) 20 Mo - Creating file: /tmp/w/svg/a_001.svg', '(0.3 - 32 Mo) 20 Mo - DotString size: 70',
      '(0.4 - 56 Mo) 48 Mo - Number of image(s): 2',
    ].join('\n');
    expect(reportedPages(log)).toEqual({ files: [{ name: 'a.svg', size: 3415 }, { name: 'a_001.svg' }], total: 2 });
    expect(reportedPages('Picked up _JAVA_OPTIONS: x')).toEqual({ files: [] });
  });
});

describe('PlantUML discovery and environment', () => {
  it('refuses with PLANTUML_REQUIRED when PlantUML is missing', async () => {
    expect(await diagnosticsOf(findPlantuml({ env: { PATH: '' } }))).toEqual([expect.objectContaining({ code: 'PLANTUML_REQUIRED' })]);
    expect(await diagnosticsOf(findPlantuml({ plantumlPath: join(root, 'absent'), env: {} }))).toEqual([expect.objectContaining({ code: 'PLANTUML_REQUIRED' })]);
    expect(await diagnosticsOf(findPlantuml({ env: { LOCUS_DRAW_PLANTUML: join(root, 'src/part.iuml') } }))).toEqual([expect.objectContaining({ code: 'PLANTUML_REQUIRED' })]);
  });

  it('runs PlantUML in the SANDBOX profile, over any launcher option, with Graphviz file loading off', () => {
    const env = plantumlEnvironment({ PATH: '/bin', PLANTUML_INCLUDE_PATH: '/', 'plantuml.allowlist.path': '/', PLANTUML_SECURITY_PROFILE: 'UNSECURE',
      JAVA_TOOL_OPTIONS: '-Dplantuml.allowlist.path=/', _JAVA_OPTIONS: '-Xmx1g', PLANTUML_LIMIT_SIZE: '8192', GV_FILE_PATH: '/', SERVER_NAME: '' });
    expect(env).toEqual({ PATH: '/bin', PLANTUML_LIMIT_SIZE: '8192', PLANTUML_SECURITY_PROFILE: 'SANDBOX',
      _JAVA_OPTIONS: '-Xmx1g -DPLANTUML_SECURITY_PROFILE=SANDBOX', SERVER_NAME: 'locus-draw' });
  });
});

// Live PlantUML: skipped, with this reason, when no `plantuml` is installed (CI installs none).
let plantuml: PlantumlExecutable | undefined;
try {
  plantuml = await findPlantuml();
} catch {
  plantuml = undefined;
}
describe.skipIf(!plantuml)(plantuml ? `live PlantUML ${plantuml.version}` : 'live PlantUML: skipped, no plantuml executable on PATH or in LOCUS_DRAW_PLANTUML', () => {
  it('renders each blind scenario to an SVG whose transfer matches the committed fixture', async () => {
    for (const id of ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']) {
      const source = join(FIXTURES, `cases/case-${id}.puml`);
      const result = await renderPlantumlPages(source, { plantuml: plantuml! });
      expect(result.pages.map(page => page.page)).toEqual([1]);
      const live = convertPlantumlSvg(result.pages[0]!.svg), committed = convertPlantumlSvg(readFileSync(join(FIXTURES, `cases/case-${id}.svg`), 'utf8'));
      expect(live.stats, id).toEqual(committed.stats);
      if (plantuml!.version === '1.2026.6') expect(live.elements.map(element => element.id), id).toEqual(committed.elements.map(element => element.id));
    }
  }, 120000);

  it('returns every page and diagram in source order', async () => {
    // Named diagrams would overwrite each other's files; --ignore-startuml-filename numbers them instead.
    const source = await write('pages/pages.puml', '@startuml same\nA -> B : one\nnewpage\nB -> C : two\n@enduml\n@startuml same\nC -> D : three\n@enduml\n');
    const result = await renderPlantumlPages(source, { plantuml: plantuml!, resourceDirs: [] });
    expect(result.pages.map(page => page.file)).toEqual(['pages.svg', 'pages_001.svg', 'pages_002.svg']);
    const labels = result.pages.map(page => ['one', 'two', 'three'].filter(label => page.svg.includes(`>${label}<`)));
    expect(labels).toEqual([['one'], ['two'], ['three']]);
  }, 60000);

  it('refuses syntax errors, errors in a later diagram, raster output and an empty diagram, without leaving output', async () => {
    const cases: Array<[string, string, string]> = [
      ['syntax', diagram('foo bar baz ((('), 'PLANTUML_FAILED'],
      ['second', `${diagram('A -> B')}${diagram('B -> -> C ((')}`, 'PLANTUML_FAILED'],
      ['ditaa', readFileSync(join(FIXTURES, 'simplifications/ditaa.puml'), 'utf8'), 'PLANTUML_RASTER'],
      ['empty', '@startuml\n@enduml\n', 'PLANTUML_FAILED'],
      ['outside', diagram('!include ../other/x.iuml'), 'PLANTUML_INCLUDE_REFUSED'],
    ];
    for (const [name, text, code] of cases) {
      const source = await write(`refused/${name}.puml`, text);
      const diagnostics = await diagnosticsOf(renderPlantumlPages(source, { plantuml: plantuml!, resourceDirs: [] }));
      expect(diagnostics[0], name).toMatchObject({ code });
    }
    expect(existsSync(join(root, 'refused/syntax.svg'))).toBe(false);
    const located = await diagnosticsOf(renderPlantumlPages(join(root, 'refused/syntax.puml'), { plantuml: plantuml!, resourceDirs: [] }));
    expect(located[0]).toMatchObject({ line: 2, sourcePath: join(root, 'refused/syntax.puml') });
  }, 60000);

  it('lets the source include its own files and Draw resources through PlantUML', async () => {
    const source = await write('src/live.puml', diagram('!include style.iuml\n!include part.iuml'));
    const result = await renderPlantumlPages(source, { plantuml: plantuml!, resourceDirs: [join(root, 'resources')] });
    expect(result.pages[0]!.svg).toContain('data-qualified-name="Alice"');
    expect(result.files).toHaveLength(3);
  }, 60000);
});
