/** Draws the final score as a picture for the group chat: the sign with the winner, and the standings on paper. */

import { type GameRecord, standings } from '../../shared/game.ts';
import { awards } from '../../shared/history.ts';
import type { Person } from '../../shared/people.ts';
import frameUrl from '../style/art/frame.svg?inline';
import grainUrl from '../style/art/grain.png';
import { toast } from '../ui/toast.tsx';
import { CREAM, INK, NIGHT, RED, YELLOW, cardFront } from './art.ts';
import { count, day, listNames, score } from './words.ts';

type Pen = CanvasRenderingContext2D;

const WIDTH = 1080;
const MIDDLE = WIDTH / 2;
/** Where paper starts and ends. */
const EDGE = 74;
const ROW = 106;
const PRIZE = 78;
const FACE = 230;
const FACE_Y = 338;
/** The slant of a sign. */
const SLANT = Math.tan((-7 * Math.PI) / 180);

const DISPLAY = '"Bebas Neue", "Overpass Variable", system-ui, sans-serif';
const TEXT = '"Overpass Variable", system-ui, sans-serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

const token = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

const load = (url: string): Promise<HTMLImageElement> =>
  new Promise((done, fail) => {
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = () => fail(new Error('No picture'));
    image.src = url;
  });

/** Sets the font at the wanted size, or smaller if the words would not fit. Returns the size. */
function fit(c: Pen, words: string, font: (size: number) => string, size: number, room: number): number {
  c.font = font(size);
  const { width } = c.measureText(words);
  const fits = width > room ? Math.floor((size * room) / width) : size;
  c.font = font(fits);
  return fits;
}

const inDisplay = (size: number): string => `${size}px ${DISPLAY}`;

function rounded(c: Pen, x: number, y: number, width: number, height: number, radius: number): void {
  c.beginPath();
  c.moveTo(x + radius, y);
  c.arcTo(x + width, y, x + width, y + height, radius);
  c.arcTo(x + width, y + height, x, y + height, radius);
  c.arcTo(x, y + height, x, y, radius);
  c.arcTo(x, y, x + width, y, radius);
  c.closePath();
}

/** Blue, with the grain of the cards in the middle. */
function background(c: Pen, height: number, grain: HTMLImageElement): void {
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, token('glow'));
  glow.addColorStop(1, token('field'));
  const dots = document.createElement('canvas');
  dots.width = WIDTH;
  dots.height = height;
  const d = dots.getContext('2d')!;
  d.fillStyle = d.createPattern(grain, 'repeat')!;
  d.fillRect(0, 0, WIDTH, height);
  const fade = d.createRadialGradient(0, 0, 0, 0, 0, 1);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, '#0000');
  d.globalCompositeOperation = 'destination-in';

  const across = (pen: Pen, wide: number, high: number, fill: CanvasGradient) => {
    pen.save();
    pen.translate(MIDDLE, height * 0.34);
    pen.scale(WIDTH * wide, height * high);
    pen.fillStyle = fill;
    pen.fillRect(-2, -2, 4, 4);
    pen.restore();
  };
  across(c, 1.1, 0.72, glow);
  across(d, 0.96, 0.62, fade);
  c.globalAlpha = 0.42;
  c.drawImage(dots, 0, 0);
  c.globalAlpha = 1;
}

/** The folded ribbon around everything: corners as they are, sides stretched. */
function border(c: Pen, height: number, frame: HTMLImageElement): void {
  const cut = 189;
  const corner = 128;
  const inset = 20;
  const parts = (size: number, end: number, from: number): [number, number][] => [[from, end], [from + end, size - 2 * end], [from + size - end, end]];
  const source = parts(frame.width, cut, 0);
  parts(WIDTH - 2 * inset, corner, inset).forEach(([x, w], i) =>
    parts(height - 2 * inset, corner, inset).forEach(([y, h], j) => {
      const [[sx, sw], [sy, sh]] = [source[i]!, source[j]!];
      if (i !== 1 || j !== 1) c.drawImage(frame, sx, sy, sw, sh, x, y, w, h);
    }),
  );
}

/** Seven cards turned around the middle of the face in front of them. */
function fan(): string {
  const wide = FACE * 0.46;
  const cards = [1, 3, 4, 5, 7, 8, 12].map(
    (card, i) =>
      `<g transform="rotate(${(i - 3) * 21}) translate(${-wide / 2} ${-FACE * 0.42 - wide * 1.5}) scale(${wide / 100})" clip-path="url(#a)"><path fill="#f7edc4" d="M0 0h100v150H0z"/>${cardFront(String(card), 'plain')}</g>`,
  );
  const reach = FACE * 1.15;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${reach * 2}" height="${reach * 2}" viewBox="${-reach} ${-reach} ${reach * 2} ${reach * 2}"><clipPath id="a"><rect width="100" height="150" rx="8"/></clipPath>${cards.join('')}</svg>`;
}

