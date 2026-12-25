import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { type Context, Refusal, act, addSeat, join } from '../../server/actions.ts';
import { type Hand, emptyHand } from '../../shared/cards.ts';
import { type Room, DEFAULT_RULES, standings, total, waitingFor } from '../../shared/game.ts';
import type { Color, Person } from '../../shared/people.ts';

let ids = 0;
let online: Set<string>;
const as = (profileId: string): Context => ({
  profileId,
  now: 1000 + ids,
  newId: () => `id${String(++ids).padStart(10, '0')}`,
  isOnline: (id) => online.has(id),
});
const person = (name: string, color: Color = 'coral'): Person => ({ name, avatar: '🦊', color });

/** A table hosted by "ann", with the others joined under their own names. */
function table(...names: string[]): Room {
  const room: Room = {
    id: 'r', code: '12345', rev: 1, createdAt: 0, touchedAt: 0, hostId: 'ann',
    rules: { ...DEFAULT_RULES }, seats: [], game: null, games: 0,
  };
  addSeat(room, person('Ann'), { id: 'seat-ann', profileId: 'ann', addedBy: null });
  for (const name of names) {
    join(room, person(name), null, as(name));
    room.seats.at(-1)!.id = `seat-${name}`;
  }
  return room;
}
const start = (room: Room) => act(room, { type: 'start' }, as('ann'));
const points = (typed: number): Hand => ({ ...emptyHand(), typed });
const bust: Hand = { ...emptyHand(), end: 'bust' };

const bank = (room: Room, who: string, hand: Hand, round = room.game!.rounds.length, by = who): Room =>
  act(room, { type: 'hand', gameId: room.game!.id, seatId: `seat-${who}`, round, hand }, as(by));
/** Plays one whole round, one score per player. */
const play = (room: Room, scores: Record<string, number>): Room =>
  Object.entries(scores).reduce((latest, [who, score]) => bank(latest, who, points(score), room.game!.rounds.length), room);
const host = (room: Room, type: string, extra: object = {}): Room =>
  act(room, { type, gameId: room.game?.id, ...extra }, as('ann'));
const refuses = (code: string, work: () => unknown) =>
  assert.throws(work, (error) => error instanceof Refusal && error.code === code, `expected "${code}"`);

beforeEach(() => {
  online = new Set(['ann', 'bob', 'cat']);
});

test('a round closes when the last player banks, and the next one opens', () => {
  let room = start(table('bob', 'cat'));
  room = bank(bank(room, 'ann', points(20)), 'bob', bust);
  assert.deepEqual(waitingFor(room.game!), ['seat-cat']);
  assert.equal(room.game!.rounds.length, 0);
  assert.equal(total(room.game!, 'seat-ann'), 0, 'nothing counts until the round is over');
  room = bank(room, 'cat', points(31));
  assert.equal(room.game!.rounds.length, 1);
  assert.deepEqual(room.game!.open, {});
  assert.deepEqual(standings(room.game!).map(({ seatId, total }) => [seatId, total]), [['seat-cat', 31], ['seat-ann', 20], ['seat-bob', 0]]);
});

test('the highest total wins, not the first to reach the target', () => {
  let room = start(table('bob'));
  room = play(room, { ann: 190, bob: 180 });
  room = bank(room, 'ann', points(15));
  assert.equal(room.game!.status, 'playing', 'the rest of the table still finishes the round');
  room = bank(room, 'bob', points(40));
  assert.equal(room.game!.status, 'finished');
  assert.deepEqual(room.game!.winners, ['seat-bob']);
  assert.equal(room.game!.open, null);
});

test('a tie at the top asks the host: play on', () => {
  let room = play(start(table('bob')), { ann: 200, bob: 200 });
  assert.equal(room.game!.status, 'tied');
  refuses('host-only', () => act(room, { type: 'tie', gameId: room.game!.id, choice: 'share' }, as('bob')));
  room = host(room, 'tie', { choice: 'play-on' });
  assert.equal(room.game!.status, 'playing');
  room = play(room, { ann: 5, bob: 5 });
  assert.equal(room.game!.status, 'tied', 'a second tie asks again');
  room = play(host(room, 'tie', { choice: 'play-on' }), { ann: 5, bob: 6 });
  assert.deepEqual(room.game!.winners, ['seat-bob']);
});

test('a tie at the top asks the host: share the win', () => {
  const room = host(play(start(table('bob', 'cat')), { ann: 200, bob: 200, cat: 10 }), 'tie', { choice: 'share' });
  assert.equal(room.game!.status, 'finished');
  assert.deepEqual(room.game!.winners, ['seat-ann', 'seat-bob']);
});

