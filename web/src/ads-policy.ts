/**
 * The single rule for where an ad may appear: never on "Jetzt" (forecast and
 * safety information), never during onboarding or over an open sheet/dialog.
 */
export interface AdContext {
  tab: 'jetzt' | 'verlauf' | 'rueckblick';
  overlayOpen: boolean;
  onboarded: boolean;
}

export function adsAllowed({ tab, overlayOpen, onboarded }: AdContext): boolean {
  return onboarded && !overlayOpen && (tab === 'verlauf' || tab === 'rueckblick');
}
