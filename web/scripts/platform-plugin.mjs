/**
 * esbuild plugin: `platform/ads` and `platform/haptics` resolve to their
 * .native.ts variant for the native channel only, so no AdMob/Capacitor code
 * ever lands in a web bundle.
 */
import { join } from 'node:path';

export function platformPlugin(channel, srcDir) {
  return {
    name: 'platform',
    setup(build) {
      if (channel !== 'native') return;
      build.onResolve({ filter: /(^|\/)platform\/(ads|haptics)$/ }, (args) => ({
        path: join(srcDir, 'platform', args.path.split('/').pop() + '.native.ts'),
      }));
    },
  };
}
