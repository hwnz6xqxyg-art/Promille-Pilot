/** Profile, info texts, ad privacy (iOS app only) and version on one page. */
import type { Store } from '../state/store';
import { INFO, type InfoSection } from '../data/info';
import { ads } from '../platform/ads';
import { purchases } from '../platform/purchases';
import { CHANNEL, storageKey, VERSION } from '../platform/channel';
import { el, qs, setText } from '../lib/dom';
import { ICON_CHEVRON } from './icons';
import { RemoveAds } from './removeAds';
import { closeOverlay, openOverlay } from './overlay';
import { bodyControls, langControls, limitControls, unitControls } from './profile';

/** Set while the page reloads for a new language, so the user lands where they were. */
const REOPEN = storageKey('reopenSettings');

/** Sets or takes back the flag; returns whether it was set before. */
function remember(on: boolean): boolean {
  try {
    const was = sessionStorage.getItem(REOPEN) !== null;
    if (on) sessionStorage.setItem(REOPEN, '1');
    else sessionStorage.removeItem(REOPEN);
    return was;
  } catch {
    return false; // storage blocked: the page then simply starts on "Jetzt"
  }
}

export class Settings {
  private cover = qs<HTMLElement>('#settings');
  private adPrivacy = qs<HTMLButtonElement>('#adPrivacy');

  private removeAds = new RemoveAds();

  constructor(store: Store) {
    bodyControls(qs('#setBody'), store);
    limitControls(qs('#setLimit'), store);
    unitControls(qs('#setUnits'), store);
    langControls(qs('#setLang'), store, () => remember(true));
    qs('#infoList').append(...INFO.map(infoRow));
    setText(qs('#version'), `Promille-Pilot ${VERSION}${CHANNEL === 'beta' ? ' Beta' : ''}`);
    this.adPrivacy.addEventListener('click', () => void ads.openPrivacyOptions());
    qs('#settingsBtn').addEventListener('click', () => this.open());
    qs('#settingsClose').addEventListener('click', () => this.close());
    qs('#settingsDone').addEventListener('click', () => this.close());
    if (remember(false)) {
      this.open();
      this.cover.scrollTop = this.cover.scrollHeight; // back to where the language was switched
    }
  }

  private open(): void {
    // Known only after the consent check, so ask each time the page opens.
    this.adPrivacy.hidden = !ads.privacyOptionsAvailable() || purchases.ownership() === 'owned';
    void this.removeAds.open();
    this.cover.scrollTop = 0;
    openOverlay(this.cover, () => this.close(), qs<HTMLElement>('#settingsTitle'));
  }

  private close(): void {
    closeOverlay(this.cover);
  }
}

function infoRow(section: InfoSection): HTMLElement {
  const box = el('div', 'info');
  const head = el('button', 'info-head');
  head.type = 'button';
  head.append(el('span', 'row-title', section.title));
  head.insertAdjacentHTML('beforeend', `<span class="chevron">${ICON_CHEVRON}</span>`);
  const body = el('div', 'info-body');
  body.id = `info-${section.id}`;
  body.hidden = true;
  for (const b of section.blocks) {
    if (b.h) body.append(el('h3', '', b.h));
    if (b.p) body.append(el('p', '', b.p));
    if (b.list) {
      const ul = el('ul');
      ul.append(...b.list.map((t) => el('li', '', t)));
      body.append(ul);
    }
  }
  head.setAttribute('aria-expanded', 'false');
  head.setAttribute('aria-controls', body.id);
  head.addEventListener('click', () => {
    body.hidden = !body.hidden;
    head.setAttribute('aria-expanded', String(!body.hidden));
  });
  box.append(head, body);
  return box;
}
