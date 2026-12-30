/**
 * Built-in drinks list, so nobody has to know millilitres and Vol.-% by heart.
 * Ships with the app: no network, no AI.
 *
 * All values are typical, not exact. Mixed drinks are computed from their recipe
 * (mostly IBA, else common bar measures) instead of typing in a finished strength:
 * amount = everything in the glass WITHOUT melted ice, strength = pure alcohol / amount.
 * Ice water changes amount and strength in opposite ways, so the alcohol, which is all
 * the estimate depends on, stays right. Where sources differ, the stronger value is used.
 */
import { tr } from '../lib/lang';
import { fmtDrinkDetail } from '../lib/format';
import type { DrinkPreset } from './presets';

export type Category = 'bier' | 'wein' | 'cocktail' | 'longdrink' | 'shot';

export const CATEGORIES: Array<{ id: Category; label: string }> = [
  { id: 'bier', label: tr('Bier', 'Beer') },
  { id: 'wein', label: tr('Wein & Sekt', 'Wine & bubbly') },
  { id: 'cocktail', label: 'Cocktails' },
  { id: 'longdrink', label: tr('Longdrinks', 'Long drinks') },
  { id: 'shot', label: tr('Shots & Likör', 'Shots & liqueurs') },
];

export interface CatalogDrink extends DrinkPreset {
  cat: Category;
  /** Other names people type. */
  alias: string;
  /** False for the extra glass sizes, which only show up in a search. */
  main: boolean;
}

// Strengths of the ingredients, Vol.-%.
const SPIRIT = 40; // vodka, gin, rum, tequila, whisky, brandy, triple sec, cachaça
const COFFEE = 20; // coffee liqueur
const LIQUEUR = 20; // peach, melon, passion fruit liqueur
const CREAM = 17; // Irish cream
const CAMPARI = 25;
const APEROL = 11;
const VERMOUTH = 18;
const SPARKLING = 12;
const NONE = 0; // juice, syrup, soda, cream, espresso

type Pour = [ml: number, abv: number];
type Row = [e: string, name: string, sizes: number[], abv: number, alias?: string];
type Mix = [e: string, name: string, pours: Pour[], alias?: string];

const BEER: Row[] = [
  ['🍺', 'Pils', [500, 330, 300], 5, 'pilsner pilsener'],
  ['🍺', 'Helles', [500, 330, 1000], 5.2, 'hell lager export mass'],
  ['🍺', 'Kölsch', [200, 300], 5, 'koelsch stange'],
  ['🍺', 'Alt', [200, 300], 5, 'altbier'],
  ['🌾', 'Hefeweizen', [500, 300], 5.5, 'weissbier weizenbier hefe'],
  ['🌾', 'Kristallweizen', [500], 5.5, 'weissbier'],
  ['🍺', 'Dunkles', [500], 5.2, 'dunkel schwarzbier'],
  ['🍺', 'Kellerbier', [500], 5.4, 'zwickel naturtrueb'],
  ['🍻', 'Festbier', [1000, 500], 6.3, 'mass oktoberfest wiesn'],
  ['🍺', 'Bockbier', [500, 330], 7, 'bock starkbier maibock'],
  ['🍺', 'Doppelbock', [500, 330], 8, 'starkbier'],
  ['🍺', 'IPA', [330, 500], 6.5, 'india pale ale craft'],
  ['🍺', 'Pale Ale', [330, 500], 5.6, 'craft'],
  ['🍺', 'Stout', [500, 330], 4.5, 'irish porter'],
  ['🍺', 'Tequila-Bier', [330], 5.9, 'aromatisiertes bier'],
  ['🍋', 'Alster', [500, 330], 2.5, 'radler russ biermix'],
  ['🍺', 'Biermix Cola', [500, 330], 3.1, 'diesel colaweizen krefelder'],
  ['🍺', 'Alkoholfreies Bier', [500, 330], 0.5, 'alkoholfrei'],
];

