/**
 * Everything the co-pilot says. House rules: du-form, short, warm, dry. Never funny
 * about being drunk, never praise for drinking or a level, never "du kannst fahren".
 * Flight words describe time and direction only.
 */
import { tr } from '../lib/lang';
import type { Mood, Status } from '../mood';
import type { DrinkSession } from '../state/persistence';
import { fmtClock, fmtDur, fmtDec, fmtP } from '../lib/format';

/** From this level on, the emergency line stays visible. */
const EMERGENCY_FROM = 1.5;

const LINES: Record<Exclude<Mood, 'grounded'>, string[]> = {
  ready: [
    tr('Klemmbrett liegt bereit. Schon was gegessen? Ich frag nur als Co-Pilot.', 'Clipboard’s ready. Eaten anything yet? Just asking as your co-pilot.'),
    tr('Alles ruhig im Cockpit. Ein Abend ganz ohne ist übrigens auch ein guter Flug.', 'All quiet in the cockpit. An evening without any is a good flight too, by the way.'),
    tr('Ich schreib heute mit. Du kümmerst dich um die Gesellschaft.', 'I’ll take the notes tonight. You look after the company.'),
  ],
  climbing: [
    tr('Der letzte Drink ist noch nicht ganz angekommen. Gute Zeit für ein Wasser.', 'Your last drink hasn’t fully arrived yet. Good time for some water.'),
    tr('Da kommt noch was nach. Lass dir Zeit, ich hab den Höhenmesser im Blick.', 'There’s more on its way. Take your time, I’m watching the altimeter.'),
    tr('Die Kurve steigt noch. Dein Körper ist langsamer als der Service hier.', 'The curve is still climbing. Your body is slower than the service here.'),
  ],
  cruising: [
    tr('Rund 0,1 ‰ pro Stunde, schneller geht es nicht. Ich hab nachgefragt.', 'About 0.1 ‰ per hour, it won’t go any faster. I asked.'),
    tr('Es geht gemächlich runter. Hetzen lässt sich der Abbau leider nicht.', 'Coming down at a leisurely pace. Sadly, there’s no way to rush it.'),
    tr('Ruhige Luft. Was zu knabbern wäre jetzt eine solide Idee.', 'Calm air. A snack would be a solid idea right now.'),
  ],
  landed: [
    tr('Geschätzt zurück bei 0,0. Was Ordentliches essen klingt nach einem Plan.', 'Back at an estimated 0.0. A proper meal sounds like a plan.'),
    tr('Wieder unten. Müdigkeit steht übrigens auf keinem Promillerechner.', 'Back down. No calculator shows how tired you are, by the way.'),
    tr('Rechnerisch bei 0,0. Mein Kaffee ist fertig, wie sieht’s bei dir aus?', 'At 0.0 by the numbers. My coffee’s ready, how about yours?'),
  ],
};

/** The line for the speech bubble. `seed` keeps it stable until something changes. */
export function bubbleLine(s: Status, seed: number): string {
  if (s.mood !== 'grounded') {
    const lines = LINES[s.mood];
    return lines[seed % lines.length];
  }
  if (s.bac >= EMERGENCY_FROM) {
    return tr('Jetzt nur noch Wasser, und bleib nicht allein. Ist jemand kaum ansprechbar oder atmet komisch: sofort 112.', 'Only water from now on, and don’t stay alone. If someone barely responds or breathes strangely, call emergency services at once: 112 in the EU, 911 in the US.');
  }
  if (s.limit === 0) return tr('Dein Limit ist 0,0. Heute übernimmt also Bahn, Taxi oder jemand Nüchternes den Heimweg.', 'Your limit is 0.0. So tonight a train, a taxi or someone sober takes you home.');
  if (!s.over) return tr('Achtung, da kommt noch mehr an. Kein Drink mehr, dafür Wasser und ein Heimweg ohne Auto.', 'Careful, there’s more on its way. No more drinks; have some water and get home without the car.');
  return tr('Wasser, was Warmes essen, und nach Hause geht’s mit Bahn, Taxi oder guten Freunden.', 'Water, something warm to eat, and then home by train, by taxi or with good friends.');
}

export function statusWord(s: Status): string {
  switch (s.mood) {
    case 'ready': return tr('Alles ruhig', 'All quiet');
    case 'climbing': return tr('Steigt noch', 'Still rising');
    case 'cruising': return tr('Sinkt langsam', 'Slowly falling');
    case 'grounded': return s.over ? tr('Über deinem Limit', 'Over your limit') : tr('Bald über Limit', 'Over limit soon');
    case 'landed': return tr('Gelandet', 'Landed');
  }
}

/** One factual line under the status word. */
export function statusDetail(s: Status): string {
  if (s.mood === 'ready') return `${tr('Dein Limit', 'Your limit')}: ${fmtDec(s.limit)} ‰`;
  if (s.peakAhead) return `${tr('bis', 'up to')} ${fmtP(s.peakAhead.bac)} ‰ ${tr('um', 'at')} ${fmtClock(s.peakAhead.t)}`;
  if (s.mood === 'landed') return tr('Nur eine Schätzung', 'Only an estimate');
  return `${tr('Dein Limit', 'Your limit')}: ${fmtDec(s.limit)} ‰`;
}

export function nudgeLine(drinksSinceWater: number): string {
  return tr(`${drinksSinceWater} Drinks ohne Wasser dazwischen. Ein Glas senkt den Wert nicht, tut aber gut.`, `${drinksSinceWater} drinks without water in between. A glass won’t lower the value, but it does you good.`);
}

/** The logbook's remark: only ever about water and pauses, never about amounts or levels. */
export function logbookRemark(s: DrinkSession): string {
  const waters = s.waters.length;
  const times = s.drinks.map((d) => d.timestamp).sort((a, b) => a - b);
  let pause = 0;
  for (let i = 1; i < times.length; i++) pause = Math.max(pause, times[i] - times[i - 1]);
  const pauseText = pause >= 90 * 60000 ? tr(` Längste Pause: ${fmtDur(pause)}.`, ` Longest break: ${fmtDur(pause)}.`) : '';
  if (waters === 0) return tr(`Kein Wasser im Logbuch. Nächstes Mal erinnere ich dich gern wieder.${pauseText}`, `No water in the logbook. Happy to remind you again next time.${pauseText}`);
  if (waters >= s.drinks.length) return tr(`Zu jedem Drink ein Wasser. So fliegt man vorausschauend.${pauseText}`, `A water for every drink. That’s flying with foresight.${pauseText}`);
  return tr(`${waters === 1 ? 'Ein Glas' : `${waters} Gläser`} Wasser dabei. Dein Morgen sagt danke.${pauseText}`, `${waters === 1 ? 'One glass' : `${waters} glasses`} of water. Your morning says thanks.${pauseText}`);
}
