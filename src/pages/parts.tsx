/** Pieces the history and players pages share. */

import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import type { Mode } from '../../shared/cards.ts';
import type { GameSummary } from '../../shared/history.ts';
import { follow } from '../lib/route.ts';
import { history, refreshHistory, session } from '../lib/session.ts';
import { count, listNames, ordinal, score } from '../lib/words.ts';
import { Avatar } from '../ui/avatar.tsx';
import { modeName } from '../ui/cards.tsx';
import { Icon } from '../ui/icon.tsx';

/** Finished games of this phone. Shows the last known ones while asking for news. */
export function useHistory(): { games: GameSummary[] | null; failed: boolean; me: string | null } {
  const { profile, loaded, failed: sessionFailed } = session.use();
  const { games, failed } = history.use();
  useEffect(() => {
    if (profile) void refreshHistory();
  }, [profile?.id]);
  if (loaded && !profile) return { games: [], failed: false, me: null };
  return { games, failed: failed || sessionFailed, me: profile?.id ?? null };
}

export type Deck = Mode | 'all';

export const inDeck = (games: readonly GameSummary[], deck: Deck): GameSummary[] =>
  games.filter(({ mode }) => deck === 'all' || mode === deck);

/** Only worth showing to people who have played with both decks. */
export function DeckFilter({ games, deck, onPick }: { games: readonly GameSummary[]; deck: Deck; onPick: (deck: Deck) => void }) {
  if (new Set(games.map(({ mode }) => mode)).size < 2) return null;
  const decks: [Deck, string][] = [['all', 'All games'], ['classic', 'Flip 7'], ['vengeance', 'Vengeance']];
  return (
    <div class="options" role="group" aria-label="Deck">
      {decks.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={deck === key} onClick={() => onPick(key)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function GameRow({ game, me }: { game: GameSummary; me: string | null }) {
  const winners = game.results.filter(({ won }) => won);
  const mine = game.results.find(({ key }) => key === me);
  return (
    <a class="row" href={`/game/${game.id}`} onClick={follow}>
      <Avatar person={winners[0]!} size={44} crown />
      <span class="row-text">
        <strong>{listNames(winners.map(({ name }) => name))}</strong>
        <small>
          {count(game.results.length, 'player')}, {count(game.rounds, 'round')}
          {game.mode !== 'classic' && `, ${modeName(game)}`}
        </small>
      </span>
      <span class="row-number">
        {score(winners[0]!.total)}
        {mine && <small>{mine.won ? 'You won' : `You came ${ordinal(mine.place)}`}</small>}
      </span>
    </a>
  );
}

/** What a page says before there is anything on it. */
export function Empty({ children, failed = false }: { children?: ComponentChildren; failed?: boolean }) {
  return (
    <div class="empty">
      <Icon name={failed ? 'offline' : 'cards'} size={34} />
      <p>{failed ? 'Can’t reach the game server. Check your connection and try again.' : children}</p>
      {failed ? (
        <button
          type="button"
          class="button is-quiet"
          onClick={() => {
            void refreshHistory();
          }}
        >
          Try again
        </button>
      ) : (
        <a class="button is-quiet" href="/" onClick={follow}>
          Start a game
        </a>
      )}
    </div>
  );
}

export const percent = (part: number, whole: number): string => (whole === 0 ? '–' : `${Math.round((part / whole) * 100)}%`);
