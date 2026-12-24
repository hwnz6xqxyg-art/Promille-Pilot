/**
 * esbuild plugin: `platform/ads`, `platform/haptics` and `platform/purchases` resolve to their
 * .native.ts variant for the native channel only, so no AdMob/StoreKit/Capacitor code
 * ever lands in a web bundle.
 */
import { join } from 'node:path';

export function platformPlugin(channel, srcDir) {
  return {
    name: 'platform',
    setup(build) {
      if (channel !== 'native') return;
      build.onResolve({ filter: /(^|\/)platform\/(ads|haptics|purchases)$/ }, (args) => ({
        path: join(srcDir, 'platform', args.path.split('/').pop() + '.native.ts'),
      }));
    },
  };
}
