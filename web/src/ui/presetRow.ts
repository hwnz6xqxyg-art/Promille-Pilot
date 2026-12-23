/** One tappable drink row (emoji, name, amount · strength), shared by the add and edit sheets. */
import { el } from '../lib/dom';

export function presetRow(p: { e: string; name: string; detail: string }, onPick: () => void): HTMLButtonElement {
  const row = el('button', 'preset-main');
  row.type = 'button';
  const text = el('span', 'preset-text');
  text.append(el('span', 'preset-name', p.name), el('span', 'preset-detail num', p.detail));
  row.append(el('span', 'preset-emoji', p.e), text);
  row.addEventListener('click', onPick);
  return row;
}
