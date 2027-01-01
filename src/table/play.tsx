import { useEffect, useState } from 'preact/hooks';
import { type Hand, isFlip7, scoreHand } from '../../shared/cards.ts';
import { type Game, type Round, canScore, waitingFor } from '../../shared/game.ts';
import { usePrevious } from '../lib/motion.ts';
import { listNames, score } from '../lib/words.ts';
import { modeName } from '../ui/cards.tsx';
import { Confetti } from '../ui/confetti.tsx';
import { Icon } from '../ui/icon.tsx';
import { Confirm } from '../ui/sheet.tsx';
import { Sign } from '../ui/sign.tsx';
import { handsNow, isAway, mySeats, seatOf, useTable } from './context.ts';
import { HandSheet, HandView } from './hand-sheet.tsx';
import { TableHeader } from './header.tsx';
import { PlayerSheet } from './player-sheet.tsx';
import { Race } from './race.tsx';
import { ScoreSheet } from './score-sheet.tsx';

/** The game itself. */
export function Play({ game }: { game: Game }) {
  const table = useTable();
  const { room, live, me, mySeat } = table;
  const [view, setView] = useState<'race' | 'sheet'>('race');
  const [entering, setEntering] = useState<{ seatId: string; round: number } | null>(null);
  const [looking, setLooking] = useState<string | null>(null);

  const round = game.rounds.length;
  const { hands, banked } = handsNow(game, live);
  const people = Object.fromEntries(room.seats.map((seat) => [seat.id, seat]));
  const helped = mySeats(table);
  const waiting = waitingFor(game);
  const away = new Set(room.seats.filter((seat) => isAway(seat, live)).map(({ id }) => id));

  const openCell = (seatId: string, index: number) => setEntering({ seatId, round: index });
  const enteringSeat = entering && room.seats.find(({ id }) => id === entering.seatId);
  const enteringHand = entering && (game.rounds[entering.round] ?? (entering.round === round ? game.open : null))?.[entering.seatId];

  return (
    <div class="table-page play">
      <TableHeader
        title={game.status === 'tied' ? 'It’s a tie' : `Round ${round + 1}`}
        detail={`${game.rules.mode === 'classic' ? '' : `${modeName(game.rules)}, `}race to ${game.rules.target}`.replace(/^./, (letter) => letter.toUpperCase())}
      />

      <div class="options view-switch" role="group" aria-label="View">
        <button type="button" aria-pressed={view === 'race'} onClick={() => setView('race')}>
          Race
        </button>
        <button type="button" aria-pressed={view === 'sheet'} onClick={() => setView('sheet')}>
          Score sheet
        </button>
      </div>

      <div class={`play-columns shows-${view}`}>
        <section class="play-race" aria-label="Standings">
          <Race
            game={game}
            people={people}
            hands={hands}
            banked={banked}
            waiting={waiting}
            away={away}
            mine={new Set(mySeat ? [mySeat.id] : [])}
            onPick={setLooking}
          />
        </section>
        <section class="play-sheet" aria-label="Score sheet">
          <ScoreSheet
            key={view}
            game={game}
            people={people}
            open={game.open}
            onCell={openCell}
            canFill={(seatId) => canScore(room, seatOf(room, seatId), me)}
          />
        </section>
      </div>

      <Dock game={game} waiting={waiting} hands={hands} helped={helped.map(({ id }) => id)} onEnter={(seatId) => setEntering({ seatId, round })} />
      <Flip7Moment game={game} />

      {looking && (
        <PlayerSheet
          seat={seatOf(room, looking)}
          onEnter={() => {
            setEntering({ seatId: looking, round });
            setLooking(null);
          }}
          onClose={() => setLooking(null)}
        />
      )}
      {entering && enteringSeat && canScore(room, enteringSeat, me) && (
        <HandSheet key={`${game.id}/${entering.seatId}/${entering.round}`} seat={enteringSeat} game={game} round={entering.round} onClose={() => setEntering(null)} />
      )}
      {entering && enteringSeat && enteringHand && !canScore(room, enteringSeat, me) && (
        <HandView seat={enteringSeat} hand={enteringHand} game={game} round={entering.round} onClose={() => setEntering(null)} />
      )}
    </div>
  );
}

interface DockProps {
  game: Game;
  waiting: string[];
  hands: Record<string, Hand>;
  /** Seats this phone enters cards for. */
  helped: string[];
  onEnter: (seatId: string) => void;
}

