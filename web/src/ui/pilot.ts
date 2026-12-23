/**
 * The co-pilot: a layered inline SVG. Cap, head, scarf and uniform are shared; each
 * mood brings its own face, arms and prop. Animated parts carry p-* classes that
 * styles.css drives (blink, float, scarf), so reduced motion switches them off there.
 */
import type { Mood } from '../mood';

const INK = '#101d42';
const SKIN = '#ffe3c9';
const SKIN_SHADE = '#f3c5a0';
const JACKET = '#2f62c9';
const JACKET_SHADE = '#2450aa';
const GOLD = '#ffcf5c';
const SCARF = '#ff8f4d';
const SCARF_SHADE = '#e46f30';
const HAIR = '#74462a';

let uid = 0;

/** An arm: sleeve from shoulder to wrist, two captain's stripes at the cuff, a mitten. */
function arm(d: string, cuff: string, hx: number, hy: number, thumb = ''): string {
  return (
    `<path d="${d}" fill="none" stroke="${JACKET_SHADE}" stroke-width="24" stroke-linecap="round"/>` +
    `<path d="${d}" fill="none" stroke="${JACKET}" stroke-width="19" stroke-linecap="round"/>` +
    `<path d="${cuff}" fill="none" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/>` +
    `<circle cx="${hx}" cy="${hy}" r="12" fill="${SKIN}"/>${thumb}`
  );
}

const thumbAt = (x: number, y: number, r: number): string =>
  `<ellipse cx="${x}" cy="${y}" rx="5" ry="8.5" fill="${SKIN}" stroke="${SKIN_SHADE}" stroke-width="1.5" transform="rotate(${r} ${x} ${y})"/>`;

const glass = (x: number, y: number, tilt: number): string =>
  `<g transform="translate(${x} ${y}) rotate(${tilt})">` +
  `<path d="M-13 -34 L13 -34 L10 6 Q9 10 5 10 L-5 10 Q-9 10 -10 6 Z" fill="#eaf6ff" fill-opacity=".35"/>` +
  `<path d="M-11.5 -20 Q-5 -24 0 -20 T11.7 -20 L10 6 Q9 10 5 10 L-5 10 Q-9 10 -10 6 Z" fill="#62c2ff"/>` +
  `<circle cx="-3" cy="-9" r="2" fill="#fff" opacity=".8"/><circle cx="4" cy="-3" r="1.5" fill="#fff" opacity=".8"/>` +
  `<path d="M-13 -34 L13 -34 L10 6 Q9 10 5 10 L-5 10 Q-9 10 -10 6 Z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></g>`;

/** Round open eyes; (dx, dy) moves the gaze. */
const openEyes = (dx: number, dy: number): string =>
  `<g class="p-eyes">` +
  [90, 130]
    .map(
      (x) =>
        `<ellipse cx="${x}" cy="114" rx="8.5" ry="10.5" fill="#fff"/>` +
        `<ellipse cx="${x + dx}" cy="${114 + dy}" rx="6.6" ry="8.2" fill="${INK}"/>` +
        `<circle cx="${x + dx + 2.4}" cy="${111 + dy}" r="2.6" fill="#fff"/>` +
        `<circle cx="${x + dx - 2}" cy="${118 + dy}" r="1.3" fill="#fff" opacity=".7"/>`,
    )
    .join('') +
  `</g>`;

const brows = (l: string, r: string): string =>
  `<path d="${l}" fill="none" stroke="${HAIR}" stroke-width="4" stroke-linecap="round"/>` +
  `<path d="${r}" fill="none" stroke="${HAIR}" stroke-width="4" stroke-linecap="round"/>`;

const line = (d: string, w = 3.6): string =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const FACE: Record<Mood, string> = {
  // Big open smile, eyes on you.
  ready:
    brows('M81 99 Q88 94 96 98', 'M124 98 Q132 94 139 99') + openEyes(0.5, 0) +
    `<path d="M96 132 H124 Q122 150 110 150 T96 132 Z" fill="${INK}"/><path d="M101 145 Q110 139 119 145 Q115 150 110 150 T101 145 Z" fill="#ff7d6e"/>`,
  // Alert, watching the way up.
  climbing:
    brows('M80 96 Q88 90 97 95', 'M123 95 Q132 90 140 96') + openEyes(2, -3) +
    `<ellipse cx="111" cy="143" rx="5.5" ry="6" fill="${INK}"/>`,
  // Content, eyes smiling.
  cruising:
    brows('M80 100 Q88 95 97 99', 'M123 99 Q132 95 140 100') + line('M80 117 Q90 105 100 117', 4.5) + line('M120 117 Q130 105 140 117', 4.5) +
    line('M101 142 Q110 148 119 142'),
  // Caring, not cross: inner brow ends up, small soft mouth.
  grounded:
    brows('M80 103 Q88 97 96 95', 'M124 95 Q132 97 140 103') + openEyes(0, 1) + line('M103 145 Q110 143 117 145'),
  // Aviators on: the sun is up.
  landed:
    brows('M81 98 Q88 94 96 98', 'M124 98 Q132 94 139 98') +
    `<path d="M74 105 Q88 101 105 105 Q107 124 92 126 Q76 126 74 105 Z" fill="${INK}"/>` +
    `<path d="M146 105 Q132 101 115 105 Q113 124 128 126 Q144 126 146 105 Z" fill="${INK}"/>` +
    `<path d="M80 109 L92 107 L82 119 Z" fill="#ffb37a" opacity=".85"/><path d="M121 109 L133 107 L123 119 Z" fill="#ffb37a" opacity=".85"/>` +
    `<path d="M104 106 Q110 102 116 106 M74 106 L62 103 M146 106 L158 103" fill="none" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M96 133 H124 Q122 149 110 149 T96 133 Z" fill="${INK}"/><path d="M99 138 H121 L120 143 H100 Z" fill="#fff"/>`,
};

