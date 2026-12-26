/**
 * Drawings in the style of the printed cards, as SVG. Everything here is drawn for this app: a bold,
 * condensed numeral inside a navy, a yellow and another navy line, folded yellow ribbon and fans of cards.
 *
 * It is plain text and not markup in a component, because the share picture and the app icon need it too.
 */

export const INK = '#2e3192';
export const NIGHT = '#1b1d60';
export const CREAM = '#fef8d3';
export const YELLOW = '#fade35';
export const RED = '#f14946';
export const ORANGE = '#f9a726';
/** The back of a folded ribbon. */
const FOLD = '#b5a137';

/** The color of each number, 1 to 13. The zero is striped in five of them. */
const HUES = [
  RED, '#c4ae8f', '#cfe413', '#ef3061', '#5ac7b8', '#41b93c', '#b936a2',
  '#d86f72', '#aadc62', '#f68715', '#ed1d24', '#7fa3db', '#94806d', '#0c8cd6',
];
const STRIPES = [RED, YELLOW, '#5ac7b8', '#7fa3db', '#b936a2'];

/** Outlines with strokes 12 wide. Round ones are 116 high, flat ends stop 2 short of that. */
const GLYPHS: Record<string, readonly [width: number, outline: string]> = {
  '0': [42, 'M0 23C0 8 8 0 21 0S42 8 42 23V93C42 108 34 116 21 116S0 108 0 93ZM12 23V93C12 101 15 104 21 104S30 101 30 93V23C30 15 27 12 21 12S12 15 12 23Z'],
  '1': [26, 'M26 1V114H14V15.5L0 18V5.5Z'],
  '2': [42, 'M0 34V23C0 8 8 0 21 0S42 8 42 23V39C42 66 12 66 12 88V102H42V114H0V88C0 60 30 60 30 39V23C30 15 27 12 21 12S12 15 12 23V34Z'],
  '3': [42, 'M0 34V23C0 8 8 0 21 0S42 8 42 23V41C42 50 39.5 55 34.5 58C39.5 61 42 66 42 75V93C42 108 34 116 21 116S0 108 0 93V82H12V93C12 101 15 104 21 104S30 101 30 93V75C30 67 27.5 64 23 64H17V52H23C27.5 52 30 49 30 41V23C30 15 27 12 21 12S12 15 12 23V34Z'],
  '4': [49, 'M26 2H43V78H49V89.5H43V114H31.5V89.5H0V76ZM31.5 78V22L10.5 78Z'],
  '5': [42, 'M5.5 2H42V13H16.5L14.2 41.5C17 38 20.5 36 25 36C36 36 42 44 42 59V93C42 108 34 116 21 116S0 108 0 93V82H12V93C12 101 15 104 21 104S30 101 30 93V58C30 51 27 48 21.5 48C16 48 13 51 12.5 57.5H0Z'],
  '6': [42, 'M42 34V23C42 8 34 0 21 0S0 8 0 23V93C0 108 8 116 21 116S42 108 42 93V68C42 53 36 46 25 46C19.5 46 15.5 47.5 12 51V23C12 15 15 12 21 12S30 15 30 23V34ZM12 68C12 61 15 58 21 58S30 61 30 68V93C30 101 27 104 21 104S12 101 12 93Z'],
  '7': [43, 'M0 2H43V13L21 114H9L30.5 13.5H0Z'],
  '8': [42, 'M0 23C0 8 8 0 21 0S42 8 42 23V41C42 50 39.5 55 34.5 57.5C39.5 60 42 65.5 42 75V93C42 108 34 116 21 116S0 108 0 93V75C0 65.5 2.5 60 7.5 57.5C2.5 55 0 50 0 41ZM12 23V41C12 49 15 52 21 52S30 49 30 41V23C30 15 27 12 21 12S12 15 12 23ZM12 75V93C12 101 15 104 21 104S30 101 30 93V75C30 66 27 63 21 63S12 66 12 75Z'],
  '9': [42, 'M0 82V93C0 108 8 116 21 116S42 108 42 93V23C42 8 34 0 21 0S0 8 0 23V48C0 63 6 70 17 70C22.5 70 26.5 68.5 30 65V93C30 101 27 104 21 104S12 101 12 93V82ZM30 48C30 55 27 58 21 58S12 55 12 48V23C12 15 15 12 21 12S30 15 30 23Z'],
  '+': [34, 'M11 41H23V52H34V64H23V75H11V64H0V52H11Z'],
  '−': [28, 'M0 52H28V64H0Z'],
  '×': [33, 'M24.1 41.7L32.6 50.2L24.8 58L32.6 65.8L24.1 74.3L16.3 66.5L8.5 74.3L0 65.8L7.8 58L0 50.2L8.5 41.7L16.3 49.5Z'],
  '÷': [30, 'M0 52H30V64H0ZM8 36a7 7 0 1 0 14 0a7 7 0 1 0-14 0ZM8 80a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z'],
};

