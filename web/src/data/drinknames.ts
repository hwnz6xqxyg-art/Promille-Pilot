/**
 * English names of the built-in drinks. Stored drinks keep the German name, which is
 * their identity; only what is shown (and searched) is translated. Drinks not listed
 * here have the same name in both languages.
 */
import { LANG } from '../lib/lang';
import { score, search, type Searchable } from '../lib/search';

const NAMES: Record<string, string> = {
  Bier: 'Beer', Weizen: 'Wheat beer', Radler: 'Shandy', Wein: 'Wine', Sekt: 'Sparkling wine', Longdrink: 'Long drink',
  Helles: 'Helles (lager)', Alt: 'Altbier', Dunkles: 'Dark lager', Bockbier: 'Bock', 'Tequila-Bier': 'Tequila beer', Alster: 'Alster (shandy)',
  'Biermix Cola': 'Beer & cola', 'Alkoholfreies Bier': 'Alcohol-free beer',
  Rotwein: 'Red wine', Weißwein: 'White wine', Weinschorle: 'Wine spritzer', Champagner: 'Champagne', Glühwein: 'Mulled wine',
  Federweißer: 'Federweisser', Portwein: 'Port', Apfelwein: 'Apple wine',
  'Wodka Energy': 'Vodka Energy', 'Wodka Lemon': 'Vodka Bitter Lemon', 'Wodka O': 'Vodka Orange', 'Wodka Soda': 'Vodka Soda',
  'Kräuterlikör Energy': 'Herbal Liqueur Energy', 'Batida Kirsch': 'Batida Cherry', 'Dosen-Mix': 'Canned cocktail',
  Wodka: 'Vodka', Kräuterlikör: 'Herbal liqueur', Pfeffi: 'Peppermint liqueur', Obstler: 'Fruit brandy', Absinth: 'Absinthe',
  Eierlikör: 'Advocaat', Fruchtlikör: 'Fruit liqueur',
};

/** Further English words people may type, by German name. */
const WORDS: Record<string, string> = {
  Helles: 'pale', Hefeweizen: 'wheat beer', Kristallweizen: 'clear wheat beer', Kellerbier: 'unfiltered',
  Dunkles: 'dark beer', Sekt: 'bubbly', Prosecco: 'sparkling wine', Crémant: 'sparkling wine', Feuerzangenbowle: 'punch',
  Federweißer: 'new wine', Sangria: 'punch', 'Espresso Martini': 'coffee', Mojito: 'mint', 'Strawberry Daiquiri': 'strawberry',
  'Pornstar Martini': 'passion fruit', 'Amaretto Sour': 'almond', 'Gin Sour': 'lemon', 'Piña Colada': 'coconut pineapple',
  'Swimming Pool': 'coconut', 'Sex on the Beach': 'peach', 'White Russian': 'cream', 'Black Russian': 'coffee',
  'Limoncello Spritz': 'lemon', Hugo: 'elderflower', Bellini: 'peach', Mimosa: 'orange juice', 'Irish Coffee': 'cream',
  'Whiskey Cola': 'jack coke', 'Cuba Libre': 'rum coke', 'Kräuterlikör Energy': 'jagerbomb', 'Malibu Orange': 'coconut',
  'Batida Kirsch': 'coconut', 'Hard Seltzer': 'can', Mexikaner: 'tomato', 'Berliner Luft': 'peppermint', 'Kleiner Feigling': 'fig',
  Korn: 'grain schnapps', Obstler: 'schnapps pear plum', Limoncello: 'lemon', Amaretto: 'almond', Eierlikör: 'egg liqueur eggnog',
  Fruchtlikör: 'sour apple cherry peach',
};

export function drinkName(name: string): string {
  return LANG === 'en' && Object.prototype.hasOwnProperty.call(NAMES, name) ? NAMES[name] : name;
}

/** Search by the shown name; in English the German name and words still work, ranked just behind. */
export function searchDrinks<T extends Searchable>(query: string, items: T[]): T[] {
  if (LANG === 'de') return search(query, items);
  return items
    .map((item) => {
      const shown = score(query, { name: drinkName(item.name), alias: `${item.alias ?? ''} ${WORDS[item.name] ?? ''}` });
      const german = score(query, item);
      return { item, s: Math.min(shown ?? Infinity, (german ?? Infinity) + 0.5) };
    })
    .filter((x) => x.s < Infinity)
    .sort((a, b) => a.s - b.s)
    .map((x) => x.item);
}
