import type { Person } from '../../shared/people.ts';

/** A face on a disc in the player's color. */
export function Avatar({ person, size = 40, away = false, crown = false }: {
  person: Pick<Person, 'avatar' | 'color'>;
  size?: number;
  /** Their phone is not connected right now. */
  away?: boolean;
  crown?: boolean;
}) {
  return (
    <span class={`avatar of-${person.color} ${away ? 'is-away' : ''}`} style={{ '--size': `${size}px` }} aria-hidden="true">
      <span class="avatar-face">{person.avatar}</span>
      {crown && <span class="avatar-crown">👑</span>}
    </span>
  );
}

/** A few overlapping faces, for a group. */
export function Faces({ people, size = 30, max = 6 }: { people: readonly Pick<Person, 'avatar' | 'color'>[]; size?: number; max?: number }) {
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  return (
    <span class="faces" style={{ '--size': `${size}px` }}>
      {shown.map((person, i) => (
        <Avatar key={i} person={person} size={size} />
      ))}
      {people.length > shown.length && <span class="avatar faces-more">+{people.length - shown.length}</span>}
    </span>
  );
}
