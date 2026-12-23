/** The one toast: says what just happened and offers a way back for six seconds. */
import { qs, setText } from '../lib/dom';

const SHOW_MS = 6000;

export class Toast {
  private root = qs<HTMLElement>('#toast');
  private text = qs<HTMLElement>('#toastText');
  private btn = qs<HTMLButtonElement>('#toastAction');
  private timer = 0;
  private action: (() => void) | null = null;

  constructor() {
    this.btn.addEventListener('click', () => {
      const run = this.action;
      this.hide();
      run?.();
    });
  }

  show(text: string, actionLabel: string, action: () => void): void {
    this.action = action;
    setText(this.text, text);
    setText(this.btn, actionLabel);
    this.root.classList.remove('is-open');
    void this.root.offsetWidth; // restart the countdown bar for a toast that replaces another
    this.root.classList.add('is-open');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.hide(), SHOW_MS);
  }

  hide(): void {
    clearTimeout(this.timer);
    this.action = null;
    this.root.classList.remove('is-open');
  }
}
