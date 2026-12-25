import { useEffect, useMemo, useState } from 'preact/hooks';
import type { TableCard } from '../../shared/api.ts';
import type { GameSummary, Result } from '../../shared/history.ts';
import { call, messageOf } from '../lib/api.ts';
import { follow, navigate } from '../lib/route.ts';
import { history, hostGame, randomPerson, refreshHistory, refreshSession, session } from '../lib/session.ts';
import { count, day, listNames, possessive } from '../lib/words.ts';
import { Faces } from '../ui/avatar.tsx';
import { CodeInput } from '../ui/code-input.tsx';
import { Icon } from '../ui/icon.tsx';
import { PersonForm } from '../ui/person-form.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { toast } from '../ui/toast.tsx';
import { Shell } from './shell.tsx';

/** Invitations show up without a refresh, but this page has nothing more urgent than that. */
const REFRESH_MS = 10_000;

export function Home() {
  const { profile, tables, loaded, failed } = session.use();
  const { games } = history.use();
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshSession();
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    if (profile) void refreshHistory();
  }, [profile?.id]);

  const groups = useMemo(() => groupsOf(games ?? [], profile?.id), [games, profile?.id]);

  const host = async (options?: Parameters<typeof hostGame>[0]) => {
    setBusy(true);
    try {
      navigate(`/${await hostGame(options)}`);
    } catch (error) {
      toast(messageOf(error));
      setBusy(false);
    }
  };

  return (
    <Shell tab="/" title="Flip 7 Scorekeeper" class={`home ${tables.length > 0 ? 'has-tables' : ''}`}>
      {tables.length > 0 && (
        <section class="home-tables" aria-label="Your games">
          {tables.map((table) => (
            <TableRow key={table.code} table={table} />
          ))}
        </section>
      )}

      <header class="hero">
        <Fan />
        <h1>Keep score together</h1>
        <p>One of you hosts. Everyone joins with the code and enters their own cards.</p>
      </header>

      <section class="home-start">
        <h2>Join with a code</h2>
        <CodeInput />
        <p class="home-or">or</p>
        <button type="button" class="button is-wide" disabled={busy || (!loaded && !failed)} onClick={() => (profile ? host() : setNaming(true))}>
          Host a game
        </button>
      </section>

      {groups.length > 0 && (
        <section class="home-groups">
          <h2>Same people again</h2>
          <ul class="rows">
            {groups.map(({ gameId, others, finishedAt }) => (
              <li key={gameId}>
                <button type="button" class="row" disabled={busy} onClick={() => host({ reunite: gameId })}>
                  <Faces people={others} size={36} max={4} />
                  <span class="row-text">
                    <strong>{listNames(others.map(({ name }) => name))}</strong>
                    <small>Last played {day(finishedAt).replace(/^(Today|Yesterday)$/, (word) => word.toLowerCase())}</small>
                  </span>
                  <Icon name="forward" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {naming && (
        <Sheet title="Who’s hosting?" class="has-form" onClose={() => setNaming(false)}>
          <Naming onHost={(person) => host({ person })} />
        </Sheet>
      )}
    </Shell>
  );
}

function Naming({ onHost }: { onHost: (person: ReturnType<typeof randomPerson>) => Promise<void> }) {
  const start = useMemo(randomPerson, []);
  return <PersonForm start={start} submit="Host a game" onSubmit={onHost} />;
}

/** Seven different numbers: the hand everybody hopes for. */
function Fan() {
  return (
    <div class="fan" aria-hidden="true">
      {[1, 3, 4, 5, 7, 8, 12].map((card, i) => (
        <span key={card} class={`card is-face number-${card}`} style={{ '--i': i - 3 }}>
          {card}
        </span>
      ))}
    </div>
  );
}

function TableRow({ table }: { table: TableCard }) {
  const { code, invited, hosting, hostName, status, round, leader, people } = table;
  const whose = hosting ? 'Your game' : hostName ? `${possessive(hostName)} game` : 'Your game';
  const state = invited
    ? 'You’re invited'
    : status === 'lobby'
      ? 'Waiting to start'
      : status === 'finished'
        ? leader
          ? `${leader} won`
          : 'Game over'
        : status === 'tied'
          ? 'Tied at the top'
          : `Round ${round}${leader ? `, ${leader} leads` : ''}`;

  return (
    <div class="table-row">
      <a href={`/${code}`} onClick={follow}>
        <span class="row-text">
          <strong>{whose}</strong>
          <small>
            {state}, {count(people.length, 'player')}
          </small>
        </span>
        <Faces people={people} size={32} max={5} />
        <span class="button">{invited ? 'Join' : 'Back to the game'}</span>
      </a>
      {invited && (
        <button
          type="button"
          class="round-button"
          aria-label={`Hide the invitation to ${whose}`}
          onClick={async () => {
            await call('POST', `rooms/${code}/decline`).catch((error) => toast(messageOf(error)));
            void refreshSession();
          }}
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}

/** The groups this phone played with lately, each once, with the game to take them from. */
function groupsOf(games: readonly GameSummary[], me: string | undefined): { gameId: string; others: Result[]; finishedAt: number }[] {
  const groups = new Map<string, { gameId: string; others: Result[]; finishedAt: number }>();
  for (const { id, results, finishedAt } of games) {
    const others = results.filter(({ key }) => key !== me);
    const group = others.map(({ key }) => key).sort().join('\n');
    if (others.length > 0 && !groups.has(group)) groups.set(group, { gameId: id, others, finishedAt });
    if (groups.size === 3) break;
  }
  return [...groups.values()];
}
