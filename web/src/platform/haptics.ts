/**
 * Web haptics: the Vibration API where it exists (not on iOS Safari). The native
 * build swaps this module for haptics.native.ts.
 */
function vibrate(pattern: number | number[]): void {
  if ('vibrate' in navigator) navigator.vibrate(pattern);
}

export function tap(): void {
  vibrate(10);
}

export function success(): void {
  vibrate([12, 40, 12]);
}

export function warn(): void {
  vibrate([30, 60, 30]);
}
