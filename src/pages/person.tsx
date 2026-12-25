import { useState } from 'preact/hooks';
import { careers, rivalry } from '../../shared/history.ts';
import { follow } from '../lib/route.ts';
import { count, score } from '../lib/words.ts';
import { Avatar } from '../ui/avatar.tsx';
import { Icon } from '../ui/icon.tsx';
import { Numbers } from '../ui/numbers.tsx';
import { type Deck, DeckFilter, Empty, GameRow, inDeck, percent, useHistory } from './parts.tsx';
import { Shell } from './shell.tsx';

/** One person's numbers, and how they do against everybody else. */
export function PersonPage({ id }: { id: string }) {
  const { games, failed, me } = useHistory();
  const [deck, setDeck] = useState<Deck>('all');
  const all = (games ?? []).filter(({ results }) => results.some(({ key }) => key === id));
  const played = inDeck(all, deck);
  const person = careers(all).find(({ key }) => key === id);
  const table = careers(played);
  const career = table.find(({ key }) => key === id);
  const rivals = table
    .filter(({ key }) => key !== id)
    .map((rival) => ({ rival, ...rivalry(played, id, rival.key) }))
    .sort((a, b) => b.games - a.games);

  return (
    <Shell tab="/players" title={`${person?.name ?? 'Player'}, Flip 7 Scorekeeper`} class="person">
      <header class="page-head">
        <a class="round-button" href="/players" onClick={follow} aria-label="Players">
          <Icon name="back" />
        </a>
      </header>
      {games === null ? (
        failed && <Empty failed />
      ) : !person ? (
        <Empty>No finished games with this player yet.</Empty>
      ) : (
        <>
          <div class="person-head">
            <Avatar person={person} size={88} />
            <h1>{person.name}</h1>
            <p class="muted">{person.key.startsWith('guest:') ? 'Plays without a phone' : person.key === me ? 'This is you' : ''}</p>
          </div>
          <DeckFilter games={all} deck={deck} onPick={setDeck} />
          {career && (
            <Numbers
              list={[
                ['Games', career.games],
                ['Wins', career.wins],
                ['Win rate', percent(career.wins, career.games)],
                ['Points a round', score(Math.round((career.points / career.rounds) * 10) / 10)],
                ['Best round', career.bestRound],
                ['Best game', career.bestGame],
                ['Flip 7s', career.flip7s],
                ['Bust rate', percent(career.busts, career.rounds)],
              ]}
            />
          )}
          {rivals.length > 0 && (
            <section>
              <h2>Head to head</h2>
              <ul class="rivals">
                {rivals.map(({ rival, games, ahead, behind, level }) => (
                  <li key={rival.key}>
                    <a class="rival" href={`/players/${encodeURIComponent(rival.key)}`} onClick={follow}>
                      <Avatar person={rival} size={40} />
                      <span class="rival-text">
                        <strong>{rival.name}</strong>
                        <small>
                          Ahead {ahead}, behind {behind}
                          {level > 0 && `, level ${level}`} in {count(games, 'game')}
                        </small>
                      </span>
                      <span class="rival-bar" aria-hidden="true">
                        <span class={`of-${person.color}`} style={{ flexGrow: ahead }} />
                        <span class="is-level" style={{ flexGrow: level }} />
                        <span class={`of-${rival.color}`} style={{ flexGrow: behind }} />
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h2>Latest games</h2>
            <ul class="rows">
              {played.slice(0, 8).map((game) => (
                <li key={game.id}>
                  <GameRow game={game} me={me} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Shell>
  );
}
