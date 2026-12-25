/** Everything that is kept: profiles, tables and finished games, in one SQLite file. */

import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { type GameRecord, type Room, recordOf } from '../shared/game.ts';
import { type GameSummary, summarize } from '../shared/history.ts';
import type { Color, Person } from '../shared/people.ts';

export interface Profile extends Person {
  id: string;
}

const DAY = 24 * 60 * 60 * 1000;
/** A code stops working once nobody has touched the table for this long. */
export const CODE_LIFETIME = 7 * DAY;
const ROOM_LIFETIME = 90 * DAY;
const PROFILE_LIFETIME = 400 * DAY;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    avatar TEXT NOT NULL,
    color TEXT NOT NULL,
    seen_at INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE,
    rev INTEGER NOT NULL,
    touched_at INTEGER NOT NULL,
    doc TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS rooms_touched ON rooms (touched_at);
  CREATE TABLE IF NOT EXISTS room_profiles (
    room_id TEXT NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL,
    invited INTEGER NOT NULL,
    PRIMARY KEY (room_id, profile_id)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS room_profiles_profile ON room_profiles (profile_id);
  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    finished_at INTEGER NOT NULL,
    summary TEXT NOT NULL,
    doc TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS game_profiles (
    game_id TEXT NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL,
    PRIMARY KEY (game_id, profile_id)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS game_profiles_profile ON game_profiles (profile_id);
`;

const hash = (token: string): string => createHash('sha256').update(token).digest('hex');
export const newId = (): string => BigInt(`0x${randomBytes(12).toString('hex')}`).toString(36).padStart(19, '0');

export class Store {
  #db: DatabaseSync;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.#db = new DatabaseSync(path);
    this.#db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
    this.#db.exec(SCHEMA);
  }

  close(): void {
    this.#db.close();
  }

  #transaction<T>(work: () => T): T {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.#db.exec('COMMIT');
      return result;
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  // Profiles. A phone holds a secret token; only its hash is kept here.

  profileByToken(token: string): Profile | null {
    const row = this.#db.prepare('SELECT id, name, avatar, color FROM profiles WHERE token_hash = ?').get(hash(token));
    return row ? { id: String(row.id), name: String(row.name), avatar: String(row.avatar), color: String(row.color) as Color } : null;
  }

  createProfile(person: Person, now: number): { profile: Profile; token: string } {
    const token = randomBytes(32).toString('base64url');
    const profile = { id: newId(), name: person.name, avatar: person.avatar, color: person.color };
    this.#db
      .prepare('INSERT INTO profiles (id, token_hash, name, avatar, color, seen_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(profile.id, hash(token), profile.name, profile.avatar, profile.color, now);
    return { profile, token };
  }

  updateProfile(id: string, person: Person, now: number): void {
    this.#db
      .prepare('UPDATE profiles SET name = ?, avatar = ?, color = ?, seen_at = ? WHERE id = ?')
      .run(person.name, person.avatar, person.color, now, id);
  }

  sawProfile(id: string, now: number): void {
    this.#db.prepare('UPDATE profiles SET seen_at = ? WHERE id = ? AND seen_at < ?').run(now, id, now - DAY);
  }

  /** Forgets a phone. Finished games stay for the others who played them, under the name used at the time. */
  deleteProfile(id: string): void {
    this.#transaction(() => {
      this.#db.prepare('DELETE FROM game_profiles WHERE profile_id = ?').run(id);
      this.#db.prepare('DELETE FROM room_profiles WHERE profile_id = ?').run(id);
      this.#db.prepare('DELETE FROM profiles WHERE id = ?').run(id);
      this.#db.prepare('DELETE FROM games WHERE id NOT IN (SELECT game_id FROM game_profiles)').run();
    });
  }

  // Tables.

  codeTaken(code: string): boolean {
    return this.#db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(code) !== undefined;
  }

  roomByCode(code: string): Room | null {
    const row = this.#db.prepare('SELECT doc FROM rooms WHERE code = ?').get(code);
    return row ? (JSON.parse(String(row.doc)) as Room) : null;
  }

  createRoom(room: Room, invited: readonly string[]): void {
    this.#transaction(() => {
      this.#db
        .prepare('INSERT INTO rooms (id, code, rev, touched_at, doc) VALUES (?, ?, ?, ?, ?)')
        .run(room.id, room.code, room.rev, room.touchedAt, JSON.stringify(room));
      this.#listProfiles(room, invited);
    });
  }

  /** Stores the next version of a table. Returns false if somebody else got there first. */
  saveRoom(room: Room): boolean {
    return this.#transaction(() => {
      const { changes } = this.#db
        .prepare('UPDATE rooms SET rev = ?, touched_at = ?, doc = ? WHERE id = ? AND rev = ?')
        .run(room.rev, room.touchedAt, JSON.stringify(room), room.id, room.rev - 1);
      if (changes === 0) return false;
      this.#listProfiles(room, []);
      this.#keepResult(room);
      return true;
    });
  }

  #listProfiles(room: Room, invited: readonly string[]): void {
    const seated = new Set(room.seats.filter(({ gone }) => !gone).flatMap(({ profileId, also }) => (profileId ? [profileId, ...also] : also)));
    if (room.hostId) seated.add(room.hostId);
    const upsert = this.#db.prepare(
      'INSERT INTO room_profiles (room_id, profile_id, invited) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET invited = excluded.invited',
    );
    this.#db.prepare('DELETE FROM room_profiles WHERE room_id = ? AND invited = 0').run(room.id);
    for (const id of invited) if (!seated.has(id)) upsert.run(room.id, id, 1);
    for (const id of seated) upsert.run(room.id, id, 0);
  }

  /** Tables a phone sits at or was invited to, latest first. */
  roomsOf(profileId: string, now: number): { room: Room; invited: boolean }[] {
    return this.#db
      .prepare(
        `SELECT rooms.doc, room_profiles.invited FROM room_profiles JOIN rooms ON rooms.id = room_profiles.room_id
         WHERE room_profiles.profile_id = ? AND rooms.code IS NOT NULL AND rooms.touched_at > ?
         ORDER BY rooms.touched_at DESC LIMIT 10`,
      )
      .all(profileId, now - CODE_LIFETIME)
      .map((row) => ({ room: JSON.parse(String(row.doc)) as Room, invited: row.invited === 1 }));
  }

  declineInvite(profileId: string, code: string): void {
    this.#db
      .prepare('DELETE FROM room_profiles WHERE profile_id = ? AND invited = 1 AND room_id = (SELECT id FROM rooms WHERE code = ?)')
      .run(profileId, code);
  }

  // Finished games.

  /** Files a finished game, and takes it back out if a correction means it is not over after all. */
  #keepResult(room: Room): void {
    const { game } = room;
    if (!game) return;
    if (game.status !== 'finished') {
      this.#db.prepare('DELETE FROM games WHERE id = ?').run(game.id);
      return;
    }
    const record = recordOf(room, game);
    this.#db
      .prepare(
        `INSERT INTO games (id, finished_at, summary, doc) VALUES (?, ?, ?, ?)
         ON CONFLICT DO UPDATE SET finished_at = excluded.finished_at, summary = excluded.summary, doc = excluded.doc`,
      )
      .run(game.id, record.finishedAt, JSON.stringify(summarize(record)), JSON.stringify(record));
    const link = this.#db.prepare('INSERT INTO game_profiles (game_id, profile_id) VALUES (?, ?) ON CONFLICT DO NOTHING');
    const played = new Set(game.players.map(({ seatId }) => seatId));
    const profiles = room.seats.filter(({ id }) => played.has(id)).flatMap(({ profileId, also }) => (profileId ? [profileId, ...also] : also));
    if (room.hostId) profiles.push(room.hostId);
    const known = this.#db.prepare('SELECT 1 FROM profiles WHERE id = ?');
    for (const id of new Set(profiles)) if (known.get(id)) link.run(game.id, id);
  }

  game(id: string): GameRecord | null {
    const row = this.#db.prepare('SELECT doc FROM games WHERE id = ?').get(id);
    return row ? (JSON.parse(String(row.doc)) as GameRecord) : null;
  }

  playedIn(profileId: string, gameId: string): boolean {
    return this.#db.prepare('SELECT 1 FROM game_profiles WHERE game_id = ? AND profile_id = ?').get(gameId, profileId) !== undefined;
  }

  history(profileId: string): GameSummary[] {
    return this.#db
      .prepare(
        `SELECT games.summary FROM game_profiles JOIN games ON games.id = game_profiles.game_id
         WHERE game_profiles.profile_id = ? ORDER BY games.finished_at DESC LIMIT 1000`,
      )
      .all(profileId)
      .map((row) => JSON.parse(String(row.summary)) as GameSummary);
  }

  /** Takes a game off one phone's history. It is deleted once nobody lists it any more. */
  hideGame(profileId: string, gameId: string): void {
    this.#transaction(() => {
      this.#db.prepare('DELETE FROM game_profiles WHERE game_id = ? AND profile_id = ?').run(gameId, profileId);
      this.#db.prepare('DELETE FROM games WHERE id = ? AND id NOT IN (SELECT game_id FROM game_profiles)').run(gameId);
    });
  }

  /** Frees old codes and drops what nobody has used for a long time. */
  tidy(now: number): void {
    this.#transaction(() => {
      this.#db.prepare('UPDATE rooms SET code = NULL WHERE code IS NOT NULL AND touched_at < ?').run(now - CODE_LIFETIME);
      this.#db.prepare('DELETE FROM rooms WHERE touched_at < ?').run(now - ROOM_LIFETIME);
      this.#db
        .prepare('DELETE FROM profiles WHERE seen_at < ? AND id NOT IN (SELECT profile_id FROM game_profiles)')
        .run(now - PROFILE_LIFETIME);
    });
  }
}
