/** Bundle a source module for one channel and import the result (no extra test deps). */
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { platformPlugin } from '../scripts/platform-plugin.mjs';

export const web = join(dirname(fileURLToPath(import.meta.url)), '..');

export async function bundle(entry, channel = 'stable', options = {}) {
  const result = await build({
    stdin: { contents: entry, resolveDir: join(web, 'src'), loader: 'ts' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    define: { __CHANNEL__: JSON.stringify(channel), __VERSION__: '"0.0.0-test"' },
    plugins: [platformPlugin(channel, join(web, 'src'))],
    logLevel: 'silent',
    ...options,
  });
  return result.outputFiles[0].text;
}

/** The tests run on a German device; `device()` changes that for modules loaded afterwards. */
export function device(...languages) {
  Object.defineProperty(globalThis, 'navigator', { value: { language: languages[0], languages }, configurable: true });
}
device('de-DE');

let n = 0;
export async function load(entry, channel) {
  const code = await bundle(entry, channel);
  // The counter keeps identical bundles from sharing one module instance.
  return import('data:text/javascript,' + encodeURIComponent(`${code}\n//${n++}`));
}

export function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
  };
}
