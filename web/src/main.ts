import { translatePage } from './lib/lang';
import { App } from './app';
import { ads } from './platform/ads';
import { CHANNEL } from './platform/channel';

translatePage();
new App();

// Layout hook for the ad area; nothing is shown until the UI calls ads.setVisible().
ads.onHeight((px) => document.documentElement.style.setProperty('--ad-h', `${px}px`));

// The native app ships its files in the bundle; a service worker would only serve stale ones.
if (CHANNEL !== 'native' && 'serviceWorker' in navigator) {
  // When an updated worker takes control after a deploy, reload once so the page
  // runs the fresh bundle instead of the one cached at first paint. Guarded on an
  // existing controller so the very first visit (initial claim) doesn't reload.
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // offline support is progressive enhancement — the app works without it
    });
  });
}