const WINE: Row[] = [
  ['🍷', 'Rotwein', [200, 100], 13.5, 'rot merlot'],
  ['🍷', 'Primitivo', [200, 100], 14.5, 'rotwein'],
  ['🍷', 'Weißwein', [200, 100], 12.5, 'weiss riesling grauburgunder lugana'],
  ['🍷', 'Rosé', [200, 100], 12.5, 'rose wein'],
  ['🍷', 'Weinschorle', [200, 500], 6.5, 'schorle gespritzter dubbeglas'],
  ['🥂', 'Prosecco', [100, 200], 11, 'schaumwein'],
  ['🥂', 'Champagner', [100], 12.5, 'champagne'],
  ['🥂', 'Crémant', [100], 12.5, 'cremant schaumwein'],
  ['🍷', 'Glühwein', [200], 11, 'gluehwein weihnachtsmarkt punsch'],
  ['🍷', 'Feuerzangenbowle', [200], 16, 'punsch weihnachtsmarkt'],
  ['🍷', 'Federweißer', [200, 500], 10.5, 'federweisser neuer wein sturm suser'],
  ['🍷', 'Sangria', [300], 9, 'bowle'],
  ['🍷', 'Portwein', [50], 20, 'port sherry'],
  ['🧃', 'Apfelwein', [300, 500], 6, 'aeppler ebbelwoi most'],
  ['🧃', 'Cider', [330, 500], 5, 'cidre'],
  ['🍶', 'Sake', [100], 15.5, 'reiswein'],
];

const COCKTAILS: Mix[] = [
  ['🍸', 'Espresso Martini', [[50, SPIRIT], [30, COFFEE], [40, NONE]], 'expresso kaffee'],
  ['🍹', 'Mojito', [[45, SPIRIT], [20, NONE], [95, NONE]], 'minze rum'],
  ['🍹', 'Caipirinha', [[60, SPIRIT], [30, NONE]], 'caipi cachaca'],
  ['🍹', 'Caipiroska', [[60, SPIRIT], [30, NONE]], 'caipi wodka'],
  ['🍸', 'Margarita', [[50, SPIRIT], [20, SPIRIT], [15, NONE]], 'tequila'],
  ['🍸', 'Daiquiri', [[60, SPIRIT], [30, NONE]], 'rum'],
  ['🍹', 'Strawberry Daiquiri', [[60, SPIRIT], [110, NONE]], 'erdbeer'],
  ['🍸', 'Cosmopolitan', [[40, SPIRIT], [15, SPIRIT], [45, NONE]], 'cosmo'],
  ['🍸', 'Martini', [[60, SPIRIT], [10, VERMOUTH]], 'dry wodka gin'],
  ['🍸', 'Pornstar Martini', [[50, SPIRIT], [20, LIQUEUR], [50, SPARKLING], [40, NONE]], 'passion star maracuja'],
  ['🥃', 'Negroni', [[30, SPIRIT], [30, CAMPARI], [30, VERMOUTH]], 'campari'],
  ['🥃', 'Old Fashioned', [[45, SPIRIT], [10, NONE]], 'whiskey bourbon'],
  ['🥃', 'Whiskey Sour', [[45, SPIRIT], [45, NONE]], 'whisky bourbon'],
  ['🥃', 'Amaretto Sour', [[60, 28], [45, NONE]], 'mandel'],
  ['🍸', 'Gin Sour', [[50, SPIRIT], [45, NONE]], 'zitrone'],
  ['🍸', 'Gin Basil Smash', [[60, SPIRIT], [50, NONE]], 'basilikum'],
  ['🍸', 'Manhattan', [[50, SPIRIT], [20, VERMOUTH]], 'whiskey'],
  ['🍹', 'Mai Tai', [[60, SPIRIT], [15, SPIRIT], [50, NONE]], 'rum'],
  ['🍹', 'Piña Colada', [[50, SPIRIT], [80, NONE]], 'pina kokos rum'],
  ['🍹', 'Swimming Pool', [[60, SPIRIT], [20, LIQUEUR], [120, NONE]], 'kokos blue curacao'],
  ['🍹', 'Zombie', [[120, SPIRIT], [15, 11], [40, NONE]], 'rum tiki'],
  ['🍹', 'Sex on the Beach', [[40, SPIRIT], [20, LIQUEUR], [80, NONE]], 'pfirsich'],
  ['🍹', 'Tequila Sunrise', [[45, SPIRIT], [105, NONE]], 'orange'],
  ['🍹', 'Long Island Iced Tea', [[75, SPIRIT], [75, NONE]], 'longisland eistee'],
  ['🍸', 'White Russian', [[50, SPIRIT], [20, COFFEE], [30, NONE]], 'sahne dude'],
  ['🍸', 'Black Russian', [[50, SPIRIT], [20, COFFEE]], 'kaffee'],
  ['🍹', 'Aperol Spritz', [[60, APEROL], [90, SPARKLING], [30, NONE]], 'aperol sprizz veneziano'],
  ['🍹', 'Campari Spritz', [[60, CAMPARI], [90, SPARKLING], [30, NONE]], 'sprizz'],
  ['🍹', 'Limoncello Spritz', [[60, 30], [90, SPARKLING], [30, NONE]], 'zitrone sprizz'],
  ['🥂', 'Hugo', [[150, SPARKLING], [20, NONE], [30, NONE]], 'holunder spritz'],
  ['🥂', 'Bellini', [[100, SPARKLING], [50, NONE]], 'pfirsich'],
  ['🥂', 'Mimosa', [[75, SPARKLING], [75, NONE]], 'orangensaft sekt'],
  ['🍸', 'French 75', [[30, SPIRIT], [30, NONE], [90, SPARKLING]], 'gin champagner'],
  ['☕', 'Irish Coffee', [[50, SPIRIT], [170, NONE]], 'whiskey kaffee'],
];

