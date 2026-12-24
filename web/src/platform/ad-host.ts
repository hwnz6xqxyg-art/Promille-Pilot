/** Shared contract of the two ad implementations (ads.ts = web, ads.native.ts = iOS). */
export interface AdHost {
  /** Native: consent first, then SDK start. Safe to call repeatedly. Never rejects. */
  init(): Promise<void>;
  /** Last call wins. Pass the result of adsAllowed(). Never rejects. */
  setVisible(v: boolean): Promise<void>;
  /** "Remove ads" was bought: take the banner down for good, not just out of sight. */
  stop(): Promise<void>;
  openPrivacyOptions(): Promise<void>;
  /** Only meaningful after init() has resolved. */
  privacyOptionsAvailable(): boolean;
  /**
   * Space in CSS px the ad takes above the tab bar (banner + AD_GAP_PX), 0 when
   * there is none. Called immediately with the current value, then on change.
   */
  onHeight(cb: (px: number) => void): void;
}

/** Distance between the tab bar and the banner, so taps don't hit the ad by accident. */
export const AD_GAP_PX = 12;
