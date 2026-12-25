/** Shapes shared by the server and the phones. */

import type { Game, Live, Room } from './game.ts';
import type { Person } from './people.ts';

export const CODE_LENGTH = 5;
export const CODE_PATTERN = /^[1-9]\d{4}$/;

export interface Me extends Person {
  id: string;
}

/** A table on the start page: one you sit at, or one somebody invited you back to. */
export interface TableCard {
  code: string;
  invited: boolean;
  hosting: boolean;
  hostName: string | null;
  status: 'lobby' | Game['status'];
  round: number;
  leader: string | null;
  people: Person[];
}

export interface Snapshot {
  room: Room;
  live: Live;
}