/** Lines around a numeral, from the outside in: how thick each is drawn behind the ones after it, and its color. */
type Lines = readonly (readonly [thickness: number, color: string])[];

const PRINTED: Lines = [[14, INK], [9.2, YELLOW], [5, INK]];

/** A number as it is printed on a card, 116 high from 0,0. The lines around it stick out by half their thickness. */
export function numeral(text: string, hue: string, { lines = PRINTED, gap = 20, striped = false }: { lines?: Lines; gap?: number; striped?: boolean } = {}) {
  let width = -gap;
  const shape = [...text]
    .map((char) => {
      const [own, outline] = GLYPHS[char]!;
      const x = width + gap;
      width = x + own;
      return `<path${x ? ` transform="translate(${x})"` : ''} d="${outline}"/>`;
    })
    .join('');
  const [[outer, edge] = [0, hue], ...inner] = lines;
  const body = [
    // Drawn twice, once with round and once with sharp corners, which leaves corners that are only slightly round.
    `<g fill="${edge}" stroke="${edge}"><g stroke-width="${outer}" stroke-linejoin="round">${shape}</g><g stroke-width="${outer * 0.77}">${shape}</g></g>`,
    ...inner.map(([thickness, color]) => `<g fill="${color}" stroke="${color}" stroke-width="${thickness}">${shape}</g>`),
    striped
      ? STRIPES.map((color, i) => `<path d="M21 6C11.5 6 6 11.5 6 23V93C6 104.5 11.5 110 21 110S36 104.5 36 93V23C36 11.5 30.5 6 21 6Z" pathLength="20" fill="none" stroke="${color}" stroke-width="12" stroke-dasharray="2.05 7.95" stroke-dashoffset="${-2 * i}"/>`).join('')
      : `<g fill="${hue}">${shape}</g>`,
  ];
  return { width, body: `<g fill-rule="evenodd">${body.join('')}</g>` };
}

/** Puts a numeral in the middle of a card, as large as the space allows. */
function centered({ width, body }: ReturnType<typeof numeral>, wide: number, high: number): string {
  const scale = Math.min(high / 130, wide / (width + 14));
  const [x, y, k] = [50 - (width * scale) / 2, 75 - 58 * scale, scale].map((n) => Math.round(n * 1000) / 1000);
  return `<g transform="translate(${x} ${y}) scale(${k})">${body}</g>`;
}

/** The same drawing in several corners: as it is, mirrored left to right, upside down, and both. */
const FLIPS = ['', ' transform="matrix(-1 0 0 1 100 0)"', ' transform="matrix(1 0 0 -1 0 150)"', ' transform="matrix(-1 0 0 -1 100 150)"'];
const repeat = (shape: string, ...corners: number[]): string => corners.map((corner) => `<g${FLIPS[corner]}>${shape}</g>`).join('');