/** The next thing to do, always in reach of a thumb. */
function Dock({ game, waiting, hands, helped, onEnter }: DockProps) {
  const { link, room, isHost, mySeat, hostSeat, hostAway } = useTable();
  const [closing, setClosing] = useState(false);
  const name = (seatId: string) => seatOf(room, seatId).name;
  const round = game.rounds.length;

  if (game.status === 'tied') {
    const names = listNames(game.winners.map(name));
    return (
      <div class="dock is-tall">
        <p class="dock-note">
          <strong>{names}</strong> are level.{isHost && ' The rulebook has no tie-breaker, so it’s your call.'}
        </p>
        {isHost ? (
          <div class="dock-buttons">
            <button type="button" class="button is-quiet" onClick={() => void link.act({ type: 'tie', gameId: game.id, choice: 'share' })}>
              Share the win
            </button>
            <button type="button" class="button" onClick={() => void link.act({ type: 'tie', gameId: game.id, choice: 'play-on' })}>
              One more round
            </button>
          </div>
        ) : hostAway && mySeat ? (
          <button type="button" class="button is-quiet" onClick={() => void link.act({ type: 'take-host' })}>
            Decide instead of {hostSeat?.name ?? 'the host'}
          </button>
        ) : (
          <p class="dock-note is-waiting">Waiting for {hostSeat?.name ?? 'the host'} to decide</p>
        )}
      </div>
    );
  }

  const next = helped.find((seatId) => waiting.includes(seatId));
  if (next) {
    const started = hands[next];
    const mine = next === mySeat?.id;
    let label = mine ? 'Enter my cards' : `Enter cards for ${name(next)}`;
    if (mine && started) label = started.end === 'bust' ? 'Bank my bust' : `Finish my cards, ${score(scoreHand(started, game.rules))} so far`;
    return (
      <div class="dock">
        <button type="button" class="button is-wide" onClick={() => onEnter(next)}>
          {label}
        </button>
      </div>
    );
  }

  const mine = mySeat && game.open?.[mySeat.id];
  const others = waiting.map(name);
  const mayClose = isHost && others.length > 0 && Object.keys(game.open ?? {}).length > 0;
  return (
    <div class={`dock ${mine && mayClose ? 'is-tall' : ''}`}>
      <p class="dock-note is-waiting">
        {mine && <strong>{mine.end === 'bust' ? 'You busted. ' : `You banked ${score(scoreHand(mine, game.rules))}. `}</strong>}
        {others.length > 0 ? `Waiting for ${listNames(others)}` : 'Waiting for the others'}
      </p>
      {(mine || mayClose) && (
        <div class="dock-buttons">
          {mine && (
            <button type="button" class="button is-quiet is-small" onClick={() => onEnter(mySeat.id)}>
              <Icon name="edit" size={16} /> Change
            </button>
          )}
          {mayClose && (
            <button type="button" class="button is-quiet is-small" onClick={() => setClosing(true)}>
              End the round
            </button>
          )}
        </div>
      )}
      {closing && (
        <Confirm
          title={`End round ${round + 1}?`}
          confirm="End the round"
          onConfirm={() => link.act({ type: 'close-round', gameId: game.id, round })}
          onClose={() => setClosing(false)}
        >
          {listNames(others)} {others.length === 1 ? 'has' : 'have'} not entered anything yet. You can still fill it in on the score sheet.
        </Confirm>
      )}
    </div>
  );
}

/** Somebody flipped seven: the whole table gets to see it. */
function Flip7Moment({ game }: { game: Game }) {
  const { room } = useTable();
  // Named by round number, so a hand keeps its name when its round closes and is not news twice.
  const flips = (round: Round | null | undefined, index: number) =>
    Object.keys(round ?? {}).filter((seatId) => isFlip7(round![seatId]!)).map((seatId) => `${index}/${seatId}`);
  const found = [...flips(game.rounds.at(-1), game.rounds.length - 1), ...flips(game.open, game.rounds.length)];
  const before = usePrevious(found);
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    const fresh = before && found.find((key) => !before.includes(key));
    if (fresh) setShown(fresh);
  }, [found.join()]);

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), 3200);
    return () => clearTimeout(timer);
  }, [shown]);

  if (!shown) return null;
  const seat = seatOf(room, shown.split('/')[1]!);
  return (
    <div class="flip7-moment" role="status">
      <Confetti pieces={70} />
      <p>
        <Sign band={seat.name} ribbon="flipped 7!" />
      </p>
    </div>
  );
}
