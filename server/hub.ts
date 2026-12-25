/** Who is looking at which table right now, and what they are about to bank. Nothing here is stored. */

import type { Draft, Live, Room } from '../shared/game.ts';

export interface Listener {
  /** Null for somebody watching without having entered a name. */
  profileId: string | null;
  send: (event: string, data: string) => void;
  end: () => void;
}

interface Table {
  listeners: Set<Listener>;
  drafts: Map<string, Draft>;
  timer: NodeJS.Timeout | null;
}

/** Taps from everybody are gathered for this long, so a busy table sends one update and not twenty. */
const GATHER_MS = 80;

export class Hub {
  #tables = new Map<string, Table>();

  #table(roomId: string): Table {
    let table = this.#tables.get(roomId);
    if (!table) this.#tables.set(roomId, (table = { listeners: new Set(), drafts: new Map(), timer: null }));
    return table;
  }

  live(room: Room): Live {
    const table = this.#tables.get(room.id);
    if (!table) return { online: [], watching: 0, drafts: {} };
    const seated = new Set(room.seats.filter(({ gone }) => !gone).flatMap(({ profileId, also }) => (profileId ? [profileId, ...also] : also)));
    const online = new Set<string>();
    let watching = 0;
    for (const { profileId } of table.listeners) {
      if (profileId && (seated.has(profileId) || room.hostId === profileId)) online.add(profileId);
      else watching += 1;
    }
    return { online: [...online], watching, drafts: Object.fromEntries(table.drafts) };
  }

  isOnline(roomId: string, profileId: string): boolean {
    return [...(this.#tables.get(roomId)?.listeners ?? [])].some((listener) => listener.profileId === profileId);
  }

  /** Starts sending a table's updates to a phone. Returns the function that stops it. */
  listen(room: Room, listener: Listener, reload: () => Room | null): () => void {
    const table = this.#table(room.id);
    table.listeners.add(listener);
    listener.send('room', JSON.stringify({ room, live: this.live(room) }));
    this.#sendLiveSoon(room.id, reload);
    return () => {
      if (!table.listeners.delete(listener)) return;
      if (table.listeners.size > 0) this.#sendLiveSoon(room.id, reload);
      else if (table.drafts.size === 0) this.#forget(room.id);
    };
  }

  #forget(roomId: string): void {
    const table = this.#tables.get(roomId);
    if (table?.timer) clearTimeout(table.timer);
    this.#tables.delete(roomId);
  }

  /** Sends a changed table to everybody looking at it. */
  publish(room: Room): void {
    const table = this.#tables.get(room.id);
    if (!table) return;
    const { game } = room;
    for (const [seatId, draft] of table.drafts) {
      const current = game?.open && draft.gameId === game.id && draft.round === game.rounds.length && !game.open[seatId];
      if (!current) table.drafts.delete(seatId);
    }
    const data = JSON.stringify({ room, live: this.live(room) });
    for (const listener of table.listeners) listener.send('room', data);
  }

  draft(room: Room, seatId: string, draft: Draft | null, reload: () => Room | null): void {
    const { drafts } = this.#table(room.id);
    if (draft) drafts.set(seatId, draft);
    else drafts.delete(seatId);
    this.#sendLiveSoon(room.id, reload);
  }

  #sendLiveSoon(roomId: string, reload: () => Room | null): void {
    const table = this.#table(roomId);
    table.timer ??= setTimeout(() => {
      table.timer = null;
      const room = reload();
      if (!room) return;
      const data = JSON.stringify(this.live(room));
      for (const listener of table.listeners) listener.send('live', data);
    }, GATHER_MS);
  }

  /** Lets a phone reconnect under its new identity, or drops everybody when the server stops. */
  endAll(): void {
    for (const roomId of [...this.#tables.keys()]) {
      for (const listener of this.#tables.get(roomId)!.listeners) listener.end();
      this.#forget(roomId);
    }
  }
}
