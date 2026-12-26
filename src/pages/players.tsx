import { useState } from 'preact/hooks';
import { type Best, type Career, careers, records } from '../../shared/history.ts';
import { follow } from '../lib/route.ts';
import { count, day } from '../lib/words.ts';
import { Avatar } from '../ui/avatar.tsx';
import { type Deck, DeckFilter, Empty, inDeck, percent, useHistory } from './parts.tsx';
import { Shell } from './shell.tsx';

const RANKINGS = {
  wins: { label: 'Wins', value: ({ wins }: Career) => wins, show: ({ wins }: Career) => String(wins) },
  rate: { label: 'Win rate', value: ({ wins, games }: Career) => wins / games, show: ({ wins, games }: Career) => percent(wins, games) },
  average: { label: 'Points a round', value: ({ points, rounds }: Career) => points / rounds, show: ({ points, rounds }: Career) => (points / rounds).toFixed(1).replace('-', '−') },
  flip7s: { label: 'Flip 7s', value: ({ flip7s }: Career) => flip7s, show: ({ flip7s }: Career) => String(flip7s) },
  busts: { label: 'Bust rate', value: ({ busts, rounds }: Career) => busts / rounds, show: ({ busts, rounds }: Career) => percent(busts, rounds) },
};
type Ranking = keyof typeof RANKINGS;

/** Who is best, by whichever measure settles the argument. */
export function PlayersPage() {
  const { games, failed, me } = useHistory();
  const [deck, setDeck] = useState<Deck>('all');
  const [ranking, setRanking] = useState<Ranking>('wins');
  const shown = inDeck(games ?? [], deck);
  const { value, show } = RANKINGS[ranking];
  const table = careers(shown).sort((a, b) => value(b) - value(a) || b.wins - a.wins || b.games - a.games);
  const most = Math.max(...table.map(value), 0);

  return (
    <Shell tab="/players" title="Players, Flip 7 Scorekeeper" class="players">
      <h1>Players</h1>
      {games === null ? (
        failed && <Empty failed />
      ) : games.length === 0 ? (
        <Empty>Once you finish a game, everyone you played with is ranked here.</Empty>
      ) : (
        <>
          <DeckFilter games={games} deck={deck} onPick={setDeck} />
          <div class="options is-scrolling" role="group" aria-label="Rank by">
            {(Object.keys(RANKINGS) as Ranking[]).map((key) => (
              <button key={key} type="button" aria-pressed={ranking === key} onClick={() => setRanking(key)}>
                {RANKINGS[key].label}
              </button>
            ))}
          </div>
          <ol class="league">
            {table.map((career, i) => {
              const place = table.findIndex((other) => value(other) === value(career)) + 1;
              return (
                <li key={career.key}>
                  <a class={`league-row of-${career.color} ${career.key === me ? 'is-mine' : ''}`} href={`/players/${encodeURIComponent(career.key)}`} onClick={follow}>
                    <span class={`league-place ${place === 1 ? 'is-first' : ''}`}>{i > 0 && value(table[i - 1]!) === value(career) ? '' : place}</span>
                    <Avatar person={career} size={40} />
                    <span class="league-name">
                      <strong>{career.name}</strong>
                      <small>
                        {count(career.games, 'game')}, {count(career.wins, 'win')}
                      </small>
                    </span>
                    <span class="league-value">{show(career)}</span>
                    <span class="league-bar">
                      <span style={{ width: `${most > 0 ? Math.max(0, value(career) / most) * 100 : 0}%` }} />
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
          <Records list={records(shown)} />
        </>
      )}
    </Shell>
  );
}

function Records({ list }: { list: ReturnType<typeof records> }) {
  const entries: [title: string, best: Best | null, unit: string][] = [
    ['Highest score', list.highestGame, 'points'],
    ['Best round', list.bestRound, 'points'],
    ['Biggest win', list.biggestWin, 'points ahead'],
    ['Fastest win', list.fastestWin, list.fastestWin?.value === 1 ? 'round' : 'rounds'],
    ['Most Flip 7s in a game', list.mostFlip7s, ''],
    ['Most busts in a game', list.mostBusts, ''],
  ];
  return (
    <section class="records">
      <h2>Records</h2>
      <ul>
        {entries.map(([title, best, unit]) =>
          best ? (
            <li key={title}>
              <a class="paper" href={`/game/${best.game.id}`} onClick={follow}>
                <span class="record-title">{title}</span>
                <span class="record-value">
                  {best.value} <small>{unit}</small>
                </span>
                <span class="record-holder">
                  <Avatar person={best.holder} size={26} />
                  <span>
                    {best.holder.name}
                    <small>{day(best.game.finishedAt)}</small>
                  </span>
                </span>
              </a>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}
