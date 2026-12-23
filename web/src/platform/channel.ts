/**
 * Which of the three builds this is (injected by build.mjs):
 *   stable — the web app at the site root
 *   beta   — 2.0 preview under /beta/, next to the live v1
 *   native — inside the Capacitor iOS shell
 */
declare const __CHANNEL__: 'stable' | 'beta' | 'native';
declare const __VERSION__: string;

export const CHANNEL = __CHANNEL__;
export const VERSION = __VERSION__;

/**
 * Every localStorage key goes through here. Beta shares its origin with the live
 * app, so it needs its own namespace; stable and native keep the v1 names so
 * existing users keep their data.
 */
export function storageKey(name: string): string {
  return CHANNEL === 'beta' ? `pp.beta.v2.${name}` : `pp.web.v1.${name}`;
}
