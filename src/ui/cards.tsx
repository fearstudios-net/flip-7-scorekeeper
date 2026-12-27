import type { CSSProperties } from 'preact';
import { type Hand, type Mod, type Rules, isFlip7 } from '../../shared/cards.ts';
import { type Look, cardBack, cardFront, kindOf, numeral } from '../lib/art.ts';

/** How a modifier is written on its card. */
export const modLabel = (mod: Mod): string => mod.replace('x', '×').replace('/', '÷').replace('-', '−');

interface Props {
  /** What is written on it: a number or a modifier. */
  face: string | number;
  look?: Look;
  class?: string;
  style?: CSSProperties;
}

/** A card, face up. The number is in there as text as well, for whoever cannot see the drawing. */
export function Card({ face, look = 'full', class: extra = '', style }: Props) {
  const text = String(face);
  return (
    <span class={`card is-${kindOf(text)} ${extra}`} style={style}>
      <svg
        viewBox="0 0 100 150"
        // The smallest cards get narrower around their number.
        preserveAspectRatio={look === 'tiny' ? 'xMidYMid slice' : undefined}
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: cardFront(text, look) }}
      />
      {text}
    </span>
  );
}

/** A card, face down. It can still say which one it is. */
export function CardBack({ face = '' }: { face?: string | number }) {
  return (
    <span class="card is-back">
      <svg viewBox="0 0 100 150" aria-hidden="true" dangerouslySetInnerHTML={{ __html: cardBack(String(face)) }} />
    </span>
  );
}

/** The number from a card without the card around it. */
export function Numeral({ text, hue, plain }: { text: string; hue: string; /** One line around it instead of three. */ plain?: string }) {
  const { width, body } = numeral(text, hue, plain ? { lines: [[9, plain]], gap: 14 } : {});
  return <svg class="numeral" viewBox={`-7 -7 ${width + 14} 130`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: body }} />;
}

/** A key that stays with a number card for as long as it is held. With its place as the key, a card would pop up again
    whenever a lower one came in front of it. In Vengeance, 13 can be there twice. */
export const cardKey = (cards: number[], i: number): string => `${cards[i]}-${i - cards.indexOf(cards[i]!)}`;

/** What somebody is holding, small enough to sit next to their name. */
export function MiniHand({ hand }: { hand: Hand }) {
  if (hand.cards.length === 0 && hand.mods.length === 0) return null;
  const flip7 = isFlip7(hand);
  return (
    <span
      class="mini-hand"
      role="img"
      aria-label={`Cards: ${[...hand.cards, ...hand.mods.map(modLabel)].join(', ')}`}
      style={{ '--least': `${(flip7 ? 52 : hand.cards.length * 12) + hand.mods.length * 16}px` }}
    >
      {flip7 ? (
        <span class="tag is-flip7">Flip 7</span>
      ) : (
        hand.cards.map((card, i) => <Card key={cardKey(hand.cards, i)} face={card} look="tiny" class="mini" />)
      )}
      {hand.mods.map((mod) => (
        <Card key={mod} face={modLabel(mod)} look="tiny" class="mini" />
      ))}
    </span>
  );
}

/** Seven different numbers: the hand everybody hopes for. */
export function Fan() {
  return (
    <span class="fan" aria-hidden="true">
      {[1, 3, 4, 5, 7, 8, 12].map((card, i) => (
        <Card key={card} face={card} look="plain" style={{ '--i': i - 3 }} />
      ))}
    </span>
  );
}

/** A game code as a row of number cards. They stand up straight, so they read as one number and not as a hand. */
export function CodeCards({ code }: { code: string }) {
  return (
    <span class="code-cards" role="img" aria-label={[...code].join(' ')}>
      {[...code].map((digit, i) => (
        <Card key={i} face={digit} style={{ '--i': i }} />
      ))}
    </span>
  );
}

export const modeName = ({ mode, brutal }: Pick<Rules, 'mode' | 'brutal'>): string =>
  mode === 'classic' ? 'Classic' : brutal ? 'Brutal' : 'Vengeance';
