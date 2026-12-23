/** Confirmation dialog for the few steps that have no undo or a surprising effect. */
import { qs, setText } from '../lib/dom';
import { closeOverlay, openOverlay } from './overlay';

export interface ConfirmText {
  title: string;
  text: string;
  cancel: string;
  ok: string;
}

export class Confirm {
  private dialog = qs<HTMLElement>('#confirmDialog');
  private okBtn = qs<HTMLButtonElement>('#confirmOk');
  private cancelBtn = qs<HTMLButtonElement>('#confirmCancel');
  private onOk: (() => void) | null = null;

  constructor() {
    this.cancelBtn.addEventListener('click', () => this.close());
    qs<HTMLElement>('#confirmBackdrop').addEventListener('click', () => this.close());
    this.okBtn.addEventListener('click', () => {
      const run = this.onOk;
      this.close();
      run?.();
    });
  }

  ask(t: ConfirmText, onOk: () => void): void {
    setText(qs('#confirmTitle'), t.title);
    setText(qs('#confirmText'), t.text);
    setText(this.cancelBtn, t.cancel);
    setText(this.okBtn, t.ok);
    this.onOk = onOk;
    openOverlay(this.dialog, () => this.close(), this.cancelBtn); // default to the safe action
  }

  private close(): void {
    this.onOk = null;
    closeOverlay(this.dialog);
  }
}
