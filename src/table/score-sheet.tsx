import { useLayoutEffect, useRef } from 'preact/hooks';
import { type Hand, type Rules, isFlip7 } from '../../shared/cards.ts';
import { type Player, type Round, roundScore, total } from '../../shared/game.ts';
import type { Person } from '../../shared/people.ts';
import { score } from '../lib/words.ts';
import { Avatar } from '../ui/avatar.tsx';
import { Icon } from '../ui/icon.tsx';

interface Props {
  game: { rules: Rules; rounds: Round[]; players: Player[] };
  people: Record<string, Person>;
  open?: Round | null;
  winners?: readonly string[];
  /** Called for a cell: one with a hand to look at, or one that can still be filled in. */
  onCell?: (seatId: string, round: number) => void;
  /** Whether an empty cell can be filled in from this phone. */
  canFill?: (seatId: string) => boolean;
}

/** Every round of every player, the way it would look on paper: people on the left, rounds across the top. */
export function ScoreSheet({ game, people, open = null, winners = [], onCell, canFill }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const seats = game.players.map(({ seatId }) => seatId);
  const best = Math.max(...seats.map((seatId) => total(game, seatId)));
  const rounds = open ? [...game.rounds, open] : game.rounds;

  // Names and totals always stay in view. When the rounds between them do not fit, the latest ones show.
  useLayoutEffect(() => {
    box.current!.scrollLeft = box.current!.scrollWidth;
  }, [rounds.length]);

  const cell = (seatId: string, round: Round, index: number) => {
    const hand = round[seatId];
    if (round === open && !hand) return <span class="cell is-waiting">…</span>;
    const points = roundScore(game, round, seatId);
    const content = <Cell hand={hand} points={points} isStruck={!hand && points < 0} />;
    return onCell && (hand || canFill?.(seatId)) ? (
      <button type="button" class="cell" onClick={() => onCell(seatId, index)} aria-label={`${people[seatId]!.name}, round ${index + 1}: ${describe(hand, points)}`}>
        {content}
      </button>
    ) : (
      <span class="cell">{content}</span>
    );
  };

  return (
    <div class="score-sheet">
      <div class="sheet-scroll" tabIndex={0} role="region" aria-label="Score sheet" ref={box}>
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span class="visually-hidden">Player</span>
                <span aria-hidden="true">Round</span>
              </th>
              {rounds.map((round, i) => (
                <th key={i} scope="col" class={round === open ? 'is-open' : ''}>
                  <span class="visually-hidden">Round </span>
                  {i + 1}
                </th>
              ))}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {seats.map((seatId) => {
              const sum = total(game, seatId);
              const left = game.rules.target - sum;
              return (
                <tr key={seatId} class={winners.includes(seatId) ? 'is-winner' : ''}>
                  <th scope="row">
                    <span class="sheet-person">
                      <Avatar person={people[seatId]!} size={30} crown={winners.includes(seatId)} />
                      <span class="sheet-name">{people[seatId]!.name}</span>
                    </span>
                  </th>
                  {rounds.map((round, i) => (
                    <td key={i} class={round === open ? 'is-open' : ''}>
                      {cell(seatId, round, i)}
                    </td>
                  ))}
                  <td class={sum === best && sum > 0 ? 'is-best' : ''}>
                    <span class="sheet-total">{score(sum)}</span>
                    <span class="sheet-left">{left > 0 ? `${left} to go` : 'Made it'}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function describe(hand: Hand | undefined, points: number): string {
  if (!hand) return 'not entered';
  if (hand.end === 'bust') return points ? `busted, ${score(points)}` : 'busted';
  return `${score(points)}${isFlip7(hand) ? ', Flip 7' : ''}${hand.end === 'freeze' ? ', frozen' : ''}`;
}

function Cell({ hand, points, isStruck }: { hand: Hand | undefined; points: number; isStruck: boolean }) {
  if (!hand) return <span class="cell-empty">{isStruck ? score(points) : '–'}</span>;
  if (hand.end === 'bust') {
    return (
      <>
        <span class="tag is-bust">Bust</span>
        {points !== 0 && <span class="cell-points">{score(points)}</span>}
      </>
    );
  }
  return (
    <>
      <span class={`cell-points ${isFlip7(hand) ? 'is-flip7' : ''}`}>
        {score(points)}
        {hand.edited && <span class="cell-edited" title="Changed after the round" />}
      </span>
      {isFlip7(hand) && <span class="tag is-flip7">Flip 7</span>}
      {hand.end === 'freeze' && (
        <span class="tag is-ice">
          <Icon name="freeze" size={11} /> Frozen
        </span>
      )}
      {!isFlip7(hand) && hand.end !== 'freeze' && hand.mods.includes('x2') && <span class="tag is-plus">×2</span>}
    </>
  );
}
