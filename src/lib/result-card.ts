/** Draws the final score as a picture for the group chat. */

import { type GameRecord, standings } from '../../shared/game.ts';
import { awards } from '../../shared/history.ts';
import { toast } from '../ui/toast.tsx';
import { day, listNames, score } from './words.ts';

const WIDTH = 1080;
const FELT = '#0c3b3a';
const RAY = '#114745';
const CREAM = '#fff3d6';
const DIM = '#a9c9c0';
const GOLD = '#ffc53d';
const INK = '#16302f';

const styleOf = (color: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(`--of-${color}`).trim() || GOLD;

async function draw(record: GameRecord): Promise<Blob> {
  const display = '"Caprasimo", Georgia, serif';
  const text = '"Figtree Variable", system-ui, sans-serif';
  const emoji = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  await Promise.all([document.fonts.load(`80px ${display}`), document.fonts.load(`700 40px ${text}`)]).catch(() => {});

  const table = standings(record);
  const rows = table.slice(0, 10);
  const prizes = awards(record).slice(0, 3);
  const height = 560 + rows.length * 104 + (table.length > rows.length ? 60 : 0) + (prizes.length ? 60 + prizes.length * 62 : 0) + 80;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = height;
  const c = canvas.getContext('2d')!;

  c.fillStyle = FELT;
  c.fillRect(0, 0, WIDTH, height);
  c.fillStyle = RAY;
  for (let i = 0; i < 24; i += 2) {
    c.beginPath();
    c.moveTo(WIDTH / 2, 230);
    c.arc(WIDTH / 2, 230, height + WIDTH, (i * Math.PI) / 12, ((i + 1) * Math.PI) / 12);
    c.fill();
  }

  const names = record.winners.map((seatId) => record.people[seatId]!);
  const face = 170;
  const gap = 24;
  const shown = names.slice(0, 4);
  let x = WIDTH / 2 - (shown.length * face + (shown.length - 1) * gap) / 2 + face / 2;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const person of shown) {
    c.fillStyle = styleOf(person.color);
    c.beginPath();
    c.arc(x, 180, face / 2, 0, Math.PI * 2);
    c.fill();
    c.font = `${face * 0.6}px ${emoji}`;
    c.fillStyle = INK;
    c.fillText(person.avatar, x, 188);
    x += face + gap;
  }
  if (names.length === 1) {
    c.save();
    c.translate(WIDTH / 2, 68);
    c.rotate(-0.12);
    c.font = `88px ${emoji}`;
    c.fillText('👑', 0, 0);
    c.restore();
  }

  /** Writes a line as large as fits. */
  const fit = (line: string, size: number, room: number, y: number) => {
    c.font = `${size}px ${display}`;
    const width = c.measureText(line).width;
    if (width > room) c.font = `${Math.floor((size * room) / width)}px ${display}`;
    c.fillText(line, WIDTH / 2, y);
  };
  c.fillStyle = CREAM;
  fit(`${listNames(names.map(({ name }) => name))} ${names.length > 1 ? 'share the win' : 'wins!'}`, 104, WIDTH - 120, 350);
  c.font = `600 38px ${text}`;
  c.fillStyle = DIM;
  c.fillText(`${day(record.finishedAt).replace(/^(Today|Yesterday)$/, () => new Date(record.finishedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }))}, ${record.rounds.length} rounds, race to ${record.rules.target}`, WIDTH / 2, 430);

  let y = 540;
  for (const { seatId, total, place } of rows) {
    const person = record.people[seatId]!;
    const won = record.winners.includes(seatId);
    c.textAlign = 'left';
    c.fillStyle = won ? GOLD : DIM;
    c.font = `44px ${display}`;
    c.fillText(String(place), 80, y);
    c.fillStyle = styleOf(person.color);
    c.beginPath();
    c.arc(190, y, 38, 0, Math.PI * 2);
    c.fill();
    c.font = `46px ${emoji}`;
    c.textAlign = 'center';
    c.fillStyle = INK;
    c.fillText(person.avatar, 190, y + 3);
    c.textAlign = 'left';
    c.fillStyle = CREAM;
    c.font = `700 46px ${text}`;
    c.fillText(person.name, 255, y);
    c.textAlign = 'right';
    c.fillStyle = won ? GOLD : CREAM;
    c.font = `62px ${display}`;
    c.fillText(score(total), WIDTH - 80, y);
    y += 104;
  }
  if (table.length > rows.length) {
    c.textAlign = 'left';
    c.fillStyle = DIM;
    c.font = `600 36px ${text}`;
    c.fillText(`and ${table.length - rows.length} more`, 255, y - 14);
    y += 60;
  }

  if (prizes.length) {
    y += 26;
    for (const { title, seatIds, detail } of prizes) {
      c.textAlign = 'left';
      c.fillStyle = DIM;
      c.font = `600 36px ${text}`;
      c.fillText(title, 80, y);
      c.textAlign = 'right';
      c.fillStyle = CREAM;
      c.fillText(`${listNames(seatIds.map((seatId) => record.people[seatId]!.name))}, ${detail.replace(/^./, (letter) => letter.toLowerCase())}`, WIDTH - 80, y);
      y += 62;
    }
  }
  c.textAlign = 'center';
  c.fillStyle = DIM;
  c.font = `600 32px ${text}`;
  c.fillText(location.host, WIDTH / 2, height - 60);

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
