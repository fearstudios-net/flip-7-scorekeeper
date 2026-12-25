/** A game in progress: who is in it, what they scored, and when it is over. */

import { type Hand, type Rules, FLIP_7_BONUS, isFlip7, scoreHand } from './cards.ts';
import type { Person } from './people.ts';

export interface Seat extends Person {
  id: string;
  /** The phone that plays this seat, or null for somebody without a phone. */
  profileId: string | null;
  /** Phones that played this seat earlier. They can still score it. */
  also: string[];
  /** Who added a seat without a phone, and so scores it. */
  addedBy: string | null;
  /** Left or was removed. Kept so the score sheet stays complete. */
  gone: boolean;
}

export interface Player {
  seatId: string;
  /** The first round this player is dealt into. Later than 0 for somebody who joined late. */
  from: number;
  active: boolean;
}

/** One round: the hand each seat ended with. A seat that is missing was not scored. */
export type Round = Record<string, Hand>;

export interface Game {
  id: string;
  /** 1 for the first game at this table, 2 for the next, and so on. */
  number: number;
  rules: Rules;
  startedAt: number;
  finishedAt: number | null;
  status: 'playing' | 'tied' | 'finished';
  players: Player[];
  /** Rounds that are over. */
  rounds: Round[];
  /** The round being played, or null once the game is tied or finished. */
  open: Round | null;
  winners: string[];
  /** The number of finished rounds at which a tie was sent to another round. */
  playOnAt: number | null;
  /** The players agreed to share a tie. */
  shared: boolean;
  /** Stopped by the host before anybody reached the target. */
  endedEarly: boolean;
}

export interface Room {
  id: string;
  code: string;
  /** Goes up by one with every change, so phones can tell old news from new. */
  rev: number;
  createdAt: number;
  touchedAt: number;
  /** The profile that runs the table. */
  hostId: string | null;
  rules: Rules;
  seats: Seat[];
  game: Game | null;
  /** How many games were started at this table. */
  games: number;
}

/** Cards somebody has tapped but not banked yet. */
export interface Draft {
  gameId: string;
  round: number;
  hand: Hand;
}

/** The part of a table that is only true right now, and is never stored. */
export interface Live {
  /** Profiles with the game open on a phone. */
  online: string[];
  /** Phones looking on without a seat. */
  watching: number;
  drafts: Record<string, Draft>;
}

export const DEFAULT_RULES: Rules = { mode: 'classic', brutal: false, target: 200 };
export const TARGETS = [100, 150, 200, 250, 300] as const;
export const MIN_TARGET = 20;
export const MAX_TARGET = 1000;
export const MAX_SEATS = 24;

export const owns = (seat: Seat, profileId: string | null): boolean =>
  profileId !== null && (seat.profileId === profileId || seat.also.includes(profileId));

/** Whether a phone may enter scores for a seat: its own, one it added, or any seat for the host. */
export const canScore = (room: Room, seat: Seat, profileId: string | null): boolean =>
  profileId !== null &&
  (owns(seat, profileId) || room.hostId === profileId || (seat.profileId === null && seat.addedBy === profileId));

/** What a round did to one seat's total, including 15 taken off by somebody's Brutal Flip 7. */
export function roundScore(game: Pick<Game, 'rules'>, round: Round, seatId: string): number {
  const own = round[seatId] ? scoreHand(round[seatId], game.rules) : 0;
  return own - strikesOn(round, seatId).length * FLIP_7_BONUS;
}

/** The seats that used a Flip 7 against this one in a round. */
export const strikesOn = (round: Round, seatId: string): string[] =>
  Object.keys(round).filter((id) => round[id]!.strike === seatId && isFlip7(round[id]!));

export const total = (game: Pick<Game, 'rules' | 'rounds'>, seatId: string): number =>
  game.rounds.reduce((sum, round) => sum + roundScore(game, round, seatId), 0);

export interface Standing {
  seatId: string;
  total: number;
  /** 1 for the lead. Equal totals share a place. */
  place: number;
}

/** Highest total first. Equal totals keep their seating order. */
export function standings(game: Pick<Game, 'rules' | 'rounds' | 'players'>): Standing[] {
  const rows = game.players
    .map(({ seatId }) => ({ seatId, total: total(game, seatId), place: 0 }))
    .sort((a, b) => b.total - a.total);
  rows.forEach((row, i) => {
    row.place = i > 0 && rows[i - 1]!.total === row.total ? rows[i - 1]!.place : i + 1;
  });
  return rows;
}

/** Players the open round is still waiting for. */
export const waitingFor = (game: Game): string[] =>
  game.open === null
    ? []
    : game.players
        .filter((player) => player.active && player.from <= game.rounds.length && !game.open![player.seatId])
        .map((player) => player.seatId);

/**
 * Brings a game up to date after any change: closes the round once everybody is in, finds the
 * winner, opens the next round, or reopens a finished game whose winning score was corrected.
 */
export function settle(game: Game, now: number, closeRound = false): void {
  if (game.open && Object.keys(game.open).length > 0 && (closeRound || waitingFor(game).length === 0)) {
    game.rounds.push(game.open);
    game.open = null;
  }
  // Partway through a round nothing is decided. The rest of the table still gets to finish it.
  if (game.open && Object.keys(game.open).length > 0 && !game.endedEarly) return;

  const table = standings(game);
  const best = table[0]?.total ?? 0;
  const leaders = table.filter((row) => row.total === best).map((row) => row.seatId);
  const over = game.rounds.length > 0 && (best >= game.rules.target || game.endedEarly);
  const tied = leaders.length > 1 && !game.shared && !game.endedEarly;

  if (over && tied && game.playOnAt !== game.rounds.length) {
    game.status = 'tied';
  } else if (over && !tied) {
    game.status = 'finished';
  } else {
    game.status = 'playing';
  }

  if (game.status === 'playing') {
    game.open ??= {};
    game.winners = [];
    game.finishedAt = null;
  } else {
    game.open = null;
    game.winners = leaders;
    game.finishedAt = game.status === 'finished' ? (game.finishedAt ?? now) : null;
  }
}

/** A finished game as it is kept in the history, with everybody's name and face as they were. */
export interface GameRecord {
  id: string;
  number: number;
  rules: Rules;
  startedAt: number;
  finishedAt: number;
  endedEarly: boolean;
  people: Record<string, Person & { profileId: string | null }>;
  players: Player[];
  rounds: Round[];
  winners: string[];
}

export function recordOf(room: Room, game: Game): GameRecord {
  const people: GameRecord['people'] = {};
  for (const { seatId } of game.players) {
    const seat = room.seats.find(({ id }) => id === seatId)!;
    people[seatId] = { name: seat.name, avatar: seat.avatar, color: seat.color, profileId: seat.profileId };
  }
  const { id, number, rules, startedAt, finishedAt, endedEarly, players, rounds, winners } = game;
  return { id, number, rules, startedAt, finishedAt: finishedAt!, endedEarly, people, players, rounds, winners };
}
