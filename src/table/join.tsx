import { useMemo, useState } from 'preact/hooks';
import type { Me, Snapshot } from '../../shared/api.ts';
import type { Seat } from '../../shared/game.ts';
import type { Person } from '../../shared/people.ts';
import { call, messageOf } from '../lib/api.ts';
import { follow } from '../lib/route.ts';
import { randomPerson, session, setProfile } from '../lib/session.ts';
import { count, possessive } from '../lib/words.ts';
import { Avatar, Faces } from '../ui/avatar.tsx';
import { Icon } from '../ui/icon.tsx';
import { PersonForm } from '../ui/person-form.tsx';
import { toast } from '../ui/toast.tsx';
import { isAway, useTable } from './context.ts';

/** The door: say who you are, sit back down, or just watch. */
export function Join({ onWatch }: { onWatch: () => void }) {
  const { link, room, live, hostSeat } = useTable();
  const { profile } = session.use();
  const [editing, setEditing] = useState(false);
  const [returning, setReturning] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = useMemo<Person>(randomPerson, []);
  const seats = room.seats.filter((seat) => !seat.gone);
  // Somebody whose phone is not connected, or who never had one: that might be you.
  const free = seats.filter((seat) => seat.profileId === null || isAway(seat, live));
  const taken = seats.map(({ color }) => color);

  const sit = async (body: { person?: Person; seatId?: string }) => {
    setBusy(true);
    try {
      const { profile, ...snapshot } = await call<Snapshot & { profile: Me }>('POST', `rooms/${room.code}/join`, body);
      setProfile(profile);
      link.apply(snapshot);
      // The live line was opened by a stranger. Start it again so the others see who arrived.
      link.reconnect();
    } catch (error) {
      toast(messageOf(error));
      setBusy(false);
    }
  };

  const { game } = room;
  const state = !game
    ? 'Starting soon'
    : game.status === 'finished'
      ? 'Between games'
      : `Round ${game.rounds.length + (game.open ? 1 : 0)}`;

  return (
    <main class="page join">
      <header class="join-head">
        <div class="table-sign">
          <a href="/" onClick={follow} aria-label="Start page">
            <Icon name="back" size={24} />
          </a>
          <h1>{hostSeat ? `Join ${possessive(hostSeat.name)} game` : 'Join the game'}</h1>
        </div>
        <p class="join-state">
          <Faces people={seats} size={34} />
          <span>
            {count(seats.length, 'player')}, {state.toLowerCase()}
          </span>
        </p>
      </header>

      {returning ? (
        <section class="join-return">
          <h2>Which one is you?</h2>
          <ul class="seats">
            {free.map((seat: Seat) => (
              <li key={seat.id}>
                <button type="button" class="seat" disabled={busy} onClick={() => sit({ seatId: seat.id })}>
                  <Avatar person={seat} size={44} />
                  <span class="seat-name">{seat.name}</span>
                  <Icon name="forward" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" class="button is-quiet is-wide" onClick={() => setReturning(false)}>
            None of these
          </button>
        </section>
      ) : profile && !editing ? (
        <section class="join-known">
          <Avatar person={profile} size={96} />
          <p class="join-name">{profile.name}</p>
          <button type="button" class="button is-wide" disabled={busy} onClick={() => sit({})}>
            Join the game
          </button>
          <button type="button" class="link" onClick={() => setEditing(true)}>
            Use another name or face
          </button>
        </section>
      ) : (
        <PersonForm
          start={profile ?? start}
          submit="Join the game"
          onSubmit={async (person) => {
            if (profile) {
              try {
                const saved = await call<{ profile: Me }>('PUT', 'me', { person });
                setProfile(saved.profile);
              } catch (error) {
                return toast(messageOf(error));
              }
            }
            await sit({ person });
          }}
          taken={taken.length < 12 ? taken : []}
        />
      )}

      {!returning && (
        <div class="join-other">
          {free.length > 0 && (
            <button type="button" class="link" onClick={() => setReturning(true)}>
              I’m already in this game
            </button>
          )}
          <button type="button" class="link" onClick={onWatch}>
            Just watch
          </button>
        </div>
      )}
    </main>
  );
}
