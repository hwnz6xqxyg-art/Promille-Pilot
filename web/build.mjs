/**
 * Build pipeline for the Promille-Pilot web app.
 *
 *   node build.mjs        → dist/ (index.html, app.<hash>.js/.css, sw.js, manifest, icons)
 *
 * PP_CHANNEL = stable (default) | beta | native. Native writes to dist-native/
 * (what Capacitor ships), so a web build can never end up in the iOS app.
 * PP_OUT overrides the output folder.
 *
 * All asset references are RELATIVE (./…) so the app works from the GitHub Pages
 * subpath (https://<user>.github.io/Excitement-Engine/). The service worker gets a
 * cache name derived from the content hash plus the exact precache list injected.
 */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { platformPlugin } from './scripts/platform-plugin.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const channel = process.env.PP_CHANNEL || 'stable';
if (!['stable', 'beta', 'native'].includes(channel)) {
  throw new Error(`PP_CHANNEL must be stable, beta or native, got "${channel}"`);
}
const { version } = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
const dist = process.env.PP_OUT ? resolve(process.env.PP_OUT) : join(here, channel === 'native' ? 'dist-native' : 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// 1) App bundle (JS + CSS) with content hash in the filename.
const result = await build({
  entryPoints: [join(here, 'src/main.ts'), join(here, 'src/styles.css')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020', 'safari15'],
  entryNames: '[name].[hash]',
  assetNames: '[name].[hash]',
  loader: { '.woff2': 'file' },
  outdir: dist,
  metafile: true,
  logLevel: 'silent',
  define: { __CHANNEL__: JSON.stringify(channel), __VERSION__: JSON.stringify(version) },
  plugins: [platformPlugin(channel, join(here, 'src'))],
});

const outputs = Object.keys(result.metafile.outputs).map((p) => p.split('/').pop());
const jsFile = outputs.find((f) => f.startsWith('main.') && f.endsWith('.js'));
const cssFile = outputs.find((f) => f.startsWith('styles.') && f.endsWith('.css'));
if (!jsFile || !cssFile) throw new Error('esbuild outputs missing: ' + outputs.join(', '));

// 2) index.html from template with hashed asset names.
/** Template edit that fails loudly instead of silently doing nothing. */
function swap(text, from, to) {
  if (!text.includes(from)) throw new Error('template text not found: ' + from);
  return text.replace(from, to);
}

let html = readFileSync(join(here, 'src/index.html'), 'utf8')
  .replace('%APP_JS%', './' + jsFile)
  .replace('%APP_CSS%', './' + cssFile);
if (html.includes('%APP_')) throw new Error('unresolved placeholder in index.html');
if (channel === 'beta') {
  html = swap(html, '<title>Promille-Pilot</title>', '<title>Promille-Pilot Beta</title>');
  html = swap(
    html,
    '<meta name="apple-mobile-web-app-title" content="Promille-Pilot" />',
    '<meta name="apple-mobile-web-app-title" content="Promille β" />',
  );
}
writeFileSync(join(dist, 'index.html'), html);

// 3) Static assets.
for (const f of readdirSync(join(here, 'assets'))) {
  if (f.endsWith('.svg') && f !== 'favicon.svg') continue; // icon.svg is a source file, not shipped
  cpSync(join(here, 'assets', f), join(dist, f));
}
if (channel === 'beta') {
  // Own name and id so it installs as a second app next to the live one. Stable
  // keeps no id: its identity stays the start URL, as for existing installs.
  const file = join(dist, 'manifest.webmanifest');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  Object.assign(manifest, { id: 'promille-pilot-beta', name: 'Promille-Pilot Beta', short_name: 'Promille β' });
  writeFileSync(file, JSON.stringify(manifest, null, 2));
}

// The font licence (OFL) has to travel with the font files.
cpSync(join(here, 'src/fonts/baloo2-OFL.txt'), join(dist, 'baloo2-OFL.txt'));

// 4) Build hash over bundle names AND every file now in dist/ (index.html, icons,
//    manifest, …) — an assets-only change (e.g. new icons) must still change the
//    SW cache name, otherwise installed clients keep serving the old cached files.
const hasher = createHash('sha256').update(jsFile + cssFile);
for (const f of readdirSync(dist).sort()) hasher.update(f).update(readFileSync(join(dist, f)));
const buildHash = hasher.digest('hex').slice(0, 10);

// 5) Service worker (stable name, cache-busted via cache name + precache list).
//    The native app needs none: its files are inside the app bundle.
if (channel !== 'native') {
  // Not "pp-web-…" for beta: v1's worker deletes every pp-web-* cache but its own.
  const cachePrefix = channel === 'beta' ? 'pp2beta-' : 'pp-web-';
  const precache = ['./', './index.html', './' + jsFile, './' + cssFile, './manifest.webmanifest']
    .concat(readdirSync(dist).filter((f) => /\.(png|woff2)$/.test(f)).map((f) => './' + f));

  await build({
    entryPoints: [join(here, 'src/sw.ts')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2020', 'safari15'],
    outfile: join(dist, 'sw.js'),
    logLevel: 'silent',
    define: {
      __CACHE_PREFIX__: JSON.stringify(cachePrefix),
      __CACHE_NAME__: JSON.stringify(cachePrefix + buildHash),
      __PRECACHE__: JSON.stringify(precache),
    },
  });
}

console.log(`${channel} → ${dist}:`, readdirSync(dist).sort().join('  '));
console.log('build hash:', buildHash);
