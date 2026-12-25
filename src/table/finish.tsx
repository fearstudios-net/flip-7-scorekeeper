import { useState } from 'preact/hooks';
import { type Game, canScore, recordOf } from '../../shared/game.ts';
import { Confetti } from '../ui/confetti.tsx';
import { seatOf, useTable } from './context.ts';
import { HandSheet, HandView } from './hand-sheet.tsx';
import { TableHeader } from './header.tsx';
import { Race } from './race.tsx';
import { Awards, ShareResult, Winners } from './result.tsx';
import { ScoreSheet } from './score-sheet.tsx';

/** The end of a game: who won, how it went, and another one. */
export function Finish({ game, celebrate }: { game: Game; celebrate: boolean }) {
  const { link, room, me, mySeat, isHost, hostSeat, hostAway } = useTable();
  const [entering, setEntering] = useState<{ seatId: string; round: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const record = recordOf(room, game);
  const hand = entering && game.rounds[entering.round]?.[entering.seatId];
  const seat = entering && seatOf(room, entering.seatId);

  const go = async (type: 'again' | 'lobby' | 'resume') => {
    setBusy(true);
    await link.act({ type, gameId: game.id });
    setBusy(false);
  };

  return (
    <div class="table-page finish">
      {celebrate && <Confetti />}
      <TableHeader title={`Game ${game.number}`} />
      <Winners record={record} animate={celebrate} />
      <div class="finish-columns">
        <div>
          <Race game={game} people={record.people} winners={game.winners} mine={new Set(mySeat ? [mySeat.id] : [])} />
          <Awards record={record} />
          <div class="finish-share">
            <ShareResult record={record} />
          </div>
        </div>
        <section aria-label="Score sheet">
          <ScoreSheet
            game={game}
            people={record.people}
            winners={game.winners}
            mine={mySeat?.id}
            onCell={(seatId, round) => setEntering({ seatId, round })}
            canFill={(seatId) => canScore(room, seatOf(room, seatId), me)}
          />
          <p class="muted sheet-hint">Wrong score? Tap it to fix it. The winner updates by itself.</p>
        </section>
      </div>

      <div class="dock">
        {isHost ? (
          <div class="dock-buttons">
            <button type="button" class="button is-quiet" disabled={busy} onClick={() => go(game.endedEarly ? 'resume' : 'lobby')}>
              {game.endedEarly ? 'Keep playing' : 'Change setup'}
            </button>
            <button type="button" class="button" disabled={busy} onClick={() => go('again')}>
              Play again
            </button>
          </div>
        ) : hostAway && mySeat ? (
          <>
            <p class="dock-note">{hostSeat?.name ?? 'The host'} stepped away.</p>
            <button type="button" class="button is-quiet" onClick={() => void link.act({ type: 'take-host' })}>
              Host instead
            </button>
          </>
        ) : (
          <p class="dock-note is-waiting">Waiting for {hostSeat?.name ?? 'the host'} to start the next game</p>
        )}
      </div>

      {entering && seat && canScore(room, seat, me) && <HandSheet seat={seat} game={game} round={entering.round} onClose={() => setEntering(null)} />}
      {entering && seat && hand && !canScore(room, seat, me) && (
        <HandView seat={seat} hand={hand} game={game} round={entering.round} onClose={() => setEntering(null)} />
      )}
    </div>
  );
}
