/**
 * First start: hello + age confirmation, body, limit + disclaimer. Three steps, no skipping.
 * People set up by v1, which never asked for their age, get only the first step, once.
 */
import { saveLang, tr, type Lang } from '../lib/lang';
import type { Store } from '../state/store';
import { qs, setText } from '../lib/dom';
import { closeOverlay, openOverlay } from './overlay';
import { pilotSvg } from './pilot';
import { bodyControls, limitControls } from './profile';

const STEPS = 3;

export class Onboarding {
  private cover = qs<HTMLElement>('#onboarding');
  private back = qs<HTMLButtonElement>('#obBack');
  private next = qs<HTMLButtonElement>('#obNext');
  private age = qs<HTMLInputElement>('#obAge');
  private step = 1;
  private last: number;

  constructor(
    private store: Store,
    private onDone: () => void,
  ) {
    this.last = store.onboarded ? 1 : STEPS;
    if (store.ready) {
      this.cover.remove();
      return;
    }
    qs('#obPilot1').innerHTML = pilotSvg('ready');
    qs('#obPilot2').innerHTML = pilotSvg('climbing');
    qs('#obPilot3').innerHTML = pilotSvg('grounded');
    bodyControls(qs('#obBody'), store);
    limitControls(qs('#obLimit'), store);
    const langBtn = qs<HTMLButtonElement>('#obLang');
    langBtn.textContent = tr('English', 'Deutsch'); // the other language, in its own words
    langBtn.lang = tr('en', 'de');
    langBtn.addEventListener('click', () => {
      if (saveLang(tr<Lang>('en', 'de'))) window.location.reload();
    });
    this.age.addEventListener('change', () => this.sync());
    this.back.addEventListener('click', () => this.go(this.step - 1));
    this.next.addEventListener('click', () => {
      if (this.step < this.last) this.go(this.step + 1);
      else this.finish();
    });
    qs<HTMLElement>('.ob-dots').hidden = this.last === 1;
    this.sync();
    this.cover.style.transition = 'none'; // already there on first paint, slides only when leaving
    openOverlay(this.cover, null, qs<HTMLElement>('#obTitle1'));
    void this.cover.offsetWidth;
    this.cover.style.transition = '';
  }

  private go(step: number): void {
    this.step = step;
    this.sync();
    this.cover.querySelector('.ob-scroll')!.scrollTop = 0;
    qs<HTMLElement>(`#obTitle${step}`).focus({ preventScroll: true });
  }

  private sync(): void {
    for (let i = 1; i <= STEPS; i++) {
      qs<HTMLElement>(`#obStep${i}`).hidden = i !== this.step;
      qs(`#obDot${i}`).classList.toggle('is-on', i <= this.step);
    }
    setText(qs('#obCount'), `${tr('Schritt', 'Step')} ${this.step} ${tr('von', 'of')} ${STEPS}`);
    this.back.hidden = this.step === 1;
    this.next.disabled = !this.age.checked;
    setText(this.next, this.step === STEPS ? tr('Verstanden', 'Got it') : tr('Weiter', 'Next'));
  }

  private finish(): void {
    this.store.finishOnboarding();
    closeOverlay(this.cover);
    window.setTimeout(() => this.cover.remove(), 700); // after its slide-out
    this.onDone();
  }
}