test('a tie below the target does not end anything', () => {
  assert.equal(play(start(table('bob')), { ann: 50, bob: 50 }).game!.status, 'playing');
});

test('correcting the winning score reopens the game, and correcting it back ends it again', () => {
  let room = play(start(table('bob')), { ann: 200, bob: 10 });
  assert.equal(room.game!.status, 'finished');
  room = bank(room, 'ann', points(20), 0);
  assert.equal(room.game!.status, 'playing');
  assert.deepEqual(room.game!.open, {});
  assert.equal(room.game!.finishedAt, null);
  assert.equal(room.game!.rounds[0]!['seat-ann']!.edited, true);
  room = bank(room, 'ann', points(200), 0);
  assert.equal(room.game!.status, 'finished');
});

test('a correction partway through a round waits for the round to finish', () => {
  let room = play(start(table('bob')), { ann: 50, bob: 10 });
  room = bank(room, 'bob', points(5));
  room = bank(room, 'ann', points(200), 0);
  assert.equal(room.game!.status, 'playing');
  room = bank(room, 'ann', points(0), 1);
  assert.equal(room.game!.status, 'finished');
});

test('players score themselves, the host scores anybody, nobody scores a neighbor', () => {
  const room = start(table('bob', 'cat'));
  refuses('not-yours', () => bank(room, 'cat', points(9), 0, 'bob'));
  refuses('not-yours', () => bank(room, 'cat', points(9), 0, 'stranger'));
  assert.ok(bank(room, 'cat', points(9), 0, 'ann').game!.open!['seat-cat']);
});

test('somebody without a phone is scored by whoever added them, and by the host', () => {
  let room = table('bob', 'cat');
  const add = { type: 'add-guest', seatId: 'grandma000000', person: person('Grandma') };
  room = act(room, add, as('bob'));
  assert.equal(act(room, add, as('bob')).seats.length, 4, 'sending it twice adds one person');
  room = start(room);
  const score = { type: 'hand', gameId: room.game!.id, seatId: 'grandma000000', round: 0, hand: points(12) };
  assert.ok(act(room, score, as('bob')));
  assert.ok(act(room, score, as('ann')));
  refuses('not-yours', () => act(room, score, as('cat')));
});

test('a latecomer waits for the next round once somebody has banked', () => {
  let room = play(start(table('bob')), { ann: 20, bob: 30 });
  const early = structuredClone(room);
  join(early, person('Dee'), null, as('dee'));
  assert.equal(early.game!.players.at(-1)!.from, 1, 'nobody has banked, so they are dealt in');

  room = bank(room, 'ann', points(5));
  join(room, person('Dee'), null, as('dee'));
  room.seats.at(-1)!.id = 'seat-dee';
  room.game!.players.at(-1)!.seatId = 'seat-dee';
  assert.equal(room.game!.players.at(-1)!.from, 2);
  room = bank(room, 'bob', points(5));
  assert.equal(room.game!.rounds.length, 2, 'the round does not wait for them');
  assert.deepEqual(waitingFor(room.game!), ['seat-ann', 'seat-bob', 'seat-dee']);
});

test('the host can end a round without somebody, who can fill it in later', () => {
  let room = start(table('bob', 'cat'));
  refuses('empty-round', () => host(room, 'close-round', { round: 0 }));
  room = bank(bank(room, 'ann', points(10)), 'bob', points(20));
  room = host(room, 'close-round', { round: 0 });
  assert.equal(room.game!.rounds.length, 1);
  assert.equal(room.game!.rounds[0]!['seat-cat'], undefined);
  refuses('stale', () => host(room, 'close-round', { round: 0 }));
  room = bank(room, 'cat', points(33), 0);
  assert.equal(total(room.game!, 'seat-cat'), 33);
  assert.equal(room.game!.rounds[0]!['seat-cat']!.edited, undefined, 'filling a gap is not a correction');
});

test('leaving keeps the scores, frees the round and passes the host on', () => {
  let room = play(start(table('bob', 'cat')), { ann: 10, bob: 20, cat: 30 });
  room = bank(bank(room, 'bob', points(1)), 'cat', points(1));
  room = act(room, { type: 'leave' }, as('ann'));
  assert.equal(room.hostId, 'bob');
  assert.equal(room.game!.rounds.length, 2, 'the round was only waiting for Ann');
  assert.equal(total(room.game!, 'seat-ann'), 10);
  join(room, null, null, as('ann'));
  assert.equal(room.seats.find(({ id }) => id === 'seat-ann')!.gone, false, 'they get their old seat back');
  assert.ok(waitingFor(room.game!).includes('seat-ann'));
});

