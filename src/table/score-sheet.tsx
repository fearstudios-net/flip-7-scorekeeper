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
  /** Whose column to have in view when there are more than fit. */
  mine?: string | undefined;
  /** Called for a cell: one with a hand to look at, or one that can still be filled in. */
  onCell?: (seatId: string, round: number) => void;
  /** Whether an empty cell can be filled in from this phone. */
  canFill?: (seatId: string) => boolean;
}

/** Every round of every player, the way it would look on paper. */
export function ScoreSheet({ game, people, open = null, winners = [], mine, onCell, canFill }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const seats = game.players.map(({ seatId }) => seatId);
  const best = Math.max(...seats.map((seatId) => total(game, seatId)));

  useLayoutEffect(() => {
    const column = box.current?.querySelector<HTMLElement>('.is-mine');
    if (column) box.current!.scrollLeft = column.offsetLeft + column.offsetWidth - box.current!.clientWidth;
  }, []);

  const cell = (seatId: string, round: Round, index: number) => {
    const hand = round[seatId];
    const content = <Cell hand={hand} points={roundScore(game, round, seatId)} isStruck={!hand && roundScore(game, round, seatId) < 0} />;
    const canOpen = onCell && (hand || canFill?.(seatId));
    return (
      <td key={seatId}>
        {canOpen ? (
          <button type="button" class="cell" onClick={() => onCell(seatId, index)} aria-label={`${people[seatId]!.name}, round ${index + 1}: ${describe(hand, roundScore(game, round, seatId))}`}>
            {content}
          </button>
        ) : (
          <span class="cell">{content}</span>
        )}
      </td>
    );
  };

  return (
    <div class="score-sheet" tabIndex={0} role="region" aria-label="Score sheet" ref={box}>
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span class="visually-hidden">Round</span>
            </th>
            {seats.map((seatId) => (
              <th key={seatId} scope="col" class={`${winners.includes(seatId) ? 'is-winner' : ''} ${seatId === mine ? 'is-mine' : ''}`}>
                <Avatar person={people[seatId]!} size={32} crown={winners.includes(seatId)} />
                <span class="sheet-name">{people[seatId]!.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {game.rounds.map((round, i) => (
            <tr key={i}>
              <th scope="row">{i + 1}</th>
              {seats.map((seatId) => cell(seatId, round, i))}
            </tr>
          ))}
          {open && (
            <tr class="is-open">
              <th scope="row">{game.rounds.length + 1}</th>
              {seats.map((seatId) =>
                open[seatId] ? (
                  cell(seatId, open, game.rounds.length)
                ) : (
                  <td key={seatId}>
                    <span class="cell is-waiting">…</span>
                  </td>
                ),
              )}
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">
              <span class="visually-hidden">Total</span>
            </th>
            {seats.map((seatId) => {
              const sum = total(game, seatId);
              const left = game.rules.target - sum;
              return (
                <td key={seatId} class={sum === best && sum > 0 ? 'is-best' : ''}>
                  <span class="sheet-total">{score(sum)}</span>
                  <span class="sheet-left">{left > 0 ? `${left} to go` : 'Made it'}</span>
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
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
