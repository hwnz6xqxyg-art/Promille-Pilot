/**
 * Gate before an App Store upload: fails while ad ids are still Google's test
 * ids or operator details are missing.
 *
 *   npm run check:release
 */
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPlistAppId, PLIST } from './sync-ad-ids.mjs';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(web, 'ads.config.json'), 'utf8'));
const out = await build({ entryPoints: [join(web, 'src/data/legal.ts')], write: false, format: 'esm', logLevel: 'silent' });
const { LEGAL } = await import('data:text/javascript,' + encodeURIComponent(out.outputFiles[0].text));

/** Publisher number of Google's public sample ids. */
const TEST_PUBLISHER = '3940256099942544';
const problems = [];

for (const [key, pattern] of [
  ['iosAppId', /^ca-app-pub-\d{16}~\d{10}$/],
  ['iosBannerUnitId', /^ca-app-pub-\d{16}\/\d{10}$/],
]) {
  const id = config[key];
  if (typeof id !== 'string' || !pattern.test(id)) problems.push(`ads.config.json: ${key} is not a valid AdMob id`);
  else if (id.includes(TEST_PUBLISHER)) problems.push(`ads.config.json: ${key} is still a Google TEST id`);
}
if (!/^[A-Za-z0-9._-]+$/.test(config.iosRemoveAdsProductId ?? '')) {
  problems.push('ads.config.json: iosRemoveAdsProductId is not a valid product id');
}
if (readPlistAppId(readFileSync(PLIST, 'utf8')) !== config.iosAppId) {
  problems.push('Info.plist: GADApplicationIdentifier differs from ads.config.json (run `npm run ios:sync`)');
}
for (const key of ['operatorName', 'address', 'email']) {
  if (!LEGAL[key]?.trim()) problems.push(`src/data/legal.ts: ${key} is missing`);
}

if (problems.length) {
  console.error('NOT ready for release:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}
console.log('Release check passed.');
