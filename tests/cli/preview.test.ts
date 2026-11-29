import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

describe('native preview CLI', () => {
  it('creates the preview and packaged stub from another cwd and refuses overwrite/renderer options', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'draw-preview-'));
    const cli = fileURLToPath(new URL('../../src/bin/locus-draw.ts', import.meta.url));
    const loader = createRequire(import.meta.url).resolve('tsx');
    const run = (...args: string[]) => spawnSync(process.execPath, ['--import', loader, cli, ...args], { cwd: directory, encoding: 'utf8' });
    try {
      await writeFile(join(directory, 'input.puml'), '@startuml preview\n!include <C4/C4_Component>\n!include artifacts/locus-map.puml\ntitle Preview\nComponent(api, "API")\nLM_Details(api) <<md\n<script>literal</script>\n@enduml\nmd\n@enduml');
      const output = run('preview', '--source', 'input.puml', '--out-dir', 'result');
      expect(output.status, output.stderr).toBe(0);
      expect(await readdir(join(directory, 'result'))).toEqual(['artifacts', 'preview.preview.puml']);
      expect(await readFile(join(directory, 'result/preview.preview.puml'), 'utf8')).not.toMatch(/LM_Details|<script>/);
      expect(await readFile(join(directory, 'result/artifacts/locus-map.puml'), 'utf8')).toContain('procedure LM_Rel');
      const again = run('preview', '--source', 'input.puml', '--out-dir', 'result');
      expect(again.status).toBe(1);
      expect(again.stderr).toContain('OUTPUT_EXISTS');
      const renderer = run('preview', '--source', 'input.puml', '--out-dir', 'other', '--chromium', 'unused');
      expect(renderer.status).toBe(1);
      expect(await readdir(directory)).not.toContain('other');
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
