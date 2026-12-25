import { useState } from 'preact/hooks';
import { type GameSummary, careers } from '../../shared/history.ts';
import { count, day } from '../lib/words.ts';
import { Numbers } from '../ui/numbers.tsx';
import { type Deck, DeckFilter, Empty, GameRow, inDeck, useHistory } from './parts.tsx';
import { Shell } from './shell.tsx';

/** Every finished game this phone was part of. */
export function HistoryPage() {
  const { games, failed, me } = useHistory();
  const [deck, setDeck] = useState<Deck>('all');
  const [person, setPerson] = useState('');

  const people = careers(games ?? []).filter(({ key }) => key !== me).sort((a, b) => b.games - a.games);
  const shown = inDeck(games ?? [], deck).filter(({ results }) => !person || results.some(({ key }) => key === person));
  const days = new Map<string, GameSummary[]>();
  for (const game of shown) {
    const when = day(game.finishedAt);
    days.set(when, [...(days.get(when) ?? []), game]);
  }
  const sum = (measure: (game: GameSummary) => number) => shown.reduce((total, game) => total + measure(game), 0);
  const played = shown.filter(({ results }) => results.some(({ key }) => key === me));
  const won = played.filter(({ results }) => results.some(({ key, won }) => won && key === me));

  return (
    <Shell tab="/history" title="History, Flip 7 Scorekeeper" class="history">
      <h1>History</h1>
      {games === null ? (
        failed && <Empty failed />
      ) : games.length === 0 ? (
        <Empty>Finished games show up here, on the phone of everyone who played.</Empty>
      ) : (
        <>
          <Numbers
            list={[
              ['Games', shown.length],
              ['You won', won.length],
              ['Rounds', sum(({ rounds }) => rounds)],
              ['Flip 7s', sum(({ results }) => results.reduce((total, { flip7s }) => total + flip7s, 0))],
              ['Busts', sum(({ results }) => results.reduce((total, { busts }) => total + busts, 0))],
            ]}
          />
          <div class="filters">
            <DeckFilter games={games} deck={deck} onPick={setDeck} />
            {people.length > 1 && games.length > 3 && (
              <select class="input" aria-label="Played with" value={person} onChange={({ currentTarget }) => setPerson(currentTarget.value)}>
                <option value="">With anyone</option>
                {people.map(({ key, name }) => (
                  <option key={key} value={key}>
                    With {name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {[...days].map(([when, list]) => (
            <section key={when}>
              <h2>
                {when} <small>{count(list.length, 'game')}</small>
              </h2>
              <ul class="rows">
                {list.map((game) => (
                  <li key={game.id}>
                    <GameRow game={game} me={me} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {shown.length === 0 && <p class="muted">No games match that.</p>}
        </>
      )}
    </Shell>
  );
}
