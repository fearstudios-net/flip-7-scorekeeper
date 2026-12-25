import { useMemo } from 'preact/hooks';
import type { Seat } from '../../shared/game.ts';
import type { Person } from '../../shared/people.ts';
import { randomPerson } from '../lib/session.ts';
import { PersonForm } from '../ui/person-form.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { useTable } from './context.ts';

const newSeatId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(20)), (byte) => (byte % 36).toString(36)).join('');

/** Adds somebody without a phone, or changes them. */
export function GuestSheet({ seat, onClose }: { seat?: Seat | undefined; onClose: () => void }) {
  const { link, room } = useTable();
  const taken = room.seats.filter((other) => !other.gone && other.id !== seat?.id).map(({ color }) => color);
  const start = useMemo<Person>(() => {
    if (seat) return seat;
    const person = randomPerson();
    while (taken.length < 12 && taken.includes(person.color)) person.color = randomPerson().color;
    return person;
  }, []);
  const seatId = useMemo(newSeatId, []);

  return (
    <Sheet title={seat ? `Change ${seat.name}` : 'Add someone without a phone'} class="has-form" onClose={onClose}>
      {!seat && <p class="muted sheet-intro">You enter their cards for them. They can still join on a phone later.</p>}
      <PersonForm
        start={start}
        taken={taken}
        nameLabel="Their name"
        submit={seat ? 'Save' : 'Add to the game'}
        onSubmit={async ({ name, avatar, color }) => {
          const person = { name, avatar, color };
          const done = await link.act(seat ? { type: 'edit-guest', seatId: seat.id, person } : { type: 'add-guest', seatId, person });
          if (done) onClose();
        }}
      />
    </Sheet>
  );
}
