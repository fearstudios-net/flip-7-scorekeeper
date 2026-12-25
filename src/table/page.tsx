import { useEffect, useState } from 'preact/hooks';
import { owns } from '../../shared/game.ts';
import { usePrevious } from '../lib/motion.ts';
import { outdated, useRoom } from '../lib/room.ts';
import { useTitle } from '../lib/route.ts';
import { refreshSession, session } from '../lib/session.ts';
import { useAwakeScreen } from '../lib/settings.ts';
import { CodeInput } from '../ui/code-input.tsx';
import { Icon } from '../ui/icon.tsx';
import { type Table, TableContext, isAway } from './context.ts';
import { Finish } from './finish.tsx';
import { Join } from './join.tsx';
import { Lobby } from './lobby.tsx';
import { Play } from './play.tsx';

/** Everything behind a game code. What it shows depends on who is looking and how far the game is. */
export function TablePage({ code }: { code: string }) {
  const link = useRoom(code);
  const { phase, problem, snapshot, connected } = link.state.use();
  const { loaded, failed, profile } = session.use();
  const [watching, setWatching] = useState(new URLSearchParams(location.search).has('watch'));

  // The first try to find out who this is failed. Now that the table is back, ask again.
  useEffect(() => {
    if (!loaded && failed && connected) void refreshSession();
  }, [failed, connected, snapshot]);

  const status = snapshot?.room.game?.status;
  const before = usePrevious(status);
  const [celebrated, setCelebrated] = useState<string | null>(null);
  const justWon = status === 'finished' && before !== undefined && before !== 'finished';
  useEffect(() => {
    if (justWon) setCelebrated(snapshot!.room.game!.id);
  }, [justWon]);

  useTitle(`Game ${code}, Flip 7 Scorekeeper`);
  useAwakeScreen(status === 'playing' || status === 'tied');
  useUpdates();

  if (phase === 'missing') return <NoGame problem={problem} />;
  if (!snapshot || !loaded) return <p class="loading">{connected ? 'Finding the game' : 'Can’t reach the game server. Still trying.'}</p>;

  const { room, live } = snapshot;
  const me = profile?.id ?? null;
  const mySeat = room.seats.find((seat) => owns(seat, me) && !seat.gone) ?? null;
  const isHost = me !== null && room.hostId === me;
  const hostSeat = room.seats.find((seat) => owns(seat, room.hostId)) ?? null;
  const table: Table = {
    link, room, live, me, mySeat, isHost, hostSeat,
    hostAway: hostSeat ? isAway(hostSeat, live) : room.hostId === null || !live.online.includes(room.hostId),
  };
  const { game } = room;

  return (
    <TableContext.Provider value={table}>
      {!mySeat && !isHost && !watching ? (
        <Join onWatch={() => setWatching(true)} />
      ) : !game ? (
        <Lobby />
      ) : game.status === 'finished' ? (
        <Finish key={game.id} game={game} celebrate={justWon || celebrated === game.id} />
      ) : (
        <Play key={game.id} game={game} />
      )}
      {!connected && (
        <p class="offline" role="status">
          <Icon name="offline" size={18} /> Reconnecting
        </p>
      )}
    </TableContext.Provider>
  );
}

/** After an update of the server, loads the new version as soon as nobody is in the middle of something. */
function useUpdates(): void {
  const old = outdated.use();
  useEffect(() => {
    if (!old) return;
    const timer = setInterval(() => {
      const busy = document.documentElement.classList.contains('has-sheet') || document.activeElement instanceof HTMLInputElement;
      if (!busy) location.reload();
    }, 1500);
    return () => clearInterval(timer);
  }, [old]);
}

function NoGame({ problem }: { problem: string }) {
  return (
    <main class="page no-game">
      <h1>No game here</h1>
      <p class="muted">{problem}</p>
      <CodeInput />
      <a class="button is-quiet" href="/">
        Go to the start page
      </a>
    </main>
  );
}
