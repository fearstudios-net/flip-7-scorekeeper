/** Who this phone belongs to, and the tables it can go back to. */

import type { Me, TableCard } from '../../shared/api.ts';
import type { GameSummary } from '../../shared/history.ts';
import { type Person, AVATARS, COLORS } from '../../shared/people.ts';
import { call } from './api.ts';
import { createStore } from './store.ts';

interface Session {
  loaded: boolean;
  /** The last attempt to load failed. */
  failed: boolean;
  profile: Me | null;
  tables: TableCard[];
}

export const session = createStore<Session>({ loaded: false, failed: false, profile: null, tables: [] });

/** Counts changes made from this phone, so an answer that was already on its way cannot undo one. */
let changes = 0;

export async function refreshSession(): Promise<void> {
  const before = changes;
  try {
    const { profile, tables } = await call<{ profile: Me | null; tables: TableCard[] }>('GET', 'me');
    if (before === changes) session.set({ loaded: true, failed: false, profile, tables });
  } catch {
    session.update((current) => ({ ...current, failed: true }));
  }
}

export function setProfile(profile: Me): void {
  changes += 1;
  session.update((current) => ({ ...current, loaded: true, profile }));
}

export async function saveProfile(person: Person): Promise<void> {
  const { profile } = await call<{ profile: Me }>('PUT', 'me', { person });
  setProfile(profile);
}

/** Makes this phone a stranger again. */
export async function forgetPhone(): Promise<void> {
  await call('DELETE', 'me');
  changes += 1;
  session.set({ loaded: true, failed: false, profile: null, tables: [] });
  history.set({ games: null, failed: false });
}

/** Sets a new table, on its own or for the people from an earlier game. Returns its code. */
export async function hostGame(options: { person?: Person; reunite?: string } = {}): Promise<string> {
  const { code, profile } = await call<{ code: string; profile: Me }>('POST', 'rooms', options);
  setProfile(profile);
  return code;
}

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** A face and color to start from, so a newcomer only has to type a name. */
export const randomPerson = (): Person => ({ name: '', avatar: pick(AVATARS), color: pick(COLORS) });

/** Finished games, kept between visits to the history and players pages. */
export const history = createStore<{ games: GameSummary[] | null; failed: boolean }>({ games: null, failed: false });

export async function refreshHistory(): Promise<void> {
  try {
    const { games } = await call<{ games: GameSummary[] }>('GET', 'history');
    history.set({ games, failed: false });
  } catch {
    history.update((current) => ({ ...current, failed: true }));
  }
}
