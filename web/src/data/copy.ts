/**
 * Everything the co-pilot says. House rules: du-form, short, warm, dry. Never funny
 * about being drunk, never praise for drinking or a level, never "du kannst fahren".
 * Flight words describe time and direction only.
 */
import type { Mood, Status } from '../mood';
import type { DrinkSession } from '../state/persistence';
import { fmtClock, fmtDur, fmtDec, fmtP } from '../lib/format';

/** From this level on, the emergency line stays visible. */
const EMERGENCY_FROM = 1.5;

const LINES: Record<Exclude<Mood, 'grounded'>, string[]> = {
  ready: [
    'Klemmbrett liegt bereit. Schon was gegessen? Ich frag nur als Co-Pilot.',
    'Alles ruhig im Cockpit. Ein Abend ganz ohne ist übrigens auch ein guter Flug.',
    'Ich schreib heute mit. Du kümmerst dich um die Gesellschaft.',
  ],
  climbing: [
    'Der letzte Drink ist noch nicht ganz angekommen. Gute Zeit für ein Wasser.',
    'Da kommt noch was nach. Lass dir Zeit, ich hab den Höhenmesser im Blick.',
    'Die Kurve steigt noch. Dein Körper ist langsamer als der Service hier.',
  ],
  cruising: [
    'Rund 0,1 ‰ pro Stunde, schneller geht es nicht. Ich hab nachgefragt.',
    'Es geht gemächlich runter. Hetzen lässt sich der Abbau leider nicht.',
    'Ruhige Luft. Was zu knabbern wäre jetzt eine solide Idee.',
  ],
  landed: [
    'Geschätzt zurück bei 0,0. Was Ordentliches essen klingt nach einem Plan.',
    'Wieder unten. Müdigkeit steht übrigens auf keinem Promillerechner.',
    'Rechnerisch bei 0,0. Mein Kaffee ist fertig, wie sieht’s bei dir aus?',
  ],
};

/** The line for the speech bubble. `seed` keeps it stable until something changes. */
export function bubbleLine(s: Status, seed: number): string {
  if (s.mood !== 'grounded') {
    const lines = LINES[s.mood];
    return lines[seed % lines.length];
  }
  if (s.bac >= EMERGENCY_FROM) {
    return 'Jetzt nur noch Wasser, und bleib nicht allein. Ist jemand kaum ansprechbar oder atmet komisch: sofort 112.';
  }
  if (s.limit === 0) return 'Dein Limit ist 0,0. Heute übernimmt also Bahn, Taxi oder jemand Nüchternes den Heimweg.';
  if (!s.over) return 'Achtung, da kommt noch mehr an. Kein Drink mehr, dafür Wasser und ein Heimweg ohne Auto.';
  return 'Wasser, was Warmes essen, und nach Hause geht’s mit Bahn, Taxi oder guten Freunden.';
}

export function statusWord(s: Status): string {
  switch (s.mood) {
    case 'ready': return 'Alles ruhig';
    case 'climbing': return 'Steigt noch';
    case 'cruising': return 'Sinkt langsam';
    case 'grounded': return s.over ? 'Über deinem Limit' : 'Bald über Limit';
    case 'landed': return 'Gelandet';
  }
}

/** One factual line under the status word. */
export function statusDetail(s: Status): string {
  if (s.mood === 'ready') return `Dein Limit: ${fmtDec(s.limit)} ‰`;
  if (s.peakAhead) return `bis ${fmtP(s.peakAhead.bac)} ‰ um ${fmtClock(s.peakAhead.t)}`;
  if (s.mood === 'landed') return 'Nur eine Schätzung';
  return `Dein Limit: ${fmtDec(s.limit)} ‰`;
}

export function nudgeLine(drinksSinceWater: number): string {
  return `${drinksSinceWater} Drinks ohne Wasser dazwischen. Ein Glas senkt den Wert nicht, tut aber gut.`;
}

/** The logbook's remark: only ever about water and pauses, never about amounts or levels. */
export function logbookRemark(s: DrinkSession): string {
  const waters = s.waters.length;
  const times = s.drinks.map((d) => d.timestamp).sort((a, b) => a - b);
  let pause = 0;
  for (let i = 1; i < times.length; i++) pause = Math.max(pause, times[i] - times[i - 1]);
  const pauseText = pause >= 90 * 60000 ? ` Längste Pause: ${fmtDur(pause)}.` : '';
  if (waters === 0) return `Kein Wasser im Logbuch. Nächstes Mal erinnere ich dich gern wieder.${pauseText}`;
  if (waters >= s.drinks.length) return `Zu jedem Drink ein Wasser. So fliegt man vorausschauend.${pauseText}`;
  return `${waters === 1 ? 'Ein Glas' : `${waters} Gläser`} Wasser dabei. Dein Morgen sagt danke.${pauseText}`;
}
