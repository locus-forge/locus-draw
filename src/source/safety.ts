import type { JsonValue, SourceDiagnostic, SourceReporter } from './types.js';

// Input hygiene is separate from model semantics. No network or filesystem I/O.
export const SOURCE_JSON_LIMITS = Object.freeze({
  inputCharacters: 2_000_000,
  depth: 32,
  values: 100_000,
});

const reservedKeys = new Set<unknown>(['__proto__', 'prototype', 'constructor']);
export const isReservedKey = (key: unknown) => reservedKeys.has(key);
export const pointer = (path: string, key: unknown) => `${path}/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`;

// Accessors, cycles and non-JSON objects are rejected before domain validation.
// This avoids executing getters or freezing the caller's own mutable state.
export function copyJson(input: unknown, report: SourceReporter): JsonValue | undefined {
  const ancestors = new Set();
  let values = 0;
  let characters = 0;
  let invalid = false;
  const reject = (code: string, path: string, message: string) => {
    report(code, path, message);
    invalid = true;
  };
  function copy(value: unknown, path: string, depth: number): JsonValue {
    values += 1;
    if (depth > SOURCE_JSON_LIMITS.depth || values > SOURCE_JSON_LIMITS.values) {
      reject('INPUT_LIMIT', path, 'JSON input exceeds the depth or value limit.');
      return null;
    }
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      characters += value.length;
      if (characters > SOURCE_JSON_LIMITS.inputCharacters) reject('INPUT_LIMIT', path, 'JSON input exceeds the character limit.');
      return value;
    }
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value !== 'object') {
      reject('JSON_VALUE_REQUIRED', path, 'Only finite JSON values are supported.');
      return null;
    }
    if (ancestors.has(value)) {
      reject('JSON_VALUE_REQUIRED', path, 'Cyclic JSON input is not supported.');
      return null;
    }
    const array = Array.isArray(value);
    const prototype = Object.getPrototypeOf(value);
    if ((array && prototype !== Array.prototype) || (!array && prototype !== Object.prototype && prototype !== null)) {
      reject('JSON_VALUE_REQUIRED', path, 'Objects must be plain JSON records.');
      return null;
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(descriptors);
    if (keys.length > SOURCE_JSON_LIMITS.values - values || (array && value.length > SOURCE_JSON_LIMITS.values - values)) {
      reject('INPUT_LIMIT', path, 'JSON container exceeds the value limit.');
      return null;
    }
    const result: Record<string, JsonValue> | JsonValue[] = array ? [] : {};
    ancestors.add(value);
    for (const key of keys) {
      if (array && key === 'length') continue;
      const childPath = typeof key === 'string' ? pointer(path, key) : path;
      const descriptor = Reflect.get(descriptors, key) as PropertyDescriptor;
      if (typeof key !== 'string' || isReservedKey(key) || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
        reject('JSON_VALUE_REQUIRED', childPath, 'JSON keys must be safe enumerable data properties.');
        continue;
      }
      if (array && (!/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length)) {
        reject('JSON_VALUE_REQUIRED', childPath, 'Arrays cannot contain named properties.');
        continue;
      }
      characters += key.length;
      if (characters > SOURCE_JSON_LIMITS.inputCharacters) {
        reject('INPUT_LIMIT', childPath, 'JSON input exceeds the character limit.');
        break;
      }
      (result as Record<string, JsonValue>)[key] = copy(descriptor.value, childPath, depth + 1);
      if (values > SOURCE_JSON_LIMITS.values || characters > SOURCE_JSON_LIMITS.inputCharacters) break;
    }
    if (array && Object.keys(descriptors).length !== value.length + 1) {
      reject('JSON_VALUE_REQUIRED', path, 'Sparse arrays are not supported.');
    }
    ancestors.delete(value);
    return result;
  }
  let value;
  try {
    value = copy(input, '', 0);
  } catch {
    reject('JSON_VALUE_REQUIRED', '', 'Input could not be read as plain JSON data.');
  }
  return invalid ? undefined : value;
}

export function isPortablePath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512
      || /[\\:%?#<>"|*\u0000-\u001f\u007f]/u.test(value)) return false;
  const segments = value.split('/');
  return segments.every((part) => part.length > 0 && part !== '.' && part !== '..'
    && part.trim() === part && !part.endsWith('.')
    && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));
}

export function isPlainText(value: unknown): value is string {
  return typeof value === 'string' && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)
    && !/<\s*(?:\/?\s*[a-z][^>]*|![^>]*|\?[^>]*)>/i.test(value);
}

/** CommonMark accepts every text syntax; HTML is stored as text, not executed. */
export function isMarkdownText(value: unknown): value is string {
  return typeof value === 'string' && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(value);
}

// Run only after JSON.parse succeeds. Native parsing hides duplicate catalog
// keys, so scan valid JSON tokens to reject accidental last-write-wins identity.
export function duplicateJsonKeys(json: string): SourceDiagnostic[] {
  const tokens = /"(?:\\.|[^"\\])*"|[{}\[\]:,]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g;
  const stack: { path: string; array: boolean; index: number; expectingKey: boolean; keys: Set<string>; key?: string }[] = [];
  const diagnostics: SourceDiagnostic[] = [];
  function valuePath() {
    const parent = stack.at(-1);
    if (!parent) return '';
    return pointer(parent.path, parent.array ? parent.index : parent.key);
  }
  function consumeValue() {
    const parent = stack.at(-1);
    if (parent?.array) parent.index += 1;
  }
  for (const [token] of json.matchAll(tokens)) {
    const parent = stack.at(-1);
    if (token === '{' || token === '[') {
      const path = valuePath();
      consumeValue();
      stack.push({ path, array: token === '[', index: 0, expectingKey: token === '{', keys: new Set() });
      if (stack.length > SOURCE_JSON_LIMITS.depth + 1) return [{ code: 'INPUT_LIMIT', path, message: 'JSON input exceeds the depth limit.' }];
    } else if (token === '}' || token === ']') stack.pop();
    else if (token === ',') {
      if (parent && !parent.array) parent.expectingKey = true;
    } else if (token !== ':') {
      if (parent?.expectingKey && !parent.array) {
        const key = JSON.parse(token);
        if (parent.keys.has(key)) diagnostics.push({ code: 'DUPLICATE_KEY', path: pointer(parent.path, key), message: 'JSON object keys, including catalog IDs, must not be repeated.' });
        parent.keys.add(key);
        parent.key = key;
        parent.expectingKey = false;
      } else consumeValue();
    }
    if (diagnostics.length === 100) break;
  }
  return diagnostics;
}
