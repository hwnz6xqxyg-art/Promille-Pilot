/** Runs the engine's own plain-Node test cases against the code this app bundles. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { build } from 'esbuild';
import { web } from './helpers.mjs';

test('BAC engine test cases', async () => {
  const out = await build({
    entryPoints: [join(web, '../app/scripts/run-engine-tests.ts')],
    bundle: true,
    write: false,
    platform: 'node',
    logLevel: 'silent',
  });
  const run = spawnSync(process.execPath, ['-'], { input: out.outputFiles[0].text, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  console.log(run.stdout.trim());
});
