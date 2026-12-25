/** What finished games add up to: results, records and how players compare. */

import { type Mode, isFlip7 } from './cards.ts';
import { type GameRecord, roundScore, standings } from './game.ts';
import type { Person } from './people.ts';

/** One player's result in one game. */
export interface Result extends Person {
  seatId: string;
  /** Who this is across games: a profile, or a name for somebody without a phone. */
  key: string;
  total: number;
  place: number;
  won: boolean;
  rounds: number;
  busts: number;
  flip7s: number;
  freezes: number;
  bestRound: number;
}

/** A finished game, small enough to send hundreds at a time. */
export interface GameSummary {
  id: string;
  finishedAt: number;
  mode: Mode;
  brutal: boolean;
  target: number;
  rounds: number;
  /** Best first. */
  results: Result[];
}

export const personKey = (person: { name: string; profileId: string | null }): string =>
  person.profileId ?? `guest:${person.name.toLowerCase()}`;

export function summarize(record: GameRecord): GameSummary {
  const results = standings(record).map(({ seatId, total, place }): Result => {
    const { name, avatar, color, profileId } = record.people[seatId]!;
    const played = record.rounds.filter((round) => round[seatId]);
    const hands = played.map((round) => round[seatId]!);
    return {
      seatId,
      key: personKey({ name, profileId }),
      name,
      avatar,
      color,
      total,
      place,
      won: record.winners.includes(seatId),
      rounds: hands.length,
      busts: hands.filter(({ end }) => end === 'bust').length,
      flip7s: hands.filter(isFlip7).length,
      freezes: hands.filter(({ end }) => end === 'freeze').length,
      bestRound: Math.max(0, ...played.map((round) => roundScore(record, round, seatId))),
    };
  });
  return {
    id: record.id,
    finishedAt: record.finishedAt,
    mode: record.rules.mode,
    brutal: record.rules.brutal,
    target: record.rules.target,
    rounds: record.rounds.length,
    results,
  };
}

/** Everything one person did across a set of games. */
export interface Career extends Person {
  key: string;
  games: number;
  wins: number;
  rounds: number;
  points: number;
  busts: number;
  flip7s: number;
  bestRound: number;
  bestGame: number;
  lastPlayed: number;
}

/** Adds up games per person. Expects the latest game first, so names and faces are current. */
export function careers(games: readonly GameSummary[]): Career[] {
  const people = new Map<string, Career>();
  for (const game of games) {
    for (const result of game.results) {
      if (result.rounds === 0) continue;
      let career = people.get(result.key);
      if (!career) {
        const { key, name, avatar, color } = result;
        career = {
          key, name, avatar, color,
          games: 0, wins: 0, rounds: 0, points: 0, busts: 0, flip7s: 0, bestRound: 0, bestGame: 0, lastPlayed: game.finishedAt,
        };
        people.set(key, career);
      }
      career.games += 1;
      career.wins += result.won ? 1 : 0;
      career.rounds += result.rounds;
      career.points += result.total;
      career.busts += result.busts;
      career.flip7s += result.flip7s;
      career.bestRound = Math.max(career.bestRound, result.bestRound);
      career.bestGame = Math.max(career.bestGame, result.total);
    }
  }
  return [...people.values()];
}

export interface Rivalry {
  games: number;
  ahead: number;
  behind: number;
  level: number;
}

/** How often one player finished ahead of another in the games they shared. */
export function rivalry(games: readonly GameSummary[], key: string, other: string): Rivalry {
  const tally = { games: 0, ahead: 0, behind: 0, level: 0 };
  for (const { results } of games) {
    const a = results.find((result) => result.key === key);
    const b = results.find((result) => result.key === other);
    if (!a || !b) continue;
    tally.games += 1;
    if (a.place < b.place) tally.ahead += 1;
    else if (a.place > b.place) tally.behind += 1;
    else tally.level += 1;
  }
  return tally;
}

/** A best-ever, and the game it happened in. */
export interface Best {
  value: number;
  holder: Result;
  game: GameSummary;
}

const best = (
  games: readonly GameSummary[],
  measure: (result: Result, game: GameSummary) => number | null,
  prefer: 'most' | 'least' = 'most',
): Best | null => {
  let found: Best | null = null;
  for (const game of games) {
    for (const holder of game.results) {
      const value = measure(holder, game);
      if (value === null) continue;
      if (!found || (prefer === 'most' ? value > found.value : value < found.value)) found = { value, holder, game };
    }
  }
  return found;
};

/** The records across a set of games. Any of them is null until somebody sets it. */
export const records = (games: readonly GameSummary[]) => ({
  highestGame: best(games, ({ total, rounds }) => (rounds > 0 ? total : null)),
  bestRound: best(games, ({ bestRound }) => bestRound || null),
  mostFlip7s: best(games, ({ flip7s }) => flip7s || null),
  fastestWin: best(games, ({ won, total }, { rounds, target }) => (won && total >= target ? rounds : null), 'least'),
  mostBusts: best(games, ({ busts }) => busts || null),
  biggestWin: best(games, ({ won, total }, { results }) => {
    const runnerUp = results.find((result) => !result.won);
    return won && runnerUp && total > runnerUp.total ? total - runnerUp.total : null;
  }),
});

export interface Award {
  title: string;
  seatIds: string[];
  detail: string;
}

/** The moments worth reading out at the end of a game. */
export function awards(record: Pick<GameRecord, 'rules' | 'rounds' | 'players'>): Award[] {
  const seats = record.players.map(({ seatId }) => seatId);
  const count = (seatId: string, test: (round: GameRecord['rounds'][number]) => boolean) =>
    record.rounds.filter((round) => round[seatId] && test(round)).length;
  const top = (measure: (seatId: string) => number): { value: number; seatIds: string[] } => {
    const values = seats.map(measure);
    const value = Math.max(...values);
    return { value, seatIds: seats.filter((_, i) => values[i] === value) };
  };
  const list: Award[] = [];

  let big = { points: 0, seatId: '', round: 0 };
  record.rounds.forEach((round, i) => {
    for (const seatId of seats) {
      const points = round[seatId] ? roundScore(record, round, seatId) : 0;
      if (points > big.points) big = { points, seatId, round: i + 1 };
    }
  });
  if (big.points > 0) list.push({ title: 'Biggest round', seatIds: [big.seatId], detail: `${big.points} in round ${big.round}` });

  const sevens = top((seatId) => count(seatId, (round) => isFlip7(round[seatId]!)));
  if (sevens.value > 0 && sevens.seatIds.length < 3) {
    list.push({ title: 'Most Flip 7s', seatIds: sevens.seatIds, detail: sevens.value === 1 ? 'Once' : `${sevens.value} times` });
  }

  const busts = top((seatId) => count(seatId, (round) => round[seatId]!.end === 'bust'));
  if (busts.value > 1 && busts.seatIds.length < 3) {
    list.push({ title: 'Most busts', seatIds: busts.seatIds, detail: `${busts.value} of ${record.rounds.length} rounds` });
  }

  const steady = seats.filter((seatId) => record.rounds.every((round) => round[seatId] && round[seatId]!.end !== 'bust'));
  if (record.rounds.length >= 4 && steady.length > 0 && steady.length < 3 && steady.length < seats.length) {
    list.push({ title: 'Never busted', seatIds: steady, detail: `All ${record.rounds.length} rounds` });
  }
  return list;
}
