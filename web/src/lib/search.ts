/** Drink search that forgives typos: "espreso martni" still finds the Espresso Martini. */

export interface Searchable {
  name: string;
  alias?: string;
}

/** Lower case, umlauts as ae/oe/ue, no accents, only letters and digits; one spelling for vodka and whisky. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/vodka/g, 'wodka')
    .replace(/whiskey/g, 'whisky')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Fewest edits (insert, delete, replace, swap of neighbours) that turn `q` into some
 * beginning of `word`, so a half-typed word with a typo matches too.
 */
function prefixDistance(q: string, word: string): number {
  let prev2: number[] = [];
  let prev = Array.from({ length: word.length + 1 }, (_, j) => j);
  for (let i = 1; i <= q.length; i++) {
    const cur = [i];
    for (let j = 1; j <= word.length; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (q[i - 1] === word[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && q[i - 1] === word[j - 2] && q[i - 2] === word[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur.push(d);
    }
    prev2 = prev;
    prev = cur;
  }
  return Math.min(...prev);
}

/** 0 = best; null = no match. */
function tokenScore(t: string, words: string[]): number | null {
  if (words.includes(t)) return 0;
  if (words.some((w) => w.startsWith(t))) return 1;
  if (t.length >= 3 && words.some((w) => w.includes(t))) return 2;
  const allowed = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0;
  if (!allowed) return null;
  const best = Math.min(...words.filter((w) => w[0] === t[0]).map((w) => prefixDistance(t, w)));
  return best <= allowed ? 3 + best : null;
}

/** Every typed word has to match; hits in the name rank above hits in other names. */
export function score(query: string, item: Searchable): number | null {
  const tokens = normalize(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return null;
  const nameText = normalize(item.name);
  const name = nameText.split(' ');
  const alias = normalize(item.alias ?? '').split(' ').filter(Boolean);
  const q = tokens.join(' ');
  if (nameText === q || nameText.replace(/ /g, '') === tokens.join('')) return 0;
  let sum = nameText.startsWith(q) ? 0 : 1;
  for (const t of tokens) {
    const inName = tokenScore(t, name);
    const inAlias = alias.length ? tokenScore(t, alias) : null;
    const s = Math.min(inName ?? Infinity, (inAlias ?? Infinity) + 2.5);
    if (s === Infinity) return null;
    sum += s;
  }
  return sum + 0.1;
}

/** Matches, best first; equal scores keep their original order. */
export function search<T extends Searchable>(query: string, items: T[]): T[] {
  return items
    .map((item) => ({ item, s: score(query, item) }))
    .filter((x): x is { item: T; s: number } => x.s !== null)
    .sort((a, b) => a.s - b.s)
    .map((x) => x.item);
}
