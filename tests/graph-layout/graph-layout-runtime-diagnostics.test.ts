import { expect, it } from 'vitest';
import { initializeLayoutRuntime } from '../../src/graph-layout/engines-core.js';

it('exposes the actual initialization cause, including nested codes and cleanup errors', async () => {
  const missing = Object.assign(new Error('snapshot disappeared'), { code: 'ENOENT' });
  const load = new Error('loading prepared WASM failed', { cause: missing });
  const failure = new AggregateError([load, new Error('snapshot cleanup denied')], 'initialization and cleanup failed', { cause: load });
  const error = await initializeLayoutRuntime('diagnostic-test', async () => { throw failure; }).catch(error => error);
  expect(error.code).toBe('LAYOUT_RUNTIME_INITIALIZATION_FAILED');
  expect(error.cause).toBe(failure);
  expect(error.message).toContain('snapshot disappeared');
  expect(error.message).toContain('ENOENT');
  expect(error.message).toContain('snapshot cleanup denied');
  expect(error.message).not.toContain('Install the exact optional peers');
});
