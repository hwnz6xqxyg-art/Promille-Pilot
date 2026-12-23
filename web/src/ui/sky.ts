/**
 * The sky behind the co-pilot. One scene per mood; the gradient itself is CSS
 * (.sky-<mood>), this file draws what floats in it. The pilot stands right of the
 * centre, so light sources and busy shapes stay there and the ‰ value on the left
 * always has a calm, dark ground.
 */
import type { Mood } from '../mood';

const cloud = (x: number, y: number, s: number, fill: string, o: number, cls = 'k-drift'): string =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path class="${cls}" d="M12 40 C-6 40 -4 18 14 20 C16 2 42 -2 50 12 C62 2 82 8 82 22 C98 20 100 40 84 40 Z" fill="${fill}" opacity="${o}"/></g>`;

const stars = (list: Array<[number, number, number]>): string =>
  list.map(([x, y, r], i) => `<circle class="k-twinkle" style="animation-delay:${(i * 0.7) % 4}s" cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('');

const SCENE: Record<Mood, string> = {
  // Blue hour at the airfield.
  ready:
    stars([[44, 97, 1.4], [122, 92, 1], [168, 102, 1.6], [196, 40, 1.1], [236, 88, 1.2], [356, 52, 1.5], [312, 34, 1]]) +
    `<path d="M352 96 a20 20 0 1 1 -22 -30 a16 16 0 0 0 22 30z" fill="#fff2cf"/>` +
    cloud(206, 108, 0.8, '#cfe0ff', 0.28) + cloud(-20, 160, 1, '#9dbdf5', 0.16, 'k-drift-2') +
    `<path d="M0 236 Q70 206 150 230 T320 218 T390 226 V330 H0Z" fill="#16387c"/><path d="M0 262 Q120 244 240 252 T390 246 V330 H0Z" fill="#0c2459"/>` +
    [180, 203, 226].map((x, i) => `<circle class="k-twinkle k-lights" style="animation-delay:${i * 0.5}s" cx="${x}" cy="${254 - i}" r="2.6" fill="#ffcf5c"/>`).join(''),
  // Through the clouds, everything streams downwards.
  climbing:
    `<g class="k-rise">` + cloud(196, 60, 1.1, '#fff', 0.5) + cloud(20, 84, 0.7, '#fff', 0.16) + cloud(300, 190, 1.3, '#ffe6cf', 0.6) + cloud(120, 210, 0.9, '#fff', 0.2) + `</g>` +
    `<g class="k-streak" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5"><path d="M214 96v34M366 74v44M190 190v26M348 200v30M152 60v22"/></g>` +
    `<path class="k-drift-2" d="M34 128 l12 -5 l12 5 M70 112 l9 -4 l9 4" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity=".45"/>` +
    cloud(210, 262, 2.2, '#ffd9b8', 0.55, 'k-drift-2') + cloud(-30, 282, 1.8, '#b9cdf7', 0.22),
  // Above the cloud sea, moon behind.
  cruising:
    `<circle cx="296" cy="142" r="86" fill="#fff2cf" opacity=".12"/><circle cx="296" cy="142" r="66" fill="#ffeec4"/>` +
    `<circle cx="336" cy="104" r="8" fill="#f1d797"/><circle cx="252" cy="116" r="6" fill="#f1d797"/><circle cx="346" cy="152" r="5" fill="#f1d797"/>` +
    stars([[30, 97, 1.6], [92, 93, 1.1], [150, 99, 1.3], [178, 52, 1.7], [206, 118, 1], [376, 60, 1.4]]) +
    cloud(-26, 214, 1.9, '#8f98dd', 0.2, 'k-drift-2') + cloud(120, 232, 2, '#b4b6f0', 0.35) + cloud(236, 214, 2.1, '#d9d6ff', 0.6, 'k-drift-2') +
    `<path d="M-20 300 C10 262 60 268 84 288 C110 262 160 262 184 288 C214 258 270 262 290 286 C322 262 380 266 410 296 V340 H-20Z" fill="#c9c8f6" opacity=".4"/>`,
  // Rain over the airfield.
  grounded:
    cloud(120, 26, 1.7, '#8593b3', 0.5, 'k-drift-2') + cloud(-30, 40, 1.8, '#5d6b8e', 0.6) + cloud(256, 14, 1.8, '#aab6d0', 0.45) +
    `<g class="k-rain" stroke="#a9d3f5" stroke-width="2.2" stroke-linecap="round" opacity=".5">` +
    Array.from({ length: 34 }, (_, i) => {
      const x = (i * 67) % 400;
      const y = (i * 97) % 330;
      return `<path d="M${x} ${y - 30}l-5 16M${x} ${y - 360}l-5 16"/>`;
    }).join('') +
    `</g><path d="M0 240 Q90 214 190 232 T390 222 V330 H0Z" fill="#232f4e"/>` +
    `<path d="M0 262 Q130 246 390 252 V330 H0Z" fill="#17203a"/>`,
  // Morning on the runway.
  landed:
    `<g class="k-rays" opacity=".2">` +
    Array.from({ length: 12 }, (_, i) => `<path d="M291 150 L262 -290 H320 Z" fill="#fff0c9" transform="rotate(${i * 30} 291 150)"/>`).join('') +
    `</g><circle cx="291" cy="150" r="92" fill="#ffe9b0" opacity=".35"/><circle cx="291" cy="150" r="72" fill="#ffdf8f"/>` +
    cloud(20, 92, 0.8, '#ffd3bd', 0.3) + cloud(170, 66, 0.9, '#fff', 0.55, 'k-drift-2') +
    `<path d="M0 234 Q70 202 150 228 T300 216 T390 226 V330 H0Z" fill="#4b3a7c"/><path d="M0 260 Q120 238 240 250 T390 246 V330 H0Z" fill="#33306f"/>`,
};

export function skySvg(mood: Mood): string {
  return `<svg class="sky-props" viewBox="0 0 390 330" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${SCENE[mood]}</svg>`;
}
