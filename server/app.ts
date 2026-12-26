/** The web server: the app's pages, its small JSON API and the live updates. */

import { randomInt } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readHand } from '../shared/cards.ts';
import { type Draft, type Room, DEFAULT_RULES, canScore, owns, standings } from '../shared/game.ts';
import { type TableCard, CODE_LENGTH, CODE_PATTERN } from '../shared/api.ts';
import { readPerson } from '../shared/people.ts';
import { type Context, Refusal, act, addSeat, dress, join } from './actions.ts';
import type { Files } from './files.ts';
import { Hub } from './hub.ts';
import { Limiter } from './limiter.ts';
import { type Profile, type Store, newId } from './store.ts';

export interface Options {
  store: Store;
  files: Files;
  /** Which proxy header to believe about who is calling: none, the last hop's, or Cloudflare's. */
  proxy?: 'none' | 'forwarded' | 'cloudflare';
  /** A host name the app used to have, and the one it has now. */
  moved?: { from: string; to: string };
  /** Turns the page's HTML into what is sent. Vite uses this while developing. */
  renderPage?: (url: string) => Promise<string>;
}

const MINUTE = 60_000;
const MAX_BODY = 16 * 1024;
const PING_MS = 15_000;
const COOKIE = 'f7';
const COOKIE_AGE = 400 * 24 * 60 * 60;

const CONTENT_POLICY = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** How long the start page keeps offering a table after the last thing that happened there. */
const OFFER_FOR = { lobby: 12 * 60 * MINUTE, finished: 3 * 60 * MINUTE } as const;

const noSuchGame = () => new Refusal(404, 'no-game', 'No game has that code. Check it with the host.');
const noProfile = () => new Refusal(401, 'no-profile', 'Join the game first.');

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

