import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Hand } from '../../shared/cards.ts';
import { type Game, type Live, type Room, type Seat, canScore, owns, waitingFor } from '../../shared/game.ts';
import type { RoomLink } from '../lib/room.ts';

/** Everything the views of a table need to know. */
export interface Table {
  link: RoomLink;
  room: Room;
  live: Live;
  /** This phone's profile, or null for somebody just watching. */
  me: string | null;
  mySeat: Seat | null;
  isHost: boolean;
  hostSeat: Seat | null;
  hostAway: boolean;
}

export const TableContext = createContext<Table | null>(null);
export const useTable = (): Table => useContext(TableContext)!;

export const seatOf = (room: Room, seatId: string): Seat => room.seats.find(({ id }) => id === seatId)!;

/** Whether a seat's phone is not connected. Seats without a phone are never away. */
export const isAway = (seat: Seat, live: Live): boolean =>
  seat.profileId !== null && ![seat.profileId, ...seat.also].some((id) => live.online.includes(id));

/** Seats this phone enters cards for: its own, then the people without a phone it looks after. */
export function mySeats({ room, me }: Pick<Table, 'room' | 'me'>): Seat[] {
  const present = room.seats.filter((seat) => !seat.gone);
  const mine = present.filter((seat) => owns(seat, me));
  const guests = present.filter((seat) => seat.profileId === null && canScore(room, seat, me));
  // The host stands in only for guests whose own helper is not at the table any more.
  const helped = guests.filter((seat) => seat.addedBy === me || !present.some((other) => owns(other, seat.addedBy)));
  return [...mine, ...helped];
}

/** What is on the table this round: banked hands, and the ones still being tapped in. */
export function handsNow(game: Game, live: Live): { hands: Record<string, Hand>; banked: Set<string> } {
  const banked = new Set(Object.keys(game.open ?? {}));
  const hands: Record<string, Hand> = {};
  const waiting = new Set(waitingFor(game));
  for (const [seatId, draft] of Object.entries(live.drafts)) {
    if (waiting.has(seatId) && draft.gameId === game.id && draft.round === game.rounds.length) hands[seatId] = draft.hand;
  }
  return { hands: { ...hands, ...game.open }, banked };
}
