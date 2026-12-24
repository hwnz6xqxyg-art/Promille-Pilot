/**
 * iOS ads (AdMob banner). The banner is a native view ON TOP of the web view, so
 * its visibility has to be tracked carefully:
 *  - no request before the UMP consent check allows it;
 *  - the plugin's hideBanner() cannot hide a banner that is still loading (the
 *    view only exists once the ad arrives), so that case uses removeBanner();
 *  - all calls run through one queue, and each step applies the latest wish.
 */
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  MaxAdContentRating,
  type AdmobConsentInfo,
} from '@capacitor-community/admob';
import config from '../../ads.config.json';
import { AD_GAP_PX, type AdHost } from './ad-host';

export type { AdHost };
export { AD_GAP_PX };

type Banner = 'none' | 'loading' | 'shown' | 'hidden';

let banner: Banner = 'none';
let wanted = false;
let canRequestAds = false;
let privacyOptions = false;
let sdkStarted = false;
let initPromise: Promise<void> | null = null;
let queue: Promise<void> = Promise.resolve();
let height = 0;
const listeners: Array<(px: number) => void> = [];

function emit(bannerPx: number): void {
  const px = bannerPx > 0 ? Math.ceil(bannerPx) + AD_GAP_PX : 0;
  if (px === height) return;
  height = px;
  for (const cb of listeners) cb(px);
}

/** Append a step to the queue; a failing step is logged and never breaks the chain. */
function enqueue(step: () => Promise<void>): Promise<void> {
  queue = queue.then(step).catch((err) => console.error('ads:', err));
  return queue;
}

function applyConsent(info: AdmobConsentInfo): void {
  canRequestAds = info.canRequestAds;
  // Compared as text: the plugin declares this enum in its types but does not export it.
  privacyOptions = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
}

async function startSdk(): Promise<void> {
  if (!canRequestAds || sdkStarted) return;
  await AdMob.initialize({ maxAdContentRating: MaxAdContentRating.General });
  sdkStarted = true;
}

async function addListeners(): Promise<void> {
  // The plugin reports the size before and after "loaded"; both paths land here.
  const onSize = (h: number) => {
    if (h > 0 && (banner === 'loading' || banner === 'shown')) emit(h);
  };
  await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => onSize(size.height));
  await AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
    if (banner === 'loading') banner = 'shown';
    if (banner === 'shown') {
      AdMob.getBannerSize().then((s) => onSize(s.height), (err) => console.error('ads:', err));
    }
  });
  await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (error) => {
    console.error('ads: banner failed to load', error);
    banner = 'none';
    emit(0);
    // Detach it: otherwise the SDK's automatic refresh could put it back on any screen.
    enqueue(() => AdMob.removeBanner());
  });
}

let listening = false;

async function consent(): Promise<void> {
  if (!listening) {
    await addListeners();
    listening = true;
  }
  let info = await AdMob.requestConsentInfo();
  if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable) {
    info = await AdMob.showConsentForm();
  }
  applyConsent(info);
  await startSdk();
}

function init(): Promise<void> {
  initPromise ??= consent().catch((err) => {
    console.error('ads: consent or SDK start failed', err);
    initPromise = null; // e.g. offline at launch: try again the next time an ad is wanted
  });
  return initPromise;
}

/** Banner position: CSS px between the safe-area bottom and the tab bar's top edge. */
function margin(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--ad-bottom-offset');
  return Math.round((parseFloat(raw) || 0) + AD_GAP_PX);
}

async function removeBanner(): Promise<void> {
  banner = 'none';
  emit(0);
  await AdMob.removeBanner();
}

/** Bring the native banner in line with `wanted`. */
async function apply(): Promise<void> {
  if (!wanted) {
    if (banner === 'shown') {
      banner = 'hidden';
      emit(0);
      await AdMob.hideBanner();
    } else if (banner === 'loading') {
      await removeBanner();
    }
    return;
  }
  await init();
  if (!wanted || !canRequestAds) return;
  if (banner === 'hidden') {
    try {
      banner = 'shown';
      await AdMob.resumeBanner();
      emit((await AdMob.getBannerSize()).height);
      return;
    } catch (err) {
      // The view is gone (a refresh failed while hidden): request a new one.
      console.error('ads: resume failed', err);
      await removeBanner();
    }
  }
  if (banner === 'none') {
    banner = 'loading';
    try {
      // No `isTesting` flag: the plugin would substitute its Android test unit.
      await AdMob.showBanner({
        adId: config.iosBannerUnitId,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: margin(),
      });
    } catch (err) {
      banner = 'none';
      throw err;
    }
  }
}

export const ads: AdHost = {
  init,
  setVisible(v) {
    // Repeated calls with the same value must not re-request a failed banner.
    if (v === wanted) return queue;
    wanted = v;
    return enqueue(apply);
  },
  stop() {
    wanted = false;
    return enqueue(async () => {
      // A hidden banner would keep refreshing in the background.
      if (!wanted && banner !== 'none') await removeBanner();
    });
  },
  openPrivacyOptions() {
    return enqueue(async () => {
      await AdMob.showPrivacyOptionsForm();
      // The choice may have changed: drop the old banner, re-check, then re-apply.
      await removeBanner();
      canRequestAds = false;
      initPromise = null; // run the consent flow again (and retry later if it fails)
      await apply();
    });
  },
  privacyOptionsAvailable: () => privacyOptions,
  onHeight(cb) {
    listeners.push(cb);
    cb(height);
  },
};