export function createApp({ store, files, proxy = 'none', moved, renderPage }: Options) {
  const hub = new Hub();
  const wrongCodes = new Limiter(30, 10 * MINUTE);
  const newTables = new Limiter(30, 60 * MINUTE);
  const newProfiles = new Limiter(120, 60 * MINUTE);
  // Everybody around one table usually shares one address.
  const requests = new Limiter(1500, MINUTE);

  const callerOf = (request: IncomingMessage): string => {
    if (proxy === 'cloudflare') return String(request.headers['cf-connecting-ip'] ?? request.socket.remoteAddress);
    if (proxy === 'forwarded') {
      const hops = String(request.headers['x-forwarded-for'] ?? '').split(',');
      return hops.at(-1)!.trim() || String(request.socket.remoteAddress);
    }
    return String(request.socket.remoteAddress);
  };

  const isSecure = (request: IncomingMessage): boolean =>
    proxy !== 'none' && String(request.headers['x-forwarded-proto'] ?? '').split(',')[0]!.trim() === 'https';

  const originOf = (request: IncomingMessage): string =>
    `${isSecure(request) ? 'https' : 'http'}://${request.headers.host ?? 'localhost'}`;

  const tokenOf = (request: IncomingMessage): string | null =>
    /(?:^|;\s*)f7=([\w-]{20,100})/.exec(request.headers.cookie ?? '')?.[1] ?? null;

  const setCookie = (request: IncomingMessage, response: ServerResponse, token: string, age = COOKIE_AGE): void => {
    const secure = isSecure(request) ? '; Secure' : '';
    response.setHeader('set-cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`);
  };

  const profileOf = (request: IncomingMessage): Profile | null => {
    const token = tokenOf(request);
    return token ? store.profileByToken(token) : null;
  };

  /** The caller's profile, made from the name they sent if this phone is new. */
  const profileFor = (request: IncomingMessage, response: ServerResponse, person: unknown): Profile => {
    const known = profileOf(request);
    if (known) return known;
    const wanted = readPerson(person);
    if (!wanted) throw new Refusal(400, 'no-name', 'Enter your name first.');
    return makeProfile(request, response, wanted);
  };

  const makeProfile = (request: IncomingMessage, response: ServerResponse, person: NonNullable<ReturnType<typeof readPerson>>): Profile => {
    if (!newProfiles.hit(callerOf(request))) throw new Refusal(429, 'slow-down', 'Too many new players at once. Try again in a while.');
    const { profile, token } = store.createProfile(person, Date.now());
    setCookie(request, response, token);
    return profile;
  };

  const isMember = (room: Room, profile: Profile | null): boolean =>
    profile !== null && (room.hostId === profile.id || room.seats.some((seat) => owns(seat, profile.id)));

  /** Finds a table by its code. Guessing codes is slowed down; players at the table never are. */
  const findRoom = (code: string, profile: Profile | null, caller: string): Room => {
    const room = CODE_PATTERN.test(code) ? store.roomByCode(code) : null;
    if (room && isMember(room, profile)) return room;
    if (wrongCodes.isOver(caller)) throw new Refusal(429, 'slow-down', 'Too many wrong codes. Wait a few minutes and try again.');
    if (!room) {
      wrongCodes.hit(caller);
      throw noSuchGame();
    }
    return room;
  };

  const contextFor = (room: Room, profile: Profile): Context => ({
    profileId: profile.id,
    now: Date.now(),
    newId,
    isOnline: (id) => hub.isOnline(room.id, id),
  });

  /** Applies a change to the latest version of a table, stores it and tells everybody. */
  const change = (code: string, update: (room: Room) => Room): Room => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const room = store.roomByCode(code);
      if (!room) throw noSuchGame();
      const next = { ...update(room), rev: room.rev + 1, touchedAt: Date.now() };
      if (store.saveRoom(next)) {
        hub.publish(next);
        return next;
      }
    }
    throw new Refusal(503, 'busy', 'The table is busy. Try again.');
  };

  const freshCode = (): string => {
    for (let attempt = 0; attempt < 200; attempt++) {
      const code = String(randomInt(10 ** (CODE_LENGTH - 1), 10 ** CODE_LENGTH));
      if (!store.codeTaken(code)) return code;
    }
    throw new Refusal(503, 'no-codes', 'Every game code is taken right now. Try again later.');
  };

  const isOffered = ({ game, touchedAt }: Room, now: number): boolean => {
    if (game && game.status !== 'finished') return true;
    return now - touchedAt < OFFER_FOR[game ? 'finished' : 'lobby'];
  };

  const cardFor = (room: Room, invited: boolean, profile: Profile): TableCard => {
    const { game } = room;
    const table = game && game.rounds.length > 0 ? standings(game) : [];
    // A shared lead has no leader.
    const leader = table[1]?.place === 1 ? undefined : table[0];
    const host = room.seats.find((seat) => owns(seat, room.hostId));
    return {
      code: room.code,
      invited,
      hosting: room.hostId === profile.id,
      hostName: host?.name ?? null,
      status: game ? game.status : 'lobby',
      round: game ? game.rounds.length + (game.open ? 1 : 0) : 0,
      leader: leader ? (room.seats.find(({ id }) => id === leader.seatId)?.name ?? null) : null,
      people: room.seats.filter(({ gone }) => !gone).map(({ name, avatar, color }) => ({ name, avatar, color })),
    };
  };

  /** Sets a table for the people from an earlier game: guests sit down again, phones get an invitation. */
  const reunite = (room: Room, gameId: unknown, profile: Profile): string[] => {
    if (typeof gameId !== 'string' || !store.playedIn(profile.id, gameId)) throw new Refusal(404, 'no-game', 'That game is no longer in your history.');
    const record = store.game(gameId)!;
    room.rules = { ...record.rules };
    const invited: string[] = [];
    for (const { seatId } of record.players) {
      const { profileId, ...person } = record.people[seatId]!;
      if (profileId === null) addSeat(room, person, { id: newId(), profileId: null, addedBy: profile.id });
      else if (profileId !== profile.id) invited.push(profileId);
    }
    return invited;
  };

  const readBody = async (request: IncomingMessage): Promise<Record<string, unknown>> => {
    if (!/^application\/json\b/.test(request.headers['content-type'] ?? '')) throw new Refusal(415, 'bad-request', 'Send JSON.');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > MAX_BODY) throw new Refusal(413, 'too-big', 'That is too much at once.');
      chunks.push(chunk);
    }
    try {
      const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      if (typeof body === 'object' && body !== null && !Array.isArray(body)) return body as Record<string, unknown>;
    } catch {
      // Falls through to the refusal below.
    }
    throw new Refusal(400, 'bad-request', 'That was not valid JSON.');
  };

  const sendJson = (response: ServerResponse, status: number, body?: unknown): void => {
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    response.end(body === undefined ? undefined : JSON.stringify(body));
  };

  const withLive = (room: Room) => ({ room, live: hub.live(room) });

  const stream = (request: IncomingMessage, response: ServerResponse, room: Room, profile: Profile | null): void => {
    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    });
    const send = (event: string, data: string): void => {
      // A phone that stopped reading gets cut off. It reconnects and starts from the current state.
      if (response.writableLength > 1_000_000) response.destroy();
      else response.write(`event: ${event}\ndata: ${data}\n\n`);
    };
    send('hello', JSON.stringify({ build: files.build }));
    const stop = hub.listen(room, { profileId: profile?.id ?? null, send, end: () => response.end() }, () => store.roomByCode(room.code));
    const ping = setInterval(() => send('ping', '{}'), PING_MS);
    response.on('close', () => {
      clearInterval(ping);
      stop();
    });
    request.on('error', () => response.destroy());
  };

  const api = async (request: IncomingMessage, response: ServerResponse, path: string): Promise<void> => {
    const { method = 'GET' } = request;
    const caller = callerOf(request);
    if (method !== 'GET') {
      const { origin } = request.headers;
      if (origin && new URL(origin).host !== request.headers.host) throw new Refusal(403, 'wrong-site', 'That request came from another site.');
    }
    const [resource, id, verb] = path.split('/').slice(2);
    const route = `${method} ${[resource, id && ':id', verb].filter(Boolean).join('/')}`;

    switch (route) {
      case 'GET me': {
        const profile = profileOf(request);
        const now = Date.now();
        if (profile) {
          store.sawProfile(profile.id, now);
          setCookie(request, response, tokenOf(request)!);
        }
        const tables = profile ? store.roomsOf(profile.id, now).filter(({ room }) => isOffered(room, now)) : [];
        return sendJson(response, 200, { profile, tables: tables.map(({ room, invited }) => cardFor(room, invited, profile!)) });
      }

      case 'PUT me': {
        const person = readPerson((await readBody(request)).person);
        if (!person) throw new Refusal(400, 'no-name', 'Enter your name first.');
        const profile = profileOf(request);
        if (!profile) return sendJson(response, 200, { profile: makeProfile(request, response, person) });
        store.updateProfile(profile.id, person, Date.now());
        for (const { room, invited } of store.roomsOf(profile.id, Date.now())) {
          if (invited || !room.seats.some((seat) => seat.profileId === profile.id)) continue;
          change(room.code, (latest) => {
            const next = structuredClone(latest);
            for (const seat of next.seats) if (seat.profileId === profile.id) dress(next, seat, person);
            return next;
          });
        }
        return sendJson(response, 200, { profile: { id: profile.id, ...person } });
      }

      case 'DELETE me': {
        const profile = profileOf(request);
        if (profile) store.deleteProfile(profile.id);
        setCookie(request, response, 'gone', 0);
        return sendJson(response, 204);
      }

      case 'POST rooms': {
        const body = await readBody(request);
        const profile = profileFor(request, response, body.person);
        if (!newTables.hit(caller)) throw new Refusal(429, 'slow-down', 'That is a lot of new games. Try again in a while.');
        const now = Date.now();
        const room: Room = {
          id: newId(), code: freshCode(), rev: 1, createdAt: now, touchedAt: now,
          hostId: profile.id, rules: { ...DEFAULT_RULES }, seats: [], game: null, games: 0,
        };
        addSeat(room, profile, { id: newId(), profileId: profile.id, addedBy: null });
        const invited = body.reunite === undefined ? [] : reunite(room, body.reunite, profile);
        store.createRoom(room, invited);
        return sendJson(response, 201, { code: room.code, profile });
      }

      case 'GET rooms/:id':
        return sendJson(response, 200, withLive(findRoom(id!, profileOf(request), caller)));

      case 'GET rooms/:id/events': {
        const profile = profileOf(request);
        return stream(request, response, findRoom(id!, profile, caller), profile);
      }

      case 'POST rooms/:id/join': {
        const body = await readBody(request);
        const { code } = findRoom(id!, profileOf(request), caller);
        const known = profileOf(request);
        // Somebody taking over a seat already has a name at the table, so theirs is used.
        const seat = body.seatId ? store.roomByCode(code)?.seats.find((other) => other.id === body.seatId) : undefined;
        const profile = known ?? profileFor(request, response, seat ? { name: seat.name, avatar: seat.avatar, color: seat.color } : body.person);
        const room = change(code, (latest) => {
          const next = structuredClone(latest);
          join(next, profile, body.seatId, contextFor(next, profile));
          return next;
        });
        return sendJson(response, 200, { ...withLive(room), profile });
      }

      case 'POST rooms/:id/act': {
        const body = await readBody(request);
        const profile = profileOf(request);
        const { code } = findRoom(id!, profile, caller);
        if (!profile) throw noProfile();
        return sendJson(response, 200, withLive(change(code, (latest) => act(latest, body, contextFor(latest, profile)))));
      }

      case 'POST rooms/:id/draft': {
        const body = await readBody(request);
        const profile = profileOf(request);
        const room = findRoom(id!, profile, caller);
        const { game } = room;
        const seat = room.seats.find((other) => other.id === body.seatId);
        if (!profile || !seat || !canScore(room, seat, profile.id)) throw noProfile();
        // Late taps for a round that is over are simply dropped.
        if (game?.open && game.id === body.gameId && body.round === game.rounds.length && !game.open[seat.id]) {
          const hand = body.hand === null ? null : readHand(body.hand, game.rules);
          const draft: Draft | null = hand && { gameId: game.id, round: game.rounds.length, hand };
          hub.draft(room, seat.id, draft, () => store.roomByCode(room.code));
        }
        return sendJson(response, 204);
      }

      case 'POST rooms/:id/decline': {
        const profile = profileOf(request);
        if (profile) store.declineInvite(profile.id, id!);
        return sendJson(response, 204);
      }

      case 'GET history': {
        const profile = profileOf(request);
        return sendJson(response, 200, { games: profile ? store.history(profile.id) : [] });
      }

      case 'GET games/:id': {
        const record = store.game(id!);
        if (!record) throw new Refusal(404, 'no-game', 'That game is no longer here.');
        return sendJson(response, 200, { record });
      }

      case 'DELETE games/:id': {
        const profile = profileOf(request);
        if (profile) store.hideGame(profile.id, id!);
        return sendJson(response, 204);
      }
    }
    throw new Refusal(404, 'not-found', 'There is nothing here.');
  };

  /** The page, with a title that says whose game it is when somebody shares a link to one. */
  const pageFor = async (request: IncomingMessage, path: string): Promise<string> => {
    const html = renderPage ? await renderPage(request.url ?? '/') : files.page;
    const room = CODE_PATTERN.test(path.slice(1)) ? store.roomByCode(path.slice(1)) : null;
    const host = room?.seats.find((seat) => owns(seat, room.hostId))?.name;
    const title = host ? `Join ${host}’s Flip 7 game` : 'Flip 7 Scorekeeper';
    return html.replaceAll('%TITLE%', escapeHtml(title)).replaceAll('%ORIGIN%', escapeHtml(originOf(request)));
  };

  const page = async (request: IncomingMessage, response: ServerResponse, path: string): Promise<void> => {
    const body = Buffer.from(await pageFor(request, path));
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': body.length,
      'cache-control': 'no-cache',
      'referrer-policy': 'same-origin',
      'x-content-type-options': 'nosniff',
      ...(!renderPage && { 'content-security-policy': CONTENT_POLICY }),
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  };

  const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      if (moved && request.headers.host?.toLowerCase() === moved.from) {
        // Not kept by browsers, so the old address can be put to another use.
        const path = request.url?.startsWith('/') ? request.url : '/';
        response.writeHead(307, { location: `https://${moved.to}${path}`, 'cache-control': 'no-store' });
        return void response.end();
      }
      const path = decodeURIComponent(new URL(request.url ?? '/', 'http://host').pathname);
      if (path === '/healthz') return sendJson(response, 200, { ok: true });
      if (path.startsWith('/api/')) {
        if (!requests.hit(callerOf(request))) throw new Refusal(429, 'slow-down', 'Too many requests. Wait a moment.');
        return await api(request, response, path);
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') throw new Refusal(405, 'not-found', 'There is nothing here.');
      if (files.send(path, request, response)) return;
      if (/^\/(assets\/.*|[^/]+\.\w+)$/.test(path)) throw new Refusal(404, 'not-found', 'There is nothing here.');
      await page(request, response, path);
    } catch (error) {
      if (response.headersSent) return void response.destroy();
      if (error instanceof Refusal) return sendJson(response, error.status, { error: { code: error.code, message: error.message } });
      if (error instanceof URIError || (error instanceof TypeError && error.message.includes('Invalid URL'))) {
        return sendJson(response, 400, { error: { code: 'bad-request', message: 'That address does not make sense.' } });
      }
      console.error(error);
      sendJson(response, 500, { error: { code: 'broken', message: 'Something went wrong on the server. Try again.' } });
    }
  };

  return { handle, hub };
}
