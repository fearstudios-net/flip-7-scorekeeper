import { useEffect, useState } from 'preact/hooks';
import type { GameRecord } from '../../shared/game.ts';
import { call, messageOf } from '../lib/api.ts';
import { follow, navigate } from '../lib/route.ts';
import { hostGame, session } from '../lib/session.ts';
import { day, listNames } from '../lib/words.ts';
import { HandView } from '../table/hand-sheet.tsx';
import { Race } from '../table/race.tsx';
import { Awards, ShareResult, Winners } from '../table/result.tsx';
import { ScoreSheet } from '../table/score-sheet.tsx';
import { Icon } from '../ui/icon.tsx';
import { Confirm } from '../ui/sheet.tsx';
import { toast } from '../ui/toast.tsx';
import { Shell } from './shell.tsx';

/** One finished game, the way it ended. */
export function GamePage({ id }: { id: string }) {
  const { profile } = session.use();
  const [record, setRecord] = useState<GameRecord | null>(null);
  const [problem, setProblem] = useState('');
  const [looking, setLooking] = useState<{ seatId: string; round: number } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<{ record: GameRecord }>('GET', `games/${id}`).then(
      ({ record }) => setRecord(record),
      (error) => setProblem(messageOf(error)),
    );
  }, [id]);

  const title = record ? `${listNames(record.winners.map((seatId) => record.people[seatId]!.name))} won` : 'Game';
  const mine = record?.players.find(({ seatId }) => record.people[seatId]!.profileId === profile?.id);
  const hand = record && looking && record.rounds[looking.round]?.[looking.seatId];

  return (
    <Shell tab="/history" title={`${title}, Flip 7 Scorekeeper`} class="game">
      <header class="page-head">
        <a class="round-button" href="/history" onClick={follow} aria-label="History">
          <Icon name="back" />
        </a>
        <p>{record && `${day(record.finishedAt)}, ${new Date(record.finishedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}</p>
      </header>
      {problem && <p class="muted">{problem}</p>}
      {record && (
        <>
          <Winners record={record} />
          <div class="finish-columns">
            <div>
              <Race game={record} people={record.people} winners={record.winners} mine={new Set(mine ? [mine.seatId] : [])} />
              <Awards record={record} />
            </div>
            <ScoreSheet game={record} people={record.people} winners={record.winners} mine={mine?.seatId} onCell={(seatId, round) => setLooking({ seatId, round })} />
          </div>
          <div class="game-actions">
            <ShareResult record={record} />
            {mine && record.players.length > 1 && (
              <button
                type="button"
                class="button is-quiet"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    navigate(`/${await hostGame({ reunite: id })}`);
                  } catch (error) {
                    toast(messageOf(error));
                    setBusy(false);
                  }
                }}
              >
                <Icon name="again" size={18} /> Same people again
              </button>
            )}
            {mine && (
              <button type="button" class="link" onClick={() => setRemoving(true)}>
                Remove from my history
              </button>
            )}
          </div>
          {looking && hand && (
            <HandView seat={record.people[looking.seatId]!} hand={hand} game={record} round={looking.round} onClose={() => setLooking(null)} />
          )}
          {removing && (
            <Confirm
              title="Remove this game?"
              confirm="Remove"
              danger
              onConfirm={async () => {
                try {
                  await call('DELETE', `games/${id}`);
                  navigate('/history', { replace: true });
                } catch (error) {
                  toast(messageOf(error));
                }
              }}
              onClose={() => setRemoving(false)}
            >
              It disappears from your history and your numbers. The others keep it.
            </Confirm>
          )}
        </>
      )}
    </Shell>
  );
}