/** The moustache makes him unmistakably a grown-up; its tips follow the mood. */
const moustache = (lift: number): string =>
  `<path d="M110 127 C103 121 92 122 87 ${130 - lift} C84 ${134 - lift} 80 ${133 - lift} 78 ${130 - lift} C79 ${140 - lift} 94 142 104 137 Q108 135 110 132 Q112 135 116 137 C126 142 141 ${140 - lift} 142 ${130 - lift} C140 ${133 - lift} 136 ${134 - lift} 133 ${130 - lift} C128 122 117 121 110 127 Z" fill="${HAIR}"/>` +
  `<path d="M103 118 Q110 126 117 118 Q118 127 110 127.5 T103 118 Z" fill="${SKIN_SHADE}"/>`;
const TIPS: Record<Mood, number> = { ready: 4, climbing: 1, cruising: 4, grounded: -2, landed: 5 };

/** Arms + props drawn behind the body, and in front of it. */
const POSE: Record<Mood, { back: string; front: string; tilt: number }> = {
  ready: {
    tilt: -3,
    back: `<g class="p-wave">${arm('M150 178 Q186 172 187 134', 'M176 138 L198 137', 188, 120, thumbAt(177, 122, 40))}</g>`,
    front:
      `<g transform="rotate(-9 74 188)"><rect x="50" y="164" width="44" height="54" rx="6" fill="#b9793f"/><rect x="54" y="170" width="36" height="46" rx="3" fill="#fff"/>` +
      `<rect x="64" y="160" width="16" height="9" rx="3" fill="#c9d3e6"/><path d="M60 181h24M60 189h18M60 197h22" stroke="#a9b8d6" stroke-width="3" stroke-linecap="round"/></g>` +
      arm('M70 176 Q44 182 45 200', 'M35 197 L55 200', 53, 207),
  },
  climbing: {
    tilt: -8,
    back: '',
    front:
      arm('M70 176 Q46 184 40 204', 'M29 199 L49 207', 38, 213) +
      arm('M150 176 Q186 160 170 100', 'M160 107 L181 102', 163, 88, thumbAt(152, 92, 70)),
  },
  cruising: {
    tilt: 4,
    back: '',
    front: glass(174, 166, 6) + arm('M150 178 Q178 200 178 184', 'M168 186 L189 187', 174, 172, thumbAt(166, 166, 80)) +
      arm('M70 176 Q48 188 58 204', 'M49 203 L66 195', 68, 208),
  },
  grounded: {
    tilt: 0,
    back:
      `<g class="p-umbrella"><path d="M46 172 L74 10" stroke="#dfe7f5" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M-14 58 C-6 -8 48 -44 104 -36 C168 -28 210 18 214 74 Q196 58 176 72 Q158 52 134 62 Q112 42 88 56 Q64 40 40 54 Q12 40 -14 58 Z" fill="${SCARF}"/>` +
      `<path d="M104 -36 C78 -18 54 14 40 54 Q64 40 88 56 C92 20 96 -8 104 -36 Z" fill="#fff3e4"/>` +
      `<path d="M104 -36 C124 -8 132 24 134 62 Q158 52 176 72 C170 26 146 -14 104 -36 Z" fill="#fff3e4"/>` +
      `<circle cx="104" cy="-38" r="5" fill="#dfe7f5"/></g>`,
    front:
      arm('M70 178 Q50 196 47 180', 'M36 178 L58 183', 46, 166, thumbAt(54, 160, 60)) +
      glass(178, 158, 8) + arm('M150 178 Q180 194 182 178', 'M171 178 L193 180', 180, 164, thumbAt(171, 158, 80)),
  },
  landed: {
    tilt: 3,
    back: '',
    front:
      arm('M70 176 Q44 186 56 204', 'M46 202 L64 195', 66, 208) +
      `<path class="p-steam" d="M160 128 q-6 -8 0 -15 t0 -15 M173 128 q-6 -8 0 -15 t0 -15" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>` +
      `<path d="M183 144 q16 0 14 13 q-2 11 -17 10" fill="none" stroke="#fff" stroke-width="6"/><path d="M149 136 H185 V164 Q185 174 175 174 H159 Q149 174 149 164 Z" fill="#fff"/><path d="M149 146 H185 V154 H149 Z" fill="#6fc3ff"/>` +
      arm('M150 180 Q162 204 172 190', 'M161 186 L181 195', 168, 172, thumbAt(158, 166, 85)),
  },
};

