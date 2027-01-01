import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type Hand, type Mod, FLIP_7_BONUS, FULL_HAND, MODS,
  copiesAllowed, emptyHand, explainHand, highestCard, isFlip7, isZeroed, scoreHand, typedRange,
} from '../../shared/cards.ts';
import type { Game, Seat } from '../../shared/game.ts';
import { CREAM, NIGHT, RED } from '../lib/art.ts';
import { score } from '../lib/words.ts';
import { Avatar } from '../ui/avatar.tsx';
import { Card, CardBack, Numeral, cardKey, modLabel } from '../ui/cards.tsx';
import { Icon } from '../ui/icon.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { seatOf, useTable } from './context.ts';

interface Props {
  seat: Seat;
  game: Game;
  /** The round being entered. Anything before the open round is a correction. */
  round: number;
  onClose: () => void;
}

/** After this long, sending a hand is not just slow. */
const SLOW_MS = 2000;

/** Tap the cards in front of you, and the sum is done for you. */
export function HandSheet({ seat, game, round, onClose }: Props) {
  const { link, live, room, me } = useTable();
  const { rules } = game;
  const isOpen = round === game.rounds.length;
  const saved = isOpen ? game.open?.[seat.id] : game.rounds[round]?.[seat.id];
  const draft = isOpen && live.drafts[seat.id]?.round === round ? live.drafts[seat.id]!.hand : undefined;

  const [hand, setHand] = useState<Hand>(() => saved ?? draft ?? emptyHand());
  const [undo, setUndo] = useState<Hand[]>([]);
  const [typing, setTyping] = useState(hand.typed !== null);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const sending = useRef(false);
  const closing = useMemo(() => new AbortController(), []);
  useEffect(() => () => closing.abort(), []);

  const change = (next: Hand) => {
    if (busy) return;
    setUndo((steps) => [...steps.slice(-30), hand]);
    setHand(next);
  };
  const stepBack = () => {
    const before = undo.at(-1);
    if (!before || busy) return;
    setUndo(undo.slice(0, -1));
    setHand(before);
    setTyping(before.typed !== null);
  };

  // The others see the cards while they are tapped. Corrections to old rounds stay private until saved.
  useEffect(() => {
    if (isOpen && !saved && !busy) link.draft(seat.id, { gameId: game.id, round, hand: isBlank(hand) ? null : hand });
  }, [hand]);

  // Keeps trying for as long as the sheet is open, so nobody has to watch their connection.
  const send = async (final: Hand) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    const sent = await link.act({ type: 'hand', gameId: game.id, seatId: seat.id, round, hand: final }, closing.signal);
    clearTimeout(timer);
    if (closing.signal.aborted) return;
    sending.current = false;
    setBusy(false);
    setSlow(false);
    if (sent) onClose();
  };

  const busted = hand.end === 'bust';
  const full = hand.cards.length >= FULL_HAND;
  const flipped7 = isFlip7(hand);
  const points = scoreHand(hand, rules);
  const sum = explainHand(hand, rules);

  const tapCard = (card: number) => {
    const held = hand.cards.filter((other) => other === card).length;
    const others = hand.cards.filter((other) => other !== card);
    const next = held >= copiesAllowed(rules.mode, card) || (full && held > 0) ? 0 : held + 1;
    if (others.length + next > FULL_HAND) return;
    const cards = [...others, ...Array<number>(next).fill(card)].sort((a, b) => a - b);
    change({ ...hand, end: busted ? 'stay' : hand.end, cards, strike: cards.length === FULL_HAND ? hand.strike : null });
  };
  const tapMod = (mod: Mod) => {
    const mods = hand.mods.includes(mod) ? hand.mods.filter((other) => other !== mod) : [...hand.mods, mod];
    change({ ...hand, end: busted && !rules.brutal ? 'stay' : hand.end, mods });
  };
  // Like everything else here, it only counts once it is banked. The cards stay until then, in case this was a slip.
  const tapBust = () => change({ ...hand, end: busted ? 'stay' : 'bust' });

  const isMine = seat.profileId === me || seat.also.includes(me ?? '');
  const others = game.players.filter(({ seatId }) => seatId !== seat.id).map(({ seatId }) => seatOf(room, seatId));
  const verb = isOpen ? 'Bank' : 'Save';

  return (
    <Sheet
      class={`hand-sheet ${typing ? 'is-typing' : ''} ${slow ? 'is-stuck' : ''}`}
      onClose={onClose}
      title={
        <span class="hand-title">
          <Avatar person={seat} size={34} />
          <span>
            {isMine ? 'My cards' : seat.name}
            <small>{isOpen ? `Round ${round + 1}` : `Correcting round ${round + 1}`}</small>
          </span>
        </span>
      }
      footer={
        <>
          {flipped7 && (
            <div class="flip7-banner">
              <strong>Flip 7!</strong>
              {rules.brutal ? (
                <label class="strike">
                  <span class="visually-hidden">Use the 15 points</span>
                  <select value={hand.strike ?? ''} onChange={({ currentTarget }) => change({ ...hand, strike: currentTarget.value || null })}>
                    <option value="">{FLIP_7_BONUS} more for {isMine ? 'me' : seat.name}</option>
                    {others.map((other) => (
                      <option key={other.id} value={other.id}>
                        Take {FLIP_7_BONUS} off {other.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span>{FLIP_7_BONUS} bonus points</span>
              )}
            </div>
          )}
          <div class="hand-actions">
            {rules.mode === 'classic' && !typing && (
              <button type="button" class="chip is-ice" aria-pressed={hand.end === 'freeze'} onClick={() => change({ ...hand, end: hand.end === 'freeze' ? 'stay' : 'freeze' })}>
                <Icon name="freeze" size={18} /> Frozen
              </button>
            )}
            <button type="button" class="chip is-bust" aria-pressed={busted} disabled={busy} onClick={tapBust}>
              <Icon name="bust" size={18} /> Busted
            </button>
            <button
              type="button"
              class="chip"
              onClick={() => {
                change(emptyHand());
                setTyping(!typing);
              }}
            >
              <Icon name={typing ? 'cards' : 'keypad'} size={18} /> {typing ? 'Tap cards' : 'Type it'}
            </button>
            <button type="button" class="chip is-icon" aria-label="Undo" disabled={undo.length === 0} onClick={stepBack}>
              <Icon name="undo" size={18} />
            </button>
          </div>
          <button type="button" class={`button is-wide ${flipped7 ? 'is-flip7' : ''} ${busted ? 'is-danger' : ''}`} disabled={busy || isBlank(hand)} onClick={() => send(hand)}>
            {slow ? 'Waiting for a connection' : busted ? `${verb} the bust${points ? `, ${score(points)}` : ''}` : isBlank(hand) ? verb : `${verb} ${score(points)}`}
          </button>
        </>
      }
    >
      <div class={`tally ${flipped7 ? 'is-full' : ''}`}>
        <div class="tally-cards">
          <ol class="slots" aria-label={`${hand.cards.length} of 7 number cards`}>
            {hand.cards.map((card, i) => (
              <li key={cardKey(hand.cards, i)} class="slot is-held">
                <Card face={card} look="plain" />
              </li>
            ))}
            {Array.from({ length: FULL_HAND - hand.cards.length }, (_, i) => (
              <li key={i} class="slot" />
            ))}
          </ol>
          <p class="tally-sum" aria-live="polite">
            {busted
              ? rules.brutal
                ? 'Busted. Minus cards still count.'
                : 'Busted. No points this round.'
              : isZeroed(hand, rules)
                ? 'The Zero wipes this unless you get all seven.'
                : typing
                  ? 'Your score for the round'
                  : sum || 'Tap the cards in front of you'}
          </p>
        </div>
        <output class={`tally-score ${busted ? 'is-bust' : ''}`}>{score(points)}</output>
      </div>

      {typing ? (
        <TypedScore hand={hand} min={typedRange(rules).min} max={typedRange(rules).max} onChange={(typed) => change({ ...emptyHand(), typed })} onDone={() => send(hand)} />
      ) : (
        <>
          <div class="deck" role="group" aria-label="Number cards">
            {Array.from({ length: highestCard(rules.mode) + 1 }, (_, card) => {
              const held = hand.cards.filter((other) => other === card).length;
              return (
                <button
                  key={card}
                  type="button"
                  class={`flip ${held ? 'is-up' : ''}`}
                  aria-pressed={held > 0}
                  aria-label={held > 1 ? `${card}, two of them` : String(card)}
                  disabled={!held && full}
                  onClick={() => tapCard(card)}
                >
                  <span class="flip-down">
                    <CardBack face={card} />
                  </span>
                  <span class="flip-up">
                    <Card face={card} />
                    {held > 1 && <small>×2</small>}
                  </span>
                </button>
              );
            })}
          </div>

          <div class="mods" role="group" aria-label="Modifier cards">
            {MODS[rules.mode].map((mod) => (
              <ModButton key={mod} label={modLabel(mod)} isMinus={rules.mode === 'vengeance'} isHeld={hand.mods.includes(mod)} onTap={() => tapMod(mod)} />
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** A modifier, lying on its side to save room. It turns over like the number cards. */
function ModButton({ label, isMinus, isHeld, onTap }: { label: string; isMinus: boolean; isHeld: boolean; onTap: () => void }) {
  return (
    <button type="button" class={`mod flip ${isMinus ? 'is-minus' : ''} ${isHeld ? 'is-up' : ''}`} aria-pressed={isHeld} aria-label={label} onClick={onTap}>
      <span class="flip-down">
        <Numeral text={label} hue={isMinus ? '#ff9d94' : '#ffc266'} plain={NIGHT} />
      </span>
      <span class="flip-up">
        <Numeral text={label} hue={isMinus ? CREAM : RED} />
      </span>
    </button>
  );
}

const isBlank = (hand: Hand): boolean => hand.end === 'stay' && hand.typed === null && hand.cards.length === 0 && hand.mods.length === 0;

function TypedScore({ hand, min, max, onChange, onDone }: { hand: Hand; min: number; max: number; onChange: (typed: number | null) => void; onDone: () => void }) {
  const [negative, setNegative] = useState((hand.typed ?? 0) < 0);
  const digits = hand.typed === null ? '' : String(Math.abs(hand.typed));
  const report = (text: string, minus: boolean) => {
    const value = text.replace(/\D/g, '').slice(0, 3);
    onChange(value === '' ? null : Math.max(min, Math.min(max, minus ? -Number(value) : Number(value))));
  };
  return (
    <div class="typed">
      {min < 0 && (
        <button
          type="button"
          class="chip"
          aria-pressed={negative}
          onClick={() => {
            setNegative(!negative);
            report(digits, !negative);
          }}
        >
          Minus
        </button>
      )}
      <input
        class="input typed-input"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label="Points this round"
        placeholder="0"
        value={digits}
        ref={(element) => {
          if (element && !element.dataset.ready) {
            element.dataset.ready = 'yes';
            element.focus();
          }
        }}
        onInput={({ currentTarget }) => report(currentTarget.value, negative)}
        onKeyDown={(event) => event.key === 'Enter' && digits && onDone()}
      />
    </div>
  );
}

/** A look at the cards somebody else had. */
export function HandView({ seat, hand, game, round, onClose }: { seat: Pick<Seat, 'name' | 'avatar' | 'color'>; hand: Hand; game: Pick<Game, 'rules'>; round: number; onClose: () => void }) {
  const points = scoreHand(hand, game.rules);
  return (
    <Sheet
      class="is-small"
      onClose={onClose}
      title={
        <span class="hand-title">
          <Avatar person={seat} size={34} />
          <span>
            {seat.name}
            <small>Round {round + 1}</small>
          </span>
        </span>
      }
    >
      <div class="hand-view">
        {hand.cards.length + hand.mods.length > 0 && (
          <div class="hand-view-cards">
            {hand.cards.map((card, i) => (
              <Card key={i} face={card} />
            ))}
            {hand.mods.map((mod) => (
              <Card key={mod} face={modLabel(mod)} />
            ))}
          </div>
        )}
        <p class="hand-view-sum">
          {hand.end === 'bust' ? 'Busted' : hand.typed !== null ? 'Typed in without cards' : explainHand(hand, game.rules) || 'No cards'}
          {hand.end === 'freeze' && ', frozen'}
        </p>
        <output class={`tally-score ${hand.end === 'bust' ? 'is-bust' : ''}`}>{score(points)}</output>
        {hand.edited && <p class="muted">Changed after the round.</p>}
      </div>
    </Sheet>
  );
}
