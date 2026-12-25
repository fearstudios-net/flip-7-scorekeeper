import { useRef, useState } from 'preact/hooks';
import type { Mode } from '../../shared/cards.ts';
import type { Seat } from '../../shared/game.ts';
import { count } from '../lib/words.ts';
import { Avatar } from '../ui/avatar.tsx';
import { modeName } from '../ui/cards.tsx';
import { Icon } from '../ui/icon.tsx';
import { isAway, useTable } from './context.ts';
import { GuestSheet } from './guest-sheet.tsx';
import { TableHeader } from './header.tsx';
import { Invite } from './invite.tsx';
import { PlayerSheet } from './player-sheet.tsx';
import { TargetPicker } from './target-picker.tsx';

/** Before the game: people arrive, and the host picks the rules. */
export function Lobby() {
  const { link, room, mySeat, isHost, hostSeat, hostAway } = useTable();
  const [adding, setAdding] = useState(false);
  const [looking, setLooking] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const seats = room.seats.filter((seat) => !seat.gone);
  const { rules } = room;
  const looked = seats.find(({ id }) => id === looking);

  const setMode = (mode: Mode) => void link.act({ type: 'rules', mode, brutal: false });

  return (
    <div class="table-page lobby">
      <TableHeader title={isHost ? 'Your game' : hostSeat ? `${hostSeat.name}’s game` : 'Game'} detail={count(seats.length, 'player')} showCode={false} />

      <div class="lobby-columns">
        <section class="lobby-invite" aria-label="How to join">
          <Invite code={room.code} />
        </section>

        <section class="lobby-people">
          <h2>At the table</h2>
          <SeatList seats={seats} canMove={isHost && seats.length > 1} onPick={setLooking} />
          {(mySeat || isHost) && (
            <button type="button" class="add-row" onClick={() => setAdding(true)}>
              <span class="add-row-icon">
                <Icon name="plus" />
              </span>
              Add someone without a phone
            </button>
          )}
        </section>

        <section class="lobby-rules">
          {isHost ? (
            <>
              <h2>Race to</h2>
              <TargetPicker target={rules.target} onPick={(target) => void link.act({ type: 'rules', target })} />
              <h2>Deck</h2>
              <div class="options" role="group" aria-label="Deck">
                <button type="button" aria-pressed={rules.mode === 'classic'} onClick={() => setMode('classic')}>
                  Flip 7
                </button>
                <button type="button" aria-pressed={rules.mode === 'vengeance'} onClick={() => setMode('vengeance')}>
                  With a Vengeance
                </button>
              </div>
              {rules.mode === 'vengeance' && (
                <button type="button" class="switch-row" role="switch" aria-checked={rules.brutal} onClick={() => void link.act({ type: 'rules', brutal: !rules.brutal })}>
                  <span>
                    <strong>Brutal mode</strong>
                    <small>Scores can drop below zero, and a Flip 7 can take 15 points off someone else.</small>
                  </span>
                  <span class="switch" />
                </button>
              )}
            </>
          ) : (
            <p class="rules-line">
              <Icon name="flag" size={18} /> Race to {rules.target}
              <span>{rules.mode === 'classic' ? 'Classic deck' : `${modeName(rules)} deck`}</span>
            </p>
          )}
        </section>
      </div>

      <div class="dock">
        {isHost ? (
          <button
            type="button"
            class="button is-wide"
            disabled={starting || seats.length === 0}
            onClick={async () => {
              setStarting(true);
              await link.act({ type: 'start' });
              setStarting(false);
            }}
          >
            Start the game
          </button>
        ) : hostAway && mySeat ? (
          <>
            <p class="dock-note">{hostSeat?.name ?? 'The host'} stepped away.</p>
            <button type="button" class="button is-quiet" onClick={() => void link.act({ type: 'take-host' })}>
              Host instead
            </button>
          </>
        ) : (
          <p class="dock-note is-waiting">
            {mySeat ? 'You’re in. ' : ''}Waiting for {hostSeat?.name ?? 'the host'} to start
          </p>
        )}
      </div>

      {adding && <GuestSheet onClose={() => setAdding(false)} />}
      {looked && <PlayerSheet seat={looked} onClose={() => setLooking(null)} />}
    </div>
  );
}

/** Who is here, in seating order. The host can drag people into place. */
function SeatList({ seats, canMove, onPick }: { seats: Seat[]; canMove: boolean; onPick: (seatId: string) => void }) {
  const { link, live, room, mySeat } = useTable();
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ id: string; order: string[]; offset: number } | null>(null);
  const start = useRef({ y: 0, top: 0 });
  const order = drag?.order ?? seats.map(({ id }) => id);
  const byId = new Map(seats.map((seat) => [seat.id, seat]));

  const move = (ids: string[], id: string, to: number): string[] => {
    const rest = ids.filter((other) => other !== id);
    rest.splice(Math.max(0, Math.min(rest.length, to)), 0, id);
    return rest;
  };
  const save = (ids: string[]) => void link.act({ type: 'order', seatIds: ids });

  const grab = (event: PointerEvent, id: string) => {
    const row = (event.currentTarget as HTMLElement).closest('li')!;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    start.current = { y: event.clientY, top: row.offsetTop };
    setDrag({ id, order, offset: 0 });
  };
  const pull = (event: PointerEvent) => {
    if (!drag) return;
    const rows = [...list.current!.children] as HTMLElement[];
    const height = rows[0]!.offsetHeight;
    const top = start.current.top + event.clientY - start.current.y;
    const next = move(drag.order, drag.id, Math.round((top - rows[0]!.offsetTop) / height));
    const index = next.indexOf(drag.id);
    setDrag({ ...drag, order: next, offset: top - rows[0]!.offsetTop - index * height });
  };
  const drop = () => {
    if (drag && drag.order.join() !== seats.map(({ id }) => id).join()) save(drag.order);
    setDrag(null);
  };

  return (
    <ol class="seats" ref={list}>
      {order.map((id, i) => {
        const seat = byId.get(id);
        if (!seat) return null;
        const isHere = !isAway(seat, live);
        return (
          <li key={id} class={drag?.id === id ? 'is-dragged' : ''} style={drag?.id === id ? { transform: `translateY(${drag.offset}px)` } : undefined}>
            <button type="button" class="seat" onClick={() => onPick(id)}>
              <Avatar person={seat} size={44} away={!isHere} />
              <span class="seat-name">
                {seat.name}
                {seat.id === mySeat?.id && <small> (you)</small>}
              </span>
              <span class="seat-note">
                {seat.profileId === null ? 'No phone' : seat.profileId === room.hostId ? 'Host' : isHere ? '' : 'Away'}
              </span>
            </button>
            {canMove && (
              <button
                type="button"
                class="grip"
                aria-label={`Move ${seat.name}. Use the arrow keys.`}
                onPointerDown={(event) => grab(event, id)}
                onPointerMove={pull}
                onPointerUp={drop}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(event) => {
                  const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
                  if (!step) return;
                  event.preventDefault();
                  save(move(order, id, i + step));
                }}
              >
                <Icon name="grip" />
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
