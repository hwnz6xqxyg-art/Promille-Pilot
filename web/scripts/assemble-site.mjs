/**
 * Assembles the GitHub Pages site (used by the workflow and for local testing):
 *   _site/       the live v1, built from a fixed commit so it cannot change
 *   _site/beta/  the current code as PP_CHANNEL=beta
 *
 *   npm run site    (needs full git history and `npm ci` in web/)
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const V1_COMMIT = '5061fd9';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(web, '..');
const site = join(web, '_site');
const run = (cmd, args, cwd, env) => execFileSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

rmSync(site, { recursive: true, force: true });

const temp = mkdtempSync(join(tmpdir(), 'pp-v1-'));
const tree = join(temp, 'repo');
run('git', ['worktree', 'add', '--detach', tree, V1_COMMIT], repo);
try {
  const v1 = join(tree, 'web');
  run('npm', ['ci', '--no-audit', '--no-fund'], v1);
  run(process.execPath, ['build.mjs'], v1);
  cpSync(join(v1, 'dist'), site, { recursive: true });
} finally {
  run('git', ['worktree', 'remove', '--force', tree], repo);
  rmSync(temp, { recursive: true, force: true });
}

run(process.execPath, ['build.mjs'], web, { PP_CHANNEL: 'beta', PP_OUT: join(site, 'beta') });
console.log('site assembled in', site);