/** The frame: one yellow ribbon, folded on its way around each corner and tucked in at the middle of the short sides. */
const TUCK = `<path fill="${FOLD}" d="M37 11.5H43L40 14.5Z"/>`;
const RIBBON = `<path fill="${FOLD}" d="M16 11.5H18.5V15ZM7 17H10.5V20.5Z"/><path fill="${YELLOW}" d="M15 7.5H40.5L43 11.5H15ZM10.5 15L14 11.5H16L18.5 15ZM10.5 15H14.5V20.5H10.5ZM10.5 76V20.5L7 17V76"/>`;

const frame = (ink: string, ring?: string): string =>
  `<g stroke="${ink}">${
    ring
      ? repeat(TUCK, 0, 1, 2, 3) +
        repeat(`<circle cx="50" cy="-4" r="21.5" fill="${CREAM}" stroke-width="6"/><circle cx="50" cy="-4" r="21.5" fill="none" stroke="${ring}" stroke-width="4"/>`, 0, 2)
      : ''
  }${repeat(RIBBON, 0, 1, 2, 3)}</g>`;

/** Seven cards fanned out from the edge: around the outside, and where one lies on the next. */
const FAN = 'M-4 33.6L4 34.5Q6.2 34.8 6.3 37L6.4 39.5L9.8 41.3Q11.8 42.3 11.2 44.4L10.6 46.4L13.4 49.1Q15 50.6 14 52.5L13 54.4L15.3 57.6Q16.6 59.4 15 61L13.6 62.4L14.9 66.1Q15.6 68.2 13.6 69.1L11.6 70L11.9 74Q12 76.2 9.8 76.6L8 77L7.1 81.1Q6.6 83.2 4.4 83.1L-4 82.8Z';
const FAN_EDGES = 'M0 71L6.4 39.5M0 71L10.6 46.4M0 71L13 54.4M0 71L13.6 62.4M0 71L11.6 70M0 71L8 77';

const edge = (color: string): string => `<rect x="1.7" y="1.7" width="96.6" height="146.6" rx="6.3" fill="none" stroke="${color}" stroke-width="3.4"/>`;

/** What kind of card it is, from what is written on it. */
export const kindOf = (text: string): 'number' | 'plus' | 'minus' => (/^\d/.test(text) ? 'number' : /^[+×]/.test(text) ? 'plus' : 'minus');

/** How much of the printed card is drawn. Small ones leave out what would only be a smudge, and the smallest are
    just the number. */
export type Look = 'full' | 'plain' | 'tiny';

/** The front of a card, 100 wide and 150 high, without its paper. */
export function cardFront(text: string, look: Look = 'full'): string {
  const kind = kindOf(text);
  const hue = kind === 'number' ? HUES[Number(text)]! : kind === 'plus' ? RED : CREAM;
  const trim = kind === 'minus' ? ORANGE : hue;
  if (look === 'tiny') return centered(numeral(text, hue, { lines: [[9, INK]], gap: 14 }), 82, 108);
  const fans = `<path d="${FAN}" stroke="${INK}" stroke-width="5"/><path d="${FAN}" stroke="${CREAM}" stroke-width="3"/><path d="${FAN}${FAN_EDGES}" fill="${trim}" stroke="${INK}"/>`;
  return [
    look === 'full' && frame(INK, trim),
    kind === 'number' && repeat(fans, 0, 1),
    centered(numeral(text, hue, { striped: text === '0' }), look === 'full' ? 64 : 80, look === 'full' ? 76 : 92),
    edge(INK),
  ].filter(Boolean).join('');
}

/** The back of a card. With a number on it, it is one that can still be turned over. */
export const cardBack = (text = ''): string =>
  (text ? frame(NIGHT) + centered(numeral(text, CREAM, { lines: [[9, NIGHT]], gap: 16 }), 62, 74) : frame(NIGHT, RED)) + edge(NIGHT);
