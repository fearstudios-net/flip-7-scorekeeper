/** Names, faces and lane colors. */

export interface Person {
  name: string;
  avatar: string;
  color: Color;
}

export const COLORS = [
  'coral', 'sky', 'gold', 'violet', 'lime', 'pink', 'orange', 'blue', 'mint', 'red', 'sand', 'lilac',
] as const;
export type Color = (typeof COLORS)[number];

export const AVATARS = [
  '🦊', '🐻', '🐼', '🦁', '🐯', '🐨',
  '🐸', '🐵', '🐶', '🐱', '🐰', '🐮',
  '🐷', '🐴', '🦄', '🐲', '🦖', '🐙',
  '🦉', '🦩', '🐧', '🐔', '🐢', '🐝',
  '🦋', '🐳', '🦈', '🦔', '🦝', '🦥',
  '🤖', '👻', '👽', '🎅', '⛄', '🚀',
] as const;

export const NAME_LENGTH = 16;

/** Trims a typed name to something that fits a lane. Empty when nothing usable is left. */
export function cleanName(value: unknown): string {
  if (typeof value !== 'string') return '';
  const tidy = value
    .replace(/[\p{Zl}\p{Zp}\t\n\r]/gu, ' ')
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  // A name made only of invisible characters is no name at all.
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(tidy)) return '';
  return [...tidy].slice(0, NAME_LENGTH).join('').trim();
}

/** Reads a person sent by a phone. Returns null when the name is empty or the rest is not on offer. */
export function readPerson(value: unknown): Person | null {
  if (typeof value !== 'object' || value === null) return null;
  const { name, avatar, color } = value as Record<string, unknown>;
  const clean = cleanName(name);
  if (!clean || !(AVATARS as readonly unknown[]).includes(avatar) || !(COLORS as readonly unknown[]).includes(color)) return null;
  return { name: clean, avatar: avatar as string, color: color as Color };
}

/** The wanted color, or the first one nobody at the table has. */
export function freeColor(wanted: Color, taken: readonly Color[]): Color {
  if (!taken.includes(wanted)) return wanted;
  return COLORS.find((color) => !taken.includes(color)) ?? wanted;
}

/** "Sam" stays "Sam" unless somebody has it already; then "Sam 2". */
export function freeName(wanted: string, taken: readonly string[]): string {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  if (!used.has(wanted.toLowerCase())) return wanted;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const name = [...wanted].slice(0, NAME_LENGTH - suffix.length).join('').trim() + suffix;
    if (!used.has(name.toLowerCase())) return name;
  }
}