export function pilotSvg(mood: Mood): string {
  const id = `p${++uid}`;
  const pose = POSE[mood];
  const scarfTail = `<path class="p-scarf" d="M76 152 C56 146 46 164 26 152 C24 160 22 168 16 174 C42 186 58 164 80 168 Z" fill="${SCARF}" stroke="${SCARF_SHADE}" stroke-width="2" stroke-linejoin="round"/>`;
  const wings =
    `<path d="M103 50 L80 45 Q82 51 88 52 Q88 56 93 56 Q96 60 104 57 Z M117 50 L140 45 Q138 51 132 52 Q132 56 127 56 Q124 60 116 57 Z" fill="${GOLD}"/>` +
    `<circle cx="110" cy="53" r="7.5" fill="${GOLD}"/><path d="M110 48.500l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="${INK}"/>`;
  return (
    `<svg class="pilot pilot-${mood}" viewBox="-20 -8 240 228" aria-hidden="true" focusable="false">` +
    `<defs><linearGradient id="${id}h" x1="0" y1="0" x2=".7" y2="1"><stop offset=".45" stop-color="${SKIN}"/><stop offset="1" stop-color="${SKIN_SHADE}"/></linearGradient>` +
    `<linearGradient id="${id}c" x1="0" y1="0" x2=".5" y2="1"><stop offset=".4" stop-color="#fff"/><stop offset="1" stop-color="#cfdcf2"/></linearGradient>` +
    `<linearGradient id="${id}j" x1="0" y1="0" x2="1" y2=".6"><stop offset=".3" stop-color="${JACKET}"/><stop offset="1" stop-color="${JACKET_SHADE}"/></linearGradient></defs>` +
    `<g class="p-all"${mood === 'grounded' ? ' transform="translate(16 44) scale(.8)"' : ''}>` +
    pose.back +
    // uniform
    `<g class="p-body"><path d="M56 222 C50 178 72 148 110 148 S170 178 164 222 Z" fill="url(#${id}j)"/>` +
    `<path d="M92 152 L110 196 L128 152 Z" fill="#fff"/><path d="M88 154 L110 200 L98 212 L78 166 Z M132 154 L110 200 L122 212 L142 166 Z" fill="${JACKET_SHADE}"/>` +
    `<circle cx="110" cy="209" r="3.6" fill="${GOLD}"/></g>` +
    scarfTail +
    `<g transform="rotate(${pose.tilt} 110 150)"><g class="p-head">` +
    // ears, head, cheeks
    `<circle cx="60" cy="114" r="10" fill="${SKIN_SHADE}"/><circle cx="160" cy="114" r="10" fill="${SKIN_SHADE}"/>` +
    `<path d="M59 104 C59 74 80 62 110 62 S161 74 161 104 C161 138 140 156 110 156 S59 138 59 104 Z" fill="url(#${id}h)"/>` +
    `<path d="M58 88 H72 V112 Q66 108 60 112 Z M162 88 H148 V112 Q154 108 160 112 Z" fill="${HAIR}"/>` +
    `<ellipse cx="75" cy="129" rx="9" ry="6" fill="#ff9d86" opacity=".55"/><ellipse cx="145" cy="129" rx="9" ry="6" fill="#ff9d86" opacity=".55"/>` +
    FACE[mood] + moustache(TIPS[mood]) +
    // cap: crown, badge, band, visor
    `<path d="M45 56 C42 42 74 18 110 14 C146 18 178 42 175 56 C173 66 160 70 156 78 L64 78 C60 70 47 66 45 56 Z" fill="url(#${id}c)"/>` +
    `<path d="M48 60 Q78 42 110 42 T172 60" fill="none" stroke="#b9cae8" stroke-width="2" opacity=".7"/>` + wings +
    `<path d="M62 72 Q110 60 158 72 L160 90 Q110 76 60 90 Z" fill="${INK}"/><path d="M62 85 Q110 71.5 158 85" fill="none" stroke="${GOLD}" stroke-width="3.5"/>` +
    `<path d="M58 88 Q110 73 162 88 Q160 104 146 101 Q110 91 74 101 Q60 104 58 88 Z" fill="#0a1536"/><path d="M72 92 Q92 86 112 86" fill="none" stroke="#7f97cf" stroke-width="3" stroke-linecap="round" opacity=".8"/>` +
    `</g></g>` +
    // scarf knot sits over the chin
    `<path d="M72 154 Q110 174 148 154 Q154 164 146 172 Q110 188 74 172 Q66 164 72 154 Z" fill="${SCARF}" stroke="${SCARF_SHADE}" stroke-width="2"/>` +
    `<path d="M84 166 Q110 177 138 165" fill="none" stroke="${SCARF_SHADE}" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>` +
    pose.front +
    `<g class="p-drops"><path d="M34 90q-8 11 0 15q8-4 0-15zM196 66q-8 11 0 15q8-4 0-15zM18 122q-6 8 0 11q6-3 0-11z" fill="#8fd6ff"/></g>` +
    `</g></svg>`
  );
}