const LONGDRINKS: Mix[] = [
  ['🥤', 'Gin Tonic', [[50, SPIRIT], [150, NONE]], 'gt g&t'],
  ['🥤', 'Wodka Energy', [[50, SPIRIT], [200, NONE]], 'vodka bull'],
  ['🥤', 'Wodka Lemon', [[50, SPIRIT], [150, NONE]], 'vodka bitter'],
  ['🥤', 'Wodka O', [[50, SPIRIT], [150, NONE]], 'vodka orange screwdriver'],
  ['🥤', 'Wodka Soda', [[50, SPIRIT], [150, NONE]], 'vodka'],
  ['🥤', 'Cuba Libre', [[50, SPIRIT], [130, NONE]], 'rum cola'],
  ['🥤', 'Whiskey Cola', [[50, SPIRIT], [150, NONE]], 'whisky jacky bourbon'],
  ['🥤', 'Korn Cola', [[50, 38], [150, NONE]], 'fako'],
  ['🥤', 'Asbach Cola', [[50, 36], [150, NONE]], 'weinbrand huetchen'],
  ['🥤', 'Kräuterlikör Energy', [[40, 35], [160, NONE]], 'jaegermeister jaegerbomb bomb flying hirsch'],
  ['🥤', 'Moscow Mule', [[45, SPIRIT], [130, NONE]], 'wodka ginger beer ingwer'],
  ['🥤', 'Munich Mule', [[50, SPIRIT], [130, NONE]], 'gin ginger beer ingwer'],
  ['🥤', 'Dark ’n’ Stormy', [[60, SPIRIT], [100, NONE]], 'dark and stormy rum ginger'],
  ['🥤', 'Campari Orange', [[50, CAMPARI], [150, NONE]], 'campari o'],
  ['🥤', 'Lillet Wild Berry', [[50, VERMOUTH], [100, NONE]], 'beeren'],
  ['🥤', 'Malibu Orange', [[50, 21], [150, NONE]], 'kokos maracuja'],
  ['🥤', 'Batida Kirsch', [[50, 16], [150, NONE]], 'kokos'],
  ['🥤', 'Paloma', [[50, SPIRIT], [120, NONE]], 'tequila grapefruit'],
  ['🥤', 'Dosen-Mix', [[330, 10]], 'dose cola whiskey premix'],
  ['🥤', 'Hard Seltzer', [[330, 5]], 'dose selzer'],
];

