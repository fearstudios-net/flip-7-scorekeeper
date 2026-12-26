/**
 * The live connection to a table. Phones lose it all the time (locked screens, dead spots, a switch
 * from Wi-Fi to mobile data), so everything here assumes it will drop and quietly picks it up again.
 */

import { useEffect, useMemo } from 'preact/hooks';
import type { Snapshot } from '../../shared/api.ts';
import type { Hand } from '../../shared/cards.ts';
import type { Live } from '../../shared/game.ts';
import { ApiError, call, messageOf } from './api.ts';
import { createStore } from './store.ts';
import { toast } from '../ui/toast.tsx';

interface RoomState {
  phase: 'loading' | 'ready' | 'missing';
  /** Why there is no table, when phase is "missing". */
  problem: string;
  snapshot: Snapshot | null;
  connected: boolean;
}

/** The server pings every 15 seconds. Two missed pings mean the line is dead, whatever the browser says. */
const SILENCE_MS = 35_000;
/** Short drops are not worth mentioning. */
const MENTION_AFTER_MS = 2500;
const DRAFT_EVERY_MS = 220;
const RETRY_AFTER_MS = [400, 1000, 2000, 4000];

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** The version of the app this page was loaded with. A different one means the server was updated. */
let build: string | null = null;
export const outdated = createStore(false);

export class RoomLink {
  readonly state = createStore<RoomState>({ phase: 'loading', problem: '', snapshot: null, connected: true });
  readonly code: string;
  #source: EventSource | null = null;
  #heardAt = 0;
  #failures = 0;
  #closed = false;
  #retry = 0;
  #mention = 0;
  #watchdog = 0;
  #drafts = new Map<string, { gameId: string; round: number; hand: Hand | null }>();
  #draftTimer = 0;

  constructor(code: string) {
    this.code = code;
  }

  open(): void {
    this.#closed = false;
    document.addEventListener('visibilitychange', this.#wake);
    window.addEventListener('pageshow', this.#wake);
    window.addEventListener('online', this.#wake);
    this.#watchdog = window.setInterval(() => {
      if (this.#source && Date.now() - this.#heardAt > SILENCE_MS) this.#lost();
    }, 5000);
    void this.#connect();
  }

  close(): void {
    this.#closed = true;
    document.removeEventListener('visibilitychange', this.#wake);
    window.removeEventListener('pageshow', this.#wake);
    window.removeEventListener('online', this.#wake);
    clearInterval(this.#watchdog);
    clearTimeout(this.#retry);
    clearTimeout(this.#mention);
    clearTimeout(this.#draftTimer);
    this.#source?.close();
    this.#source = null;
  }

  /** Starts over, for example so the server learns who is on this phone after they joined. */
  reconnect(): void {
    this.#source?.close();
    this.#source = null;
    clearTimeout(this.#retry);
    if (!this.#closed) void this.#connect();
  }

  #wake = (): void => {
    if (document.visibilityState !== 'visible' || this.#closed) return;
    // Coming back from a locked screen, the old line often looks open but is not.
    if (!this.#source || this.#source.readyState !== EventSource.OPEN || Date.now() - this.#heardAt > 3000) {
      this.#failures = 0;
      this.reconnect();
    }
  };

  async #connect(): Promise<void> {
    // An event stream cannot say why it was refused, so ask first whether the table is there.
    try {
      this.apply(await call<Snapshot>('GET', `rooms/${this.code}`));
    } catch (error) {
      if (this.#closed) return;
      if (error instanceof ApiError && !error.isPassing) {
        this.state.update((state) => (state.snapshot && error.status !== 404 ? state : { ...state, phase: 'missing', problem: error.message, snapshot: null }));
        return;
      }
      return this.#lost();
    }
    if (this.#closed || this.#source) return;

    const source = new EventSource(`/api/rooms/${this.code}/events`);
    this.#source = source;
    this.#heardAt = Date.now();
    const on = (event: string, handler: (data: any) => void) =>
      source.addEventListener(event, (message) => {
        if (source !== this.#source) return;
        this.#heardAt = Date.now();
        handler(JSON.parse((message as MessageEvent<string>).data));
      });
    on('hello', (data: { build: string }) => {
      this.#failures = 0;
      clearTimeout(this.#mention);
      this.#mention = 0;
      this.state.update((state) => (state.connected ? state : { ...state, connected: true }));
      build ??= data.build;
      if (data.build !== build) outdated.set(true);
    });
    on('room', (snapshot: Snapshot) => this.apply(snapshot));
    on('live', (live: Live) =>
      this.state.update((state) => (state.snapshot ? { ...state, snapshot: { ...state.snapshot, live } } : state)),
    );
    on('ping', () => {});
    source.onerror = () => {
      if (source === this.#source) this.#lost();
    };
  }

  #lost(): void {
    this.#source?.close();
    this.#source = null;
    if (this.#closed) return;
    this.#mention ||= window.setTimeout(() => this.state.update((state) => ({ ...state, connected: false })), MENTION_AFTER_MS);
    clearTimeout(this.#retry);
    this.#retry = window.setTimeout(() => void this.#connect(), Math.min(5000, 400 * 2 ** this.#failures++));
  }

  /** Takes in news about the table, unless something newer is already on screen. */
  apply(snapshot: Snapshot): void {
    this.state.update((state) => {
      const current = state.snapshot;
      if (current && current.room.id === snapshot.room.id && current.room.rev > snapshot.room.rev) return state;
      return { ...state, phase: 'ready', snapshot };
    });
  }

  /**
   * Sends a change and shows the result. Passing network trouble is retried, which is safe because
   * every action names the game and round it is for. Returns whether it went through.
   *
   * It gives up after a few seconds. With a signal it keeps trying until that is aborted.
   */
  async act(action: { type: string; [key: string]: unknown }, signal?: AbortSignal): Promise<boolean> {
    for (let attempt = 0; ; attempt++) {
      try {
        this.apply(await call<Snapshot>('POST', `rooms/${this.code}/act`, action));
        return true;
      } catch (error) {
        const delay = RETRY_AFTER_MS[attempt] ?? (signal && RETRY_AFTER_MS.at(-1));
        if (error instanceof ApiError && error.isPassing && delay !== undefined && !this.#closed) {
          await wait(delay);
          if (signal?.aborted) return false;
          continue;
        }
        toast(messageOf(error));
        if (error instanceof ApiError && error.status === 409) this.reconnect();
        return false;
      }
    }
  }

  /** Shows the others which cards are being tapped. Nothing depends on it, so failures are ignored. */
  draft(seatId: string, draft: { gameId: string; round: number; hand: Hand | null }): void {
    this.#drafts.set(seatId, draft);
    this.#draftTimer ||= window.setTimeout(() => {
      this.#draftTimer = 0;
      for (const [id, latest] of this.#drafts) {
        call('POST', `rooms/${this.code}/draft`, { seatId: id, ...latest }).catch(() => {});
      }
      this.#drafts.clear();
    }, DRAFT_EVERY_MS);
  }
}

export function useRoom(code: string): RoomLink {
  const link = useMemo(() => new RoomLink(code), [code]);
  useEffect(() => {
    link.open();
    return () => link.close();
  }, [link]);
  return link;
}
