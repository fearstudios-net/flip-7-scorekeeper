import { useRef } from 'preact/hooks';
import { type Hand, type Rules, isFlip7 } from '../../shared/cards.ts';
import { type Player, type Round, roundScore, standings } from '../../shared/game.ts';
import type { Person } from '../../shared/people.ts';
import { useCount, useReorder } from '../lib/motion.ts';
import { ordinal, score, signed } from '../lib/words.ts';
import { Avatar } from '../ui/avatar.tsx';
import { MiniHand } from '../ui/cards.tsx';
import { Icon } from '../ui/icon.tsx';

interface Props {
  game: { rules: Rules; rounds: Round[]; players: Player[] };
  people: Record<string, Person>;
  /** Hands of the round being played, banked or not. */
  hands?: Record<string, Hand>;
  banked?: Set<string>;
  /** Seats the round is waiting for. */
  waiting?: readonly string[];
  away?: ReadonlySet<string>;
  mine?: ReadonlySet<string>;
  winners?: readonly string[];
  onPick?: (seatId: string) => void;
}

/** The standings as a race: everybody's total runs towards one finish line. */
export function Race({ game, people, hands = {}, banked = new Set(), waiting = [], away, mine, winners = [], onPick }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const table = standings(game);
  useReorder(list, table.map(({ seatId }) => seatId).join());

  const { target } = game.rules;
  const inPlay: Round = hands;
  const pending = (seatId: string) => roundScore(game, inPlay, seatId);
  const furthest = Math.max(...table.map((row) => row.total + Math.max(0, pending(row.seatId))));
  const scale = Math.max(target * 1.04, furthest * 1.02);
  const started = game.rounds.length > 0;

  return (
    <div class={`race ${table.length > 6 ? 'is-tight' : table.length < 5 ? 'is-roomy' : ''}`} style={{ '--finish': target / scale, '--lanes': table.length }}>
      <div class="race-line" aria-hidden="true">
        <span>{target}</span>
      </div>
      <ol class="lanes" ref={list}>
        {table.map(({ seatId, total, place }) => {
          const player = game.players.find((other) => other.seatId === seatId)!;
          return (
            <Lane
              key={seatId}
              seatId={seatId}
              person={people[seatId]!}
              total={total}
              place={started ? place : 0}
              notches={notches(game, seatId)}
              scale={scale}
              pending={pending(seatId)}
              hand={hands[seatId]}
              isBanked={banked.has(seatId)}
              isWaiting={waiting.includes(seatId)}
              isOut={!player.active}
              isNext={player.active && player.from > game.rounds.length}
              isAway={away?.has(seatId) ?? false}
              isMine={mine?.has(seatId) ?? false}
              isWinner={winners.includes(seatId)}
              last={started ? lastRound(game, seatId) : null}
              onPick={onPick}
            />
          );
        })}
      </ol>
    </div>
  );
}

/** Running totals after each round, for the marks along a bar. */
function notches(game: Props['game'], seatId: string): number[] {
  let sum = 0;
  const marks = game.rounds.map((round) => (sum += roundScore(game, round, seatId)));
  return [...new Set(marks.filter((mark) => mark > 0 && mark < sum))];
}

/** What the last round did: points, or a bust. */
function lastRound(game: Props['game'], seatId: string): string | null {
  const round = game.rounds.at(-1);
  const hand = round?.[seatId];
  if (!round || !hand) return null;
  if (hand.end === 'bust' && roundScore(game, round, seatId) === 0) return 'Busted';
  return signed(roundScore(game, round, seatId));
}

interface LaneProps {
  seatId: string;
  person: Person;
  total: number;
  place: number;
  notches: number[];
  scale: number;
  pending: number;
  hand: Hand | undefined;
  isBanked: boolean;
  isWaiting: boolean;
  isOut: boolean;
  isNext: boolean;
  isAway: boolean;
  isMine: boolean;
  isWinner: boolean;
  last: string | null;
  onPick: Props['onPick'];
}

function Lane(props: LaneProps) {
  const { seatId, person, total, place, scale, pending, hand, isBanked, isOut, isNext, isAway, isMine, isWinner, last, onPick } = props;
  const shown = useCount(total);
  const busted = hand?.end === 'bust';
  const flipped7 = hand !== undefined && isFlip7(hand);
  const at = (points: number) => `${(Math.max(0, points) / scale) * 100}%`;

  const showsLast = !isOut && !isNext && !hand && last !== null;
  let status = '';
  if (isOut) status = 'Left the game';
  else if (isNext) status = 'In from the next round';
  else if (hand?.typed !== null && hand?.typed !== undefined) status = 'Typed in';

  const spoken = [
    person.name,
    place ? ordinal(place) : '',
    `${score(total)} points`,
    busted ? 'busted this round' : hand ? `${isBanked ? 'banked' : 'has'} ${score(pending)} this round` : '',
    showsLast ? `${last} last round` : status,
  ];

  const Wrapper = onPick ? 'button' : 'div';
  return (
    <li data-key={seatId} class="lane-item">
      <Wrapper
        class={`lane of-${person.color} ${isMine ? 'is-mine' : ''} ${isOut ? 'is-out' : ''} ${busted ? 'is-bust' : ''} ${flipped7 ? 'is-flip7' : ''} ${isBanked ? 'is-banked' : ''}`}
        {...(onPick && { type: 'button' as const, onClick: () => onPick(seatId), 'aria-label': spoken.filter(Boolean).join(', ') })}
      >
        <Avatar person={person} away={isAway} crown={isWinner || (place === 1 && !isOut)} />
        <span class="lane-top">
          <span class="lane-name">{person.name}</span>
          {hand && !busted && hand.typed === null ? <MiniHand hand={hand} /> : null}
          {busted && hand.mods.length > 0 ? <MiniHand hand={hand} /> : null}
          {status && <span class="lane-status">{status}</span>}
          {showsLast && (
            <span class="lane-last">
              <span>{last}</span> <span>last round</span>
            </span>
          )}
        </span>
        <span class="track">
          <span class="track-fill" style={{ width: at(total) }} />
          {props.notches.map((mark) => (
            <span key={mark} class="track-notch" style={{ left: at(mark) }} />
          ))}
          {hand && !busted && pending > 0 && (
            <span class="track-ghost" style={{ left: at(total), width: at(pending + Math.min(0, total)) }} />
          )}
          {pending < 0 && total > 0 && (
            <span class="track-loss" style={{ left: at(total + pending), width: at(Math.min(total, -pending)) }} />
          )}
        </span>
        <span class="lane-total">{score(shown)}</span>
        <span class="lane-pending">
          {busted ? (
            <span class="tag is-bust">Bust{pending ? ` ${score(pending)}` : ''}</span>
          ) : hand || pending ? (
            <span class={`lane-points ${isBanked ? 'is-banked' : ''}`}>
              {hand?.end === 'freeze' && <Icon name="freeze" size={13} />}
              {flipped7 && <Icon name="star" size={13} />}
              {isBanked && hand?.end !== 'freeze' && !flipped7 && <Icon name="check" size={13} />}
              {signed(pending)}
            </span>
          ) : null}
        </span>
      </Wrapper>
    </li>
  );
}