test('somebody removed before scoring leaves no trace', () => {
  let room = start(table('bob', 'cat'));
  room = host(room, 'remove', { seatId: 'seat-cat' });
  assert.equal(room.seats.length, 2);
  assert.equal(room.game!.players.length, 2);
  refuses('host-only', () => act(room, { type: 'remove', seatId: 'seat-ann' }, as('bob')));
});

test('a seat can be taken over on a new phone only while the old one is away', () => {
  const room = start(table('bob', 'cat'));
  refuses('seat-in-use', () => join(structuredClone(room), null, 'seat-bob', as('new-phone')));
  online.delete('bob');
  join(room, null, 'seat-bob', as('new-phone'));
  const seat = room.seats.find(({ id }) => id === 'seat-bob')!;
  assert.equal(seat.profileId, 'new-phone');
  assert.deepEqual(seat.also, ['bob']);
  assert.ok(bank(room, 'bob', points(3), 0, 'new-phone'));
  assert.ok(bank(room, 'bob', points(3), 0, 'bob'), 'the old phone is not locked out');
});

test('somebody else can take over as host only while the host is away', () => {
  const room = start(table('bob'));
  refuses('host-here', () => act(room, { type: 'take-host' }, as('bob')));
  refuses('not-in-game', () => act(room, { type: 'take-host' }, as('stranger')));
  online.delete('ann');
  assert.equal(act(room, { type: 'take-host' }, as('bob')).hostId, 'bob');
});

test('a phone that slept through the end cannot touch the next game', () => {
  const old = play(start(table('bob')), { ann: 200, bob: 1 });
  const next = host(old, 'again');
  assert.equal(next.game!.number, 2);
  refuses('stale', () => act(next, { type: 'hand', gameId: old.game!.id, seatId: 'seat-bob', round: 0, hand: points(9) }, as('bob')));
  refuses('stale', () => act(next, { type: 'again', gameId: old.game!.id }, as('ann')));
});

test('stopping early gives it to the leader, and can be undone', () => {
  let room = play(start(table('bob')), { ann: 40, bob: 60 });
  room = bank(room, 'ann', points(100));
  room = host(room, 'end-game');
  assert.equal(room.game!.status, 'finished');
  assert.deepEqual(room.game!.winners, ['seat-bob'], 'the unfinished round does not count');
  room = host(room, 'resume');
  assert.equal(room.game!.status, 'playing');
  assert.equal(room.game!.rounds.length, 1);
});

test('calling off a game nobody finished a round of goes back to the lobby', () => {
  const room = host(start(table('bob')), 'end-game');
  assert.equal(room.game, null);
  assert.equal(room.games, 0);
});

test('the target can move during a game, the deck cannot', () => {
  let room = play(start(table('bob')), { ann: 120, bob: 60 });
  refuses('game-on', () => host(room, 'rules', { mode: 'vengeance' }));
  refuses('bad-target', () => host(room, 'rules', { target: 5 }));
  room = host(room, 'rules', { target: 100 });
  assert.deepEqual(room.game!.winners, ['seat-ann']);
});

test('a Brutal strike takes 15 off somebody else', () => {
  let room = table('bob');
  room = act(room, { type: 'rules', mode: 'vengeance', brutal: true }, as('ann'));
  room = start(room);
  const seven: Hand = { ...emptyHand(), cards: [1, 2, 3, 4, 5, 6, 7], strike: 'seat-bob' };
  refuses('bad-request', () => bank(room, 'ann', { ...seven, strike: 'seat-ann' }));
  room = bank(bank(room, 'ann', seven), 'bob', points(10));
  assert.equal(total(room.game!, 'seat-ann'), 28);
  assert.equal(total(room.game!, 'seat-bob'), -5);
});

test('two people with the same name and color are told apart', () => {
  const room = table();
  ['Sam', 'Sam', 'sam'].forEach((name, i) => join(room, person(name), null, as(`phone-${i}`)));
  assert.deepEqual(room.seats.map(({ name }) => name), ['Ann', 'Sam', 'Sam 2', 'sam 3']);
  assert.equal(new Set(room.seats.map(({ color }) => color)).size, 4);
});

test('unknown and inherited action names are refused', () => {
  const room = table();
  for (const type of ['nope', 'toString', '__proto__', 'constructor', undefined, 7]) {
    refuses('bad-request', () => act(room, { type }, as('ann')));
  }
});

test('an action never changes the table it was given', () => {
  const room = start(table('bob'));
  const before = JSON.stringify(room);
  bank(room, 'ann', points(9));
  refuses('not-yours', () => bank(room, 'ann', points(9), 0, 'bob'));
  assert.equal(JSON.stringify(room), before);
});
