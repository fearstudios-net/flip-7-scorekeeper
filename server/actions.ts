/** Every change somebody can make to a table, and who is allowed to make it. */

import { type Hand, type Rules, readHand } from '../shared/cards.ts';
import {
  type Game, type Room, type Seat,
  MAX_SEATS, MAX_TARGET, MIN_TARGET, canScore, owns, settle,
} from '../shared/game.ts';
import { type Person, freeColor, freeName, readPerson } from '../shared/people.ts';

/** A request the table turns down. The message is shown to the player as it is. */
export class Refusal extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface Context {
  /** The profile behind the phone that asked. */
  profileId: string;
  now: number;
  newId: () => string;
  /** Whether a profile has the table open right now. */
  isOnline: (profileId: string) => boolean;
}

type Input = Record<string, unknown>;
type Change = (room: Room, input: Input, context: Context) => void;

const stale = () => new Refusal(409, 'stale', 'The game has moved on.');
const hostOnly = () => new Refusal(403, 'host-only', 'Only the host can do that.');
const badRequest = () => new Refusal(400, 'bad-request', 'That did not make sense to the server. Refresh and try again.');

function requireHost(room: Room, { profileId }: Context): void {
  if (room.hostId !== profileId) throw hostOnly();
}

/** The game an action was meant for. A phone that slept through the end must not touch the next one. */
function requireGame(room: Room, input: Input): Game {
  if (!room.game || room.game.id !== input.gameId) throw stale();
  return room.game;
}

function requireSeat(room: Room, seatId: unknown): Seat {
  const seat = room.seats.find(({ id }) => id === seatId);
  if (!seat) throw new Refusal(404, 'no-seat', 'That player is no longer in the game.');
  return seat;
}

/** Newcomers wait for the next round if somebody already banked in this one. */
const joinsAt = (game: Game): number =>
  game.rounds.length + (game.open && Object.keys(game.open).length > 0 ? 1 : 0);

const seated = (room: Room): Seat[] => room.seats.filter((seat) => !seat.gone);

/** Adds somebody to the table, with a name and lane color nobody else has. */
export function addSeat(room: Room, person: Person, seat: Pick<Seat, 'id' | 'profileId' | 'addedBy'>): void {
  const others = seated(room);
  if (others.length >= MAX_SEATS) throw new Refusal(409, 'full', `This table is full. It seats ${MAX_SEATS}.`);
  room.seats.push({
    ...seat,
    also: [],
    gone: false,
    name: freeName(person.name, others.map(({ name }) => name)),
    avatar: person.avatar,
    color: freeColor(person.color, others.map(({ color }) => color)),
  });
  if (room.game && room.game.status !== 'finished') {
    room.game.players.push({ seatId: seat.id, from: joinsAt(room.game), active: true });
  }
}

/** Sits a phone down: at its old seat, at a seat it says is its own, or at a new one. */
export function join(room: Room, person: Person | null, claim: unknown, context: Context): void {
  const { profileId, now, newId, isOnline } = context;
  const mine = room.seats.find((seat) => owns(seat, profileId));

  if (mine) {
    if (mine.gone) {
      mine.gone = false;
      const player = room.game?.players.find(({ seatId }) => seatId === mine.id);
      if (player && room.game) Object.assign(player, { active: true, from: Math.max(player.from, joinsAt(room.game)) });
    }
  } else if (claim !== undefined && claim !== null) {
    const seat = requireSeat(room, claim);
    if (seat.gone) throw new Refusal(404, 'no-seat', 'That player is no longer in the game.');
    if (seat.profileId && isOnline(seat.profileId)) {
      throw new Refusal(409, 'seat-in-use', `${seat.name} is playing from another phone right now.`);
    }
    if (seat.profileId) seat.also.push(seat.profileId);
    seat.profileId = profileId;
  } else {
    if (!person) throw new Refusal(400, 'no-name', 'Enter your name first.');
    addSeat(room, person, { id: newId(), profileId, addedBy: null });
  }

  room.hostId ??= profileId;
  if (room.game) settle(room.game, now);
}

/** Takes somebody out. Their scores stay on the sheet unless they never had any. */
function removeSeat(room: Room, seat: Seat, now: number): void {
  const { game } = room;
  const hasScores = game && [...game.rounds, game.open ?? {}].some((round) => round[seat.id]);
  if (game && hasScores) {
    seat.gone = true;
    const player = game.players.find(({ seatId }) => seatId === seat.id);
    if (player) player.active = false;
  } else {
    room.seats = room.seats.filter((other) => other !== seat);
    if (game) game.players = game.players.filter(({ seatId }) => seatId !== seat.id);
  }
  if (game) settle(game, now);
}