const SHOTS: Row[] = [
  ['🥃', 'Wodka', [20, 40], 40, 'vodka'],
  ['🥃', 'Tequila', [20, 40], 40, 'salz zitrone'],
  ['🥃', 'Mexikaner', [20], 15, 'tomate'],
  ['🥃', 'Jägermeister', [20, 40], 35, 'jaegermeister jaegi kraeuterlikoer'],
  ['🥃', 'Kräuterlikör', [20, 40], 35, 'kraeuter ramazzotti averna bitter'],
  ['🥃', 'Underberg', [20], 44, 'kraeuter magenbitter'],
  ['🥃', 'Berliner Luft', [20, 40], 18, 'pfeffi pfefferminz'],
  ['🥃', 'Pfeffi', [20, 40], 18, 'pfefferminzlikoer minze'],
  ['🥃', 'Kleiner Feigling', [20], 20, 'feige'],
  ['🥃', 'Klopfer', [20], 18, 'party shot'],
  ['🥃', 'Korn', [20, 40], 38, 'doppelkorn'],
  ['🥃', 'Obstler', [20], 40, 'obstbrand williams birne kirschwasser marille'],
  ['🥃', 'Grappa', [20], 42, 'trester'],
  ['🥃', 'Ouzo', [20, 40], 40, 'anis'],
  ['🥃', 'Raki', [40, 20], 45, 'anis yeni'],
  ['🥃', 'Sambuca', [20, 40], 40, 'anis kaffeebohnen'],
  ['🥃', 'Whisky', [40, 20], 43, 'whiskey scotch bourbon'],
  ['🥃', 'Rum', [40, 20], 40, 'brauner'],
  ['🥃', 'Gin', [40, 20], 43, 'pur'],
  ['🥃', 'Cognac', [20, 40], 40, 'weinbrand brandy'],
  ['🥃', 'Absinth', [20], 66, 'absinthe gruene fee'],
  ['🥃', 'B-52', [60], 26, 'b52 kahlua baileys'],
  ['🥃', 'Baileys', [40, 20], CREAM, 'irish cream sahnelikoer'],
  ['🥃', 'Limoncello', [20, 40], 30, 'zitrone'],
  ['🥃', 'Amaretto', [40, 20], 28, 'mandel'],
  ['🥃', 'Eierlikör', [40, 20], 20, 'eier verpoorten'],
  ['🥃', 'Fruchtlikör', [20, 40], 20, 'saurer apfel kirsch pfirsich'],
];

function rows(cat: Category, list: Row[]): CatalogDrink[] {
  return list.flatMap(([e, name, sizes, abv, alias = '']) =>
    sizes.map((vol, i) => ({ e, name, vol, abv, detail: fmtDrinkDetail(vol, abv), cat, alias, main: i === 0 })),
  );
}

function mixes(cat: Category, list: Mix[]): CatalogDrink[] {
  return list.map(([e, name, pours, alias = '']) => {
    const vol = Math.round(pours.reduce((sum, [ml]) => sum + ml, 0) / 10) * 10;
    const alcohol = pours.reduce((sum, [ml, abv]) => sum + (ml * abv) / 100, 0);
    // Rounded up to 0.1: never less alcohol than the recipe. (The epsilon absorbs float noise.)
    const abv = Math.ceil((alcohol / vol) * 1000 - 1e-6) / 10;
    return { e, name, vol, abv, detail: fmtDrinkDetail(vol, abv), cat, alias, main: true };
  });
}

export const CATALOG: CatalogDrink[] = [
  ...rows('bier', BEER),
  ...rows('wein', WINE),
  ...mixes('cocktail', COCKTAILS),
  ...mixes('longdrink', LONGDRINKS),
  ...rows('shot', SHOTS),
];
