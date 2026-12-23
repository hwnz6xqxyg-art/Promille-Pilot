/**
 * Writes the AdMob app id from ads.config.json into the iOS Info.plist, so the
 * id is maintained in one place. A wrong or missing id there crashes the app at
 * launch, hence the hard failure.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PLIST = join(web, 'ios/App/App/Info.plist');
const ENTRY = /(<key>GADApplicationIdentifier<\/key>\s*<string>)([^<]*)(<\/string>)/;

export function readPlistAppId(xml) {
  return ENTRY.exec(xml)?.[2] ?? null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { iosAppId } = JSON.parse(readFileSync(join(web, 'ads.config.json'), 'utf8'));
  if (!/^ca-app-pub-\d{16}~\d{10}$/.test(iosAppId)) throw new Error('ads.config.json: invalid iosAppId');
  const xml = readFileSync(PLIST, 'utf8');
  if (!ENTRY.test(xml)) throw new Error('Info.plist: GADApplicationIdentifier entry not found');
  writeFileSync(PLIST, xml.replace(ENTRY, `$1${iosAppId}$3`));
  console.log('Info.plist: GADApplicationIdentifier =', iosAppId);
}