function startGame(room: Room, { now, newId }: Context): void {
  room.seats = seated(room);
  if (room.seats.length === 0) throw new Refusal(409, 'no-players', 'Add at least one player first.');
  room.games += 1;
  room.game = {
    id: newId(),
    number: room.games,
    rules: { ...room.rules },
    startedAt: now,
    finishedAt: null,
    status: 'playing',
    players: room.seats.map(({ id }) => ({ seatId: id, from: 0, active: true })),
    rounds: [],
    open: {},
    winners: [],
    playOnAt: null,
    shared: false,
    endedEarly: false,
  };
}

function readRules(input: Input, current: Rules): Rules {
  const { target = current.target, mode = current.mode, brutal = current.brutal } = input;
  if (mode !== 'classic' && mode !== 'vengeance') throw badRequest();
  if (typeof brutal !== 'boolean') throw badRequest();
  if (!Number.isInteger(target) || (target as number) < MIN_TARGET || (target as number) > MAX_TARGET) {
    throw new Refusal(400, 'bad-target', `Pick a target from ${MIN_TARGET} to ${MAX_TARGET}.`);
  }
  return { mode, brutal: mode === 'vengeance' && brutal, target: target as number };
}

function readStrike(game: Game, seat: Seat, hand: Hand): void {
  if (hand.strike === null) return;
  if (hand.strike === seat.id || !game.players.some(({ seatId }) => seatId === hand.strike)) throw badRequest();
}

