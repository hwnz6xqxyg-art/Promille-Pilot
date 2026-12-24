/**
 * The single rule for where an ad may appear: never on "Jetzt" (forecast and
 * safety information), never during onboarding, over an open
 * sheet/dialog, or for someone who bought "remove ads".
 */
export interface AdContext {
  tab: 'jetzt' | 'verlauf' | 'rueckblick';
  overlayOpen: boolean;
  onboarded: boolean;
  /** True once ads are known to be wanted: 'remove ads' was checked and not bought. */
  adsOwed: boolean;
}

export function adsAllowed({ tab, overlayOpen, onboarded, adsOwed }: AdContext): boolean {
  return onboarded && adsOwed && !overlayOpen && (tab === 'verlauf' || tab === 'rueckblick');
}
