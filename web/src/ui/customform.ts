/**
 * Create / edit a custom drink — the "create" view *inside* the add-sheet
 * (#sheet.is-creating), not a separate overlay. Emoji from a curated grid, name
 * via the app's only text input, amount + strength via the same steppers as the
 * editor. Saving persists to store.customDrinks; every exit (save / delete / back)
 * calls onDone(), which returns the sheet to its browse view. The Sheet owns the
 * open/close/swipe lifecycle — this panel only fills itself and mutates state.
 */
import { tr } from '../lib/lang';
import { drinkName, searchDrinks } from '../data/drinknames';
import { CATALOG, type CatalogDrink } from '../data/catalog';
import type { DrinkPreset } from '../data/presets';
import type { Store } from '../state/store';
import { qs, setText } from '../lib/dom';
import { fmtAbv, fmtDrinkDetail, fmtVol } from '../lib/format';
import { ABV_MAX, ABV_MIN, stepAbv, stepVolume } from '../lib/steps';

const EMOJIS = ['🍺', '🍷', '🍸', '🍹', '🥃', '🍾', '🥂', '🍶', '🧉', '🍻', '🌾', '🍋', '☕', '🥤', '🧃'];

export class CreatePanel {
  private title = qs<HTMLElement>('#customTitle');
  private grid = qs<HTMLElement>('#customEmojiGrid');
  private nameInput = qs<HTMLInputElement>('#customName');
  private volLabel = qs<HTMLElement>('#customVolLabel');
  private volMinus = qs<HTMLButtonElement>('#customVolMinus');
  private volPlus = qs<HTMLButtonElement>('#customVolPlus');
  private abvLabel = qs<HTMLElement>('#customAbvLabel');
  private abvMinus = qs<HTMLButtonElement>('#customAbvMinus');
  private abvPlus = qs<HTMLButtonElement>('#customAbvPlus');
  private saveBtn = qs<HTMLButtonElement>('#customSave');
  private deleteBtn = qs<HTMLButtonElement>('#customDelete');
  private backBtn = qs<HTMLButtonElement>('#customBack');
  private suggestBtn = qs<HTMLButtonElement>('#customSuggest');
  private suggestion: CatalogDrink | null = null;
  private emojiBtns = new Map<string, HTMLButtonElement>();

  private editingId: string | null = null;
  private e = EMOJIS[2]; // 🍸
  private vol = 200;
  private abv = 10;

  constructor(
    private store: Store,
    private onDone: () => void,
  ) {
    for (const emoji of EMOJIS) {
      const btn = document.createElement('button');
      btn.className = 'emoji-opt';
      btn.type = 'button';
      btn.textContent = emoji;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', emoji);
      btn.addEventListener('click', () => {
        this.e = emoji;
        this.syncEmoji();
      });
      this.grid.appendChild(btn);
      this.emojiBtns.set(emoji, btn);
    }

    this.volMinus.addEventListener('click', () => this.stepVol(-1));
    this.volPlus.addEventListener('click', () => this.stepVol(1));
    this.abvMinus.addEventListener('click', () => this.stepAbv(-1));
    this.abvPlus.addEventListener('click', () => this.stepAbv(1));

    this.nameInput.addEventListener('input', () => {
      this.syncSaveEnabled();
      this.syncSuggestion();
    });
    this.suggestBtn.addEventListener('click', () => this.applySuggestion());
    this.nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !this.saveBtn.disabled) {
        e.preventDefault();
        this.save();
      }
    });

    this.saveBtn.addEventListener('click', () => this.save());
    this.deleteBtn.addEventListener('click', () => {
      if (this.editingId) this.store.removeCustomDrink(this.editingId);
      this.onDone();
    });
    this.backBtn.addEventListener('click', () => this.onDone());
  }

  /** Blank form, or prefilled from a known drink or a search text. */
  loadNew(from: Partial<DrinkPreset> = {}): void {
    this.editingId = null;
    this.fill(tr('Eigener Drink', 'Own drink'), { e: EMOJIS[2], name: '', vol: 200, abv: 10, ...from });
    // Prefilled values need no suggestion; a bare name does.
    if (from.vol === undefined) this.syncSuggestion();
  }

  loadEdit(id: string): void {
    const d = this.store.customDrinks.find((x) => x.id === id);
    if (!d) return;
    this.editingId = id;
    this.fill(tr('Eigenen Drink bearbeiten', 'Edit own drink'), d);
  }

  private fill(title: string, d: Pick<DrinkPreset, 'e' | 'name' | 'vol' | 'abv'>): void {
    this.e = d.e;
    this.vol = d.vol;
    this.abv = d.abv;
    this.nameInput.value = d.name.slice(0, this.nameInput.maxLength);
    setText(this.title, title);
    this.deleteBtn.hidden = this.editingId === null;
    this.suggestion = null;
    this.suggestBtn.hidden = true;
    this.syncEmoji();
    this.syncSteppers();
    this.syncSaveEnabled();
  }

  /** Offer typical values as soon as the typed name matches a known drink. */
  private syncSuggestion(): void {
    const name = this.nameInput.value.trim();
    const hit = name.length >= 3 ? searchDrinks(name, CATALOG)[0] : undefined;
    const known = hit && hit.vol === this.vol && hit.abv === this.abv;
    this.suggestion = hit && !known ? hit : null;
    this.suggestBtn.hidden = !this.suggestion;
    if (hit) setText(this.suggestBtn, `${tr('Typisch für', 'Typical for')} ${drinkName(hit.name)}: ${fmtDrinkDetail(hit.vol, hit.abv)}. ${tr('Übernehmen', 'Use this')}`);
  }

  /** Takes amount, strength and symbol; the typed name stays the user's. */
  private applySuggestion(): void {
    const s = this.suggestion;
    if (!s) return;
    this.e = s.e;
    this.vol = s.vol;
    this.abv = s.abv;
    this.suggestion = null;
    this.suggestBtn.hidden = true;
    this.syncEmoji();
    this.syncSteppers();
    this.volPlus.focus({ preventScroll: true });
  }

  /** Land focus on the back button — NOT the name field, so the keyboard doesn't pop up on open. */
  focusStart(): void {
    this.backBtn.focus({ preventScroll: true });
  }

  private save(): void {
    const name = this.nameInput.value.trim();
    if (!name) return;
    this.nameInput.blur(); // closes the keyboard with the form
    const fields = { e: this.e, name, detail: fmtDrinkDetail(this.vol, this.abv), vol: this.vol, abv: this.abv };
    if (this.editingId) this.store.updateCustomDrink(this.editingId, fields);
    else this.store.addCustomDrink(fields);
    this.onDone();
  }

  private stepVol(dir: 1 | -1): void {
    this.vol = stepVolume(this.vol, dir);
    this.syncSteppers();
  }

  private stepAbv(dir: 1 | -1): void {
    this.abv = stepAbv(this.abv, dir);
    this.syncSteppers();
  }

  private syncEmoji(): void {
    for (const [emoji, btn] of this.emojiBtns) {
      const on = emoji === this.e;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }

  private syncSteppers(): void {
    setText(this.volLabel, fmtVol(this.vol));
    setText(this.abvLabel, fmtAbv(this.abv));
    this.volMinus.disabled = stepVolume(this.vol, -1) === this.vol;
    this.volPlus.disabled = stepVolume(this.vol, 1) === this.vol;
    this.abvMinus.disabled = this.abv <= ABV_MIN;
    this.abvPlus.disabled = this.abv >= ABV_MAX;
  }

  private syncSaveEnabled(): void {
    this.saveBtn.disabled = this.nameInput.value.trim() === '';
  }
}