const changes = {
  /** Target, deck and Brutal mode. Once a game is on, only the target can still move. */
  rules(room, input, context) {
    requireHost(room, context);
    const rules = readRules(input, room.rules);
    const { game } = room;
    if (game && game.status !== 'finished') {
      if (rules.mode !== game.rules.mode || rules.brutal !== game.rules.brutal) {
        throw new Refusal(409, 'game-on', 'The deck can only be changed between games.');
      }
      game.rules.target = rules.target;
      settle(game, context.now);
    }
    room.rules = rules;
  },

  /** Adds somebody without a phone. The phone picks the seat's id, so a repeat of the request is harmless. */
  'add-guest'(room, input, { profileId }) {
    const { seatId } = input;
    if (typeof seatId !== 'string' || !/^[a-z0-9]{10,30}$/.test(seatId)) throw badRequest();
    if (room.seats.some(({ id }) => id === seatId)) return;
    if (room.hostId !== profileId && !room.seats.some((seat) => owns(seat, profileId) && !seat.gone)) {
      throw new Refusal(403, 'not-in-game', 'Join the game first.');
    }
    const person = readPerson(input.person);
    if (!person) throw new Refusal(400, 'no-name', 'Enter a name first.');
    addSeat(room, person, { id: seatId, profileId: null, addedBy: profileId });
  },

  /** Name, face or color of somebody without a phone. */
  'edit-guest'(room, input, { profileId }) {
    const seat = requireSeat(room, input.seatId);
    if (seat.profileId !== null || !canScore(room, seat, profileId)) throw hostOnly();
    const person = readPerson(input.person);
    if (!person) throw new Refusal(400, 'no-name', 'Enter a name first.');
    dress(room, seat, person);
  },

  order(room, input, context) {
    requireHost(room, context);
    const wanted = input.seatIds;
    const current = seated(room);
    if (!Array.isArray(wanted) || wanted.length !== current.length || !current.every(({ id }) => wanted.includes(id))) throw stale();
    const rank = (id: string) => (wanted.includes(id) ? wanted.indexOf(id) : wanted.length);
    room.seats.sort((a, b) => rank(a.id) - rank(b.id));
    room.game?.players.sort((a, b) => rank(a.seatId) - rank(b.seatId));
  },

  remove(room, input, { profileId, now }) {
    const seat = requireSeat(room, input.seatId);
    const isTheirGuest = seat.profileId === null && seat.addedBy === profileId;
    if (room.hostId !== profileId && !isTheirGuest) throw hostOnly();
    if (!seat.gone) removeSeat(room, seat, now);
  },

  leave(room, _input, { profileId, now }) {
    for (const seat of room.seats.filter((seat) => owns(seat, profileId) && !seat.gone)) removeSeat(room, seat, now);
    if (room.hostId === profileId) room.hostId = seated(room).find((seat) => seat.profileId)?.profileId ?? null;
  },

  start(room, _input, context) {
    requireHost(room, context);
    if (room.game) throw stale();
    startGame(room, context);
  },

  /** Banks a hand, or corrects one from an earlier round. */
  hand(room, input, { profileId, now }) {
    const game = requireGame(room, input);
    const seat = requireSeat(room, input.seatId);
    if (!canScore(room, seat, profileId)) throw new Refusal(403, 'not-yours', `Only ${seat.name} or the host can enter that.`);
    const player = game.players.find(({ seatId }) => seatId === seat.id);
    if (!player) throw new Refusal(404, 'no-seat', 'That player is not in this game.');
    const hand = readHand(input.hand, game.rules);
    if (!hand) throw badRequest();
    readStrike(game, seat, hand);

    const { round } = input;
    if (!Number.isInteger(round) || (round as number) < 0) throw badRequest();
    const finished = game.rounds[round as number];
    if (finished) {
      const before = finished[seat.id];
      finished[seat.id] = before ? { ...hand, edited: true } : hand;
    } else if (round === game.rounds.length && game.open && player.active) {
      player.from = Math.min(player.from, game.rounds.length);
      game.open[seat.id] = hand;
    } else {
      throw stale();
    }
    settle(game, now);
  },

  /** Takes back a hand while the round is still open. */
  reopen(room, input, { profileId }) {
    const game = requireGame(room, input);
    const seat = requireSeat(room, input.seatId);
    if (!canScore(room, seat, profileId)) throw new Refusal(403, 'not-yours', `Only ${seat.name} or the host can change that.`);
    if (!game.open || input.round !== game.rounds.length) throw stale();
    delete game.open[seat.id];
  },

  /** Ends the round without the players who have not entered anything. */
  'close-round'(room, input, context) {
    requireHost(room, context);
    const game = requireGame(room, input);
    if (!game.open || input.round !== game.rounds.length) throw stale();
    if (Object.keys(game.open).length === 0) {
      throw new Refusal(409, 'empty-round', 'Nobody has entered a score for this round yet.');
    }
    settle(game, context.now, true);
  },

  tie(room, input, context) {
    requireHost(room, context);
    const game = requireGame(room, input);
    if (game.status !== 'tied') throw stale();
    if (input.choice === 'share') game.shared = true;
    else if (input.choice === 'play-on') game.playOnAt = game.rounds.length;
    else throw badRequest();
    settle(game, context.now);
  },

  /** Stops now, and the leader wins. A game without a finished round is simply called off. */
  'end-game'(room, input, context) {
    requireHost(room, context);
    const game = requireGame(room, input);
    if (game.status === 'finished') throw stale();
    if (game.rounds.length === 0) {
      room.game = null;
      room.games -= 1;
      room.seats = seated(room);
      return;
    }
    game.open = null;
    game.endedEarly = true;
    settle(game, context.now);
  },

  /** Undoes ending a game early. */
  resume(room, input, context) {
    requireHost(room, context);
    const game = requireGame(room, input);
    if (!game.endedEarly) throw stale();
    game.endedEarly = false;
    settle(game, context.now);
  },

  /** Same people, next game. */
  again(room, input, context) {
    requireHost(room, context);
    if (requireGame(room, input).status !== 'finished') throw stale();
    startGame(room, context);
  },

  /** Back to the lobby, to change the target, the deck or the players first. */
  lobby(room, input, context) {
    requireHost(room, context);
    if (requireGame(room, input).status !== 'finished') throw stale();
    room.game = null;
    room.seats = seated(room);
  },

  'make-host'(room, input, context) {
    requireHost(room, context);
    const seat = requireSeat(room, input.seatId);
    if (!seat.profileId || seat.gone) throw new Refusal(409, 'no-phone', `${seat.name} needs a phone in the game to host.`);
    room.hostId = seat.profileId;
  },

  /** Lets the table carry on when the host's phone is gone. */
  'take-host'(room, _input, { profileId, isOnline }) {
    if (!room.seats.some((seat) => owns(seat, profileId) && !seat.gone)) {
      throw new Refusal(403, 'not-in-game', 'Join the game first.');
    }
    if (room.hostId && room.hostId !== profileId && isOnline(room.hostId)) {
      throw new Refusal(409, 'host-here', 'The host is still here.');
    }
    room.hostId = profileId;
  },
} satisfies Record<string, Change>;

/** Gives a seat a new look, keeping names and colors distinct. */
export function dress(room: Room, seat: Seat, person: Person): void {
  const others = seated(room).filter((other) => other !== seat);
  seat.name = freeName(person.name, others.map(({ name }) => name));
  seat.avatar = person.avatar;
  seat.color = freeColor(person.color, others.map(({ color }) => color));
}

/** Applies one action and returns the table as it is afterwards. The room passed in is left alone. */
export function act(room: Room, input: unknown, context: Context): Room {
  const type = (input as Input | null)?.type;
  if (typeof type !== 'string' || !Object.hasOwn(changes, type)) throw badRequest();
  const next = structuredClone(room);
  changes[type as keyof typeof changes](next, input as Input, context);
  return next;
}
