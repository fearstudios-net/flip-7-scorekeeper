/** The two Flip 7 decks and how a hand scores. Follows the publisher's rulebooks. */

export type Mode = 'classic' | 'vengeance';

export interface Rules {
  mode: Mode;
  /** The cutthroat variant of Vengeance. Always false in classic games. */
  brutal: boolean;
  /** The score that ends the game. */
  target: number;
}

export const FLIP_7_BONUS = 15;
export const FULL_HAND = 7;
export const LUCKY_13 = 13;

export const MODS = {
  classic: ['+2', '+4', '+6', '+8', '+10', 'x2'],
  vengeance: ['-2', '-4', '-6', '-8', '-10', '/2'],
} as const;

export type Mod = (typeof MODS)[Mode][number];

export interface Hand {
  /** How the round ended for this player. Freeze exists only in the classic deck. */
  end: 'stay' | 'freeze' | 'bust';
  /** Number cards, lowest first. In Vengeance, 13 can be there twice. */
  cards: number[];
  mods: Mod[];
  /** A score typed in directly, in place of cards. */
  typed: number | null;
  /** Brutal only: the seat that loses 15 because this player flipped 7. */
  strike: string | null;
  /** Changed after the round was over. */
  edited?: boolean;
}

export const emptyHand = (): Hand => ({ end: 'stay', cards: [], mods: [], typed: null, strike: null });

export const highestCard = (mode: Mode): number => (mode === 'classic' ? 12 : LUCKY_13);

/** How many copies of a number a hand may hold without busting. */
export const copiesAllowed = (mode: Mode, card: number): number =>
  mode === 'vengeance' && card === LUCKY_13 ? 2 : 1;

export const isFlip7 = (hand: Hand): boolean =>
  hand.end !== 'bust' && hand.typed === null && hand.cards.length === FULL_HAND;

/** The Zero wipes a Vengeance hand unless it is part of a Flip 7. */
export const isZeroed = (hand: Hand, rules: Rules): boolean =>
  rules.mode === 'vengeance' && hand.end !== 'bust' && hand.typed === null && hand.cards.includes(0) && !isFlip7(hand);

const amount = (mod: Mod): number => (mod === 'x2' || mod === '/2' ? 0 : Number(mod));

/** What a hand is worth to its own player, before anybody else's Brutal strike. */
export function scoreHand(hand: Hand, rules: Rules): number {
  const modifiers = hand.mods.reduce((sum, mod) => sum + amount(mod), 0);

  // Minus cards still count against a busted player in Brutal, and nowhere else.
  if (hand.end === 'bust') return rules.brutal ? modifiers : 0;
  if (hand.typed !== null) return hand.typed;
  if (isZeroed(hand, rules)) return 0;

  let points = hand.cards.reduce((sum, card) => sum + card, 0);
  if (hand.mods.includes('x2')) points *= 2;
  if (hand.mods.includes('/2')) points = Math.floor(points / 2);
  points += modifiers;
  if (rules.mode === 'vengeance' && !rules.brutal) points = Math.max(0, points);
  if (isFlip7(hand) && !hand.strike) points += FLIP_7_BONUS;
  return points;
}

/** The sum behind a score, written out: "(3 + 8 + 12) × 2 + 4". Empty when there is nothing to add up. */
export function explainHand(hand: Hand, rules: Rules): string {
  const signed = hand.mods
    .filter((mod) => amount(mod) !== 0)
    .sort((a, b) => Math.abs(amount(a)) - Math.abs(amount(b)))
    .map((mod) => `${amount(mod) < 0 ? '−' : '+'} ${Math.abs(amount(mod))}`);

  if (hand.end === 'bust') return rules.brutal && signed.length ? `Bust ${signed.join(' ')}` : '';
  if (hand.typed !== null) return '';

  const sum = hand.cards.join(' + ');
  const factor = hand.mods.includes('x2') ? '× 2' : hand.mods.includes('/2') ? '÷ 2' : '';
  const parts = [
    factor && sum ? `${hand.cards.length > 1 ? `(${sum})` : sum} ${factor}` : sum || factor,
    ...signed,
    isFlip7(hand) && !hand.strike ? `+ ${FLIP_7_BONUS}` : '',
  ];
  return parts.filter(Boolean).join(' ').replace(/^\+ /, '');
}

/** The most and least a typed score can be. The best classic hand is worth 171. */
export const typedRange = (rules: Rules): { min: number; max: number } => ({ min: rules.brutal ? -60 : 0, max: 200 });

/** Reads a hand sent by a phone. Returns null for anything the deck does not allow. */
export function readHand(value: unknown, rules: Rules): Hand | null {
  if (typeof value !== 'object' || value === null) return null;
  const { end, cards, mods, typed, strike } = value as Record<string, unknown>;

  if (end !== 'stay' && end !== 'bust' && !(end === 'freeze' && rules.mode === 'classic')) return null;

  if (!Array.isArray(cards) || cards.length > FULL_HAND) return null;
  const counts = new Map<number, number>();
  for (const card of cards) {
    if (!Number.isInteger(card) || card < 0 || card > highestCard(rules.mode)) return null;
    counts.set(card, (counts.get(card) ?? 0) + 1);
    if (counts.get(card)! > copiesAllowed(rules.mode, card)) return null;
  }

  const allowed: readonly string[] = MODS[rules.mode];
  if (!Array.isArray(mods) || new Set(mods).size !== mods.length || !mods.every((mod) => allowed.includes(mod))) return null;

  const { min, max } = typedRange(rules);
  const isTyped = typed !== null && typed !== undefined;
  if (isTyped && !(Number.isInteger(typed) && (typed as number) >= min && (typed as number) <= max)) return null;

  const busted = end === 'bust';
  const hand: Hand = {
    end,
    cards: busted || isTyped ? [] : [...(cards as number[])].sort((a, b) => a - b),
    mods: (busted && !rules.brutal) || (isTyped && !busted) ? [] : [...(mods as Mod[])].sort((a, b) => allowed.indexOf(a) - allowed.indexOf(b)),
    typed: isTyped && !busted ? (typed as number) : null,
    strike: null,
  };
  if (typeof strike === 'string' && strike && rules.brutal && isFlip7(hand)) hand.strike = strike;
  return hand;
}