/** A face on a disc of paper, in a ring of the player's color. */
function face(c: Pen, person: Person, x: number, y: number, size: number): void {
  const line = size * 0.035 + 1;
  const ring = size * 0.105;
  let radius = size / 2;
  for (const [color, thickness] of [[NIGHT, line], [token(`of-${person.color}`) || YELLOW, ring], [NIGHT, line * 0.55], [CREAM, 0]] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
    radius -= thickness;
  }
  c.font = `${size * 0.5}px ${EMOJI}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = INK;
  c.fillText(person.avatar, x, y + size * 0.03);
}

/** Yellow letters with a navy, a red and another navy line around them, standing out from the paper. */
function lettering(c: Pen, words: string, y: number, size: number): void {
  c.font = inDisplay(size);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.lineJoin = 'round';
  // Older browsers cannot space letters on a canvas. There they stand closer together.
  if ('letterSpacing' in c) c.letterSpacing = `${size * 0.075}px`;
  const layer = (thickness: number, color: string, away = 0) => {
    c.lineWidth = size * thickness;
    c.strokeStyle = color;
    c.strokeText(words, size * (0.037 + away * 0.8), y + size * away);
  };
  for (const away of [0.056, 0.042, 0.028, 0.014, 0]) layer(0.19, INK, away);
  layer(0.115, RED);
  layer(0.055, INK);
  c.fillStyle = YELLOW;
  c.fillText(words, size * 0.037, y);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
}

/** A ribbon with both ends cut, around the point where the pen is. */
function ribbon(c: Pen, words: string, size: number): void {
  c.font = inDisplay(size);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  const unit = (size * 1.65) / 40;
  const end = c.measureText(words).width / unit + 58;
  const trace = (x: number, notch: number, top: number) => {
    c.beginPath();
    for (const [px, py] of [[x, top], [end - x, top], [end - notch, 20], [end - x, 40 - top], [x, 40 - top], [notch, 20]] as const) {
      c.lineTo((px - end / 2) * unit, (py - 20) * unit);
    }
    c.closePath();
  };
  c.lineJoin = 'round';
  trace(1.5, 13, 1.1);
  c.fillStyle = CREAM;
  c.fill();
  c.strokeStyle = NIGHT;
  c.lineWidth = 2.2 * unit;
  c.stroke();
  trace(9.7, 18.4, 5.7);
  c.strokeStyle = RED;
  c.lineWidth = 1.5 * unit;
  c.stroke();
  c.fillStyle = token('red-deep');
  c.fillText(words, 0, size * 0.35);
}

/** Paper with a thin yellow line printed inside its edge. */
function paper(c: Pen, y: number, height: number): void {
  rounded(c, EDGE, y, WIDTH - 2 * EDGE, height, 20);
  c.fillStyle = CREAM;
  c.fill();
  c.strokeStyle = NIGHT;
  c.lineWidth = 8;
  c.stroke();
  rounded(c, EDGE + 11, y + 11, WIDTH - 2 * EDGE - 22, height - 22, 11);
  c.strokeStyle = YELLOW;
  c.lineWidth = 5;
  c.stroke();
}

const rule = (c: Pen, y: number): void => {
  c.fillStyle = '#2e319226';
  c.fillRect(EDGE + 16, y - 2, WIDTH - 2 * EDGE - 32, 4);
};

async function draw(record: GameRecord): Promise<Blob> {
  const winners = record.winners.map((seatId) => record.people[seatId]!);
  const names = listNames(winners.map(({ name }) => name));
  const everybody = Object.values(record.people).map(({ name }) => name).join('');
  const [frame, grain, cards] = await Promise.all([
    load(frameUrl),
    load(grainUrl),
    load(`data:image/svg+xml,${encodeURIComponent(fan())}`),
    ...[`80px ${DISPLAY}`, `600 40px ${TEXT}`, `800 40px ${TEXT}`].map((font) => document.fonts.load(font, `A${everybody}`).catch(() => {})),
  ]);

  const table = standings(record);
  const rows = table.slice(0, 10);
  const prizes = awards(record).slice(0, 3);
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d')!;

  // Names go on a second line when they would be too small on one.
  let lines = [names];
  let size = fit(c, names, inDisplay, 160, 760);
  if (size < 92 && names.includes(' ')) {
    const middle = names.length / 2;
    const cut = [...names].reduce((best, char, i) => (char === ' ' && Math.abs(i - middle) < Math.abs(best - middle) ? i : best), -names.length);
    lines = [names.slice(0, cut), names.slice(cut + 1)];
    size = Math.min(...lines.map((line) => fit(c, line, inDisplay, 124, 760)));
  }
  const band = Math.max(150, size * (lines.length + 0.58));
  const bandTop = FACE_Y + FACE / 2 - 24;
  const detail = bandTop + band + 178;
  const sheet = detail + 54;
  const more = table.length > rows.length ? 66 : 0;
  const prizeSheet = sheet + rows.length * ROW + more + 32 + 34;
  const height = prizeSheet + (prizes.length ? prizes.length * PRIZE + 32 + 34 : 0) + 134;
  canvas.width = WIDTH;
  canvas.height = height;

  background(c, height, grain);
  border(c, height, frame);

  // The sign: cards behind the winner, the name on a band across the picture, and a ribbon hanging from it.
  c.drawImage(cards, MIDDLE - cards.width / 2, FACE_Y - cards.height / 2);
  const shown = winners.slice(0, 4);
  const faceSize = shown.length > 1 ? 190 : FACE;
  const step = faceSize * 0.78;
  shown.forEach((person, i) => face(c, person, MIDDLE + (i - (shown.length - 1) / 2) * step, FACE_Y, faceSize));
  if (shown.length === 1) {
    c.save();
    c.translate(MIDDLE, FACE_Y - FACE * 0.63);
    c.rotate(-0.12);
    c.font = `${FACE * 0.46}px ${EMOJI}`;
    c.fillText('👑', 0, 0);
    c.restore();
  }
  c.save();
  c.translate(MIDDLE, bandTop + band / 2);
  c.transform(1, SLANT, 0, 1, 0, 0);
  for (const [inset, color] of [[0, NIGHT], [9, CREAM], [24, RED], [30, CREAM]] as const) {
    c.fillStyle = color;
    c.fillRect(-MIDDLE - 9, inset - band / 2, WIDTH + 18, band - 2 * inset);
  }
  lines.forEach((line, i) => lettering(c, line, size * (0.34 + i - (lines.length - 1) / 2), size));
  c.translate(0, band / 2 + 48);
  ribbon(c, winners.length > 1 ? 'share the win' : 'wins!', 78);
  c.restore();

  const when = day(record.finishedAt).replace(/^(Today|Yesterday)$/, () => new Date(record.finishedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }));
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = CREAM;
  fit(c, `${when}, ${count(record.rounds.length, 'round')}, race to ${record.rules.target}`, (px) => `600 ${px}px ${TEXT}`, 38, WIDTH - 2 * EDGE);
  c.fillText(`${when}, ${count(record.rounds.length, 'round')}, race to ${record.rules.target}`, MIDDLE, detail);

  paper(c, sheet, rows.length * ROW + more + 32);
  rows.forEach(({ seatId, total, place }, i) => {
    const person = record.people[seatId]!;
    const top = sheet + 16 + i * ROW;
    const middle = top + ROW / 2;
    if (record.winners.includes(seatId)) {
      c.fillStyle = YELLOW;
      c.fillRect(EDGE + 16, top, WIDTH - 2 * EDGE - 32, ROW);
    }
    if (i > 0) rule(c, top);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillStyle = INK;
    c.font = inDisplay(50);
    c.fillText(String(place), 140, middle + 18);
    face(c, person, 224, middle, 78);
    c.textAlign = 'right';
    c.textBaseline = 'alphabetic';
    c.fillStyle = INK;
    c.font = inDisplay(76);
    c.fillText(score(total), WIDTH - EDGE - 40, middle + 27);
    c.textAlign = 'left';
    fit(c, person.name, (px) => `800 ${px}px ${TEXT}`, 44, 500);
    c.fillText(person.name, 288, middle + 15);
  });
  if (more) {
    c.fillStyle = token('ink-dim');
    c.font = `600 36px ${TEXT}`;
    c.fillText(`and ${table.length - rows.length} more`, 288, sheet + 16 + rows.length * ROW + 42);
  }

  if (prizes.length) {
    paper(c, prizeSheet, prizes.length * PRIZE + 32);
    prizes.forEach(({ title, seatIds, detail }, i) => {
      const top = prizeSheet + 16 + i * PRIZE;
      if (i > 0) rule(c, top);
      c.textAlign = 'left';
      c.fillStyle = token('ink-dim');
      c.font = `600 34px ${TEXT}`;
      c.fillText(title, EDGE + 40, top + 51);
      const room = WIDTH - 2 * EDGE - 110 - c.measureText(title).width;
      const words = `${listNames(seatIds.map((seatId) => record.people[seatId]!.name))}, ${detail.replace(/^./, (letter) => letter.toLowerCase())}`;
      c.textAlign = 'right';
      c.fillStyle = INK;
      fit(c, words, (px) => `800 ${px}px ${TEXT}`, 34, room);
      c.fillText(words, WIDTH - EDGE - 40, top + 51);
    });
  }
  c.textAlign = 'center';
  c.fillStyle = CREAM;
  c.font = `600 34px ${TEXT}`;
  c.fillText(location.host, MIDDLE, height - 82);

  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('No picture'))), 'image/png'));
}

/** Prepares the picture ahead of time: phones only allow sharing straight after a tap. */
export const resultCard = (record: GameRecord): Promise<File> =>
  draw(record).then((blob) => new File([blob], 'flip-7-result.png', { type: 'image/png' }));

export async function shareResult(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  toast('Picture saved.');
}
