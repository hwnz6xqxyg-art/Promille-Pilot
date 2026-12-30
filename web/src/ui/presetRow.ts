/** One tappable drink row (emoji, name, amount · strength), shared by the add and edit sheets. */
import { drinkName } from '../data/drinknames';
import { el } from '../lib/dom';
import { fmtDrinkDetail, fmtVol } from '../lib/format';

export function presetRow(p: { e: string; name: string; vol: number; abv?: number }, onPick: () => void): HTMLButtonElement {
  const row = el('button', 'preset-main');
  row.type = 'button';
  const text = el('span', 'preset-text');
  text.append(el('span', 'preset-name', drinkName(p.name)), el('span', 'preset-detail num', p.abv === undefined ? fmtVol(p.vol) : fmtDrinkDetail(p.vol, p.abv)));
  row.append(el('span', 'preset-emoji', p.e), text);
  row.addEventListener('click', onPick);
  return row;
}
