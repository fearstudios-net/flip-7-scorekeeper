import { type Hand, type Mod, type Rules, isFlip7 } from '../../shared/cards.ts';

/** How a modifier is written on its card. */
export const modLabel = (mod: Mod): string => mod.replace('x', '×').replace('/', '÷').replace('-', '−');

/** A small face-up card. Numbers have their own color, like the real deck. */
export function MiniCard({ card }: { card: number }) {
  return <span class={`mini number-${card}`}>{card}</span>;
}

/** What somebody is holding, small enough to sit next to their name. */
export function MiniHand({ hand }: { hand: Hand }) {
  if (hand.cards.length === 0 && hand.mods.length === 0) return null;
  return (
    <span class="mini-hand" role="img" aria-label={`Cards: ${[...hand.cards, ...hand.mods.map(modLabel)].join(', ')}`}>
      {isFlip7(hand) ? (
        <span class="tag is-flip7">Flip 7</span>
      ) : (
        hand.cards.map((card, i) => <MiniCard key={`${card}-${i}`} card={card} />)
      )}
      {hand.mods.map((mod) => (
        <span key={mod} class={`mini is-mod ${mod.startsWith('-') || mod === '/2' ? 'is-minus' : ''}`}>
          {modLabel(mod)}
        </span>
      ))}
    </span>
  );
}

/** A game code, dealt as a row of number cards. */
export function CodeCards({ code, small = false }: { code: string; small?: boolean }) {
  return (
    <span class={`code-cards ${small ? 'is-small' : ''}`} role="img" aria-label={`Game code ${[...code].join(' ')}`}>
      {[...code].map((digit, i) => (
        <span key={i} class={`card is-face number-${digit}`} style={{ '--i': i }}>
          {digit}
        </span>
      ))}
    </span>
  );
}

export const modeName = ({ mode, brutal }: Pick<Rules, 'mode' | 'brutal'>): string =>
  mode === 'classic' ? 'Classic' : brutal ? 'Brutal' : 'Vengeance';
