import assert from 'node:assert/strict';
import { type IncomingMessage, type Server, createServer, get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createApp } from '../../server/app.ts';
import { Files } from '../../server/files.ts';
import { CODE_LIFETIME, Store } from '../../server/store.ts';
import { type Hand, emptyHand } from '../../shared/cards.ts';
import type { Snapshot, TableCard } from '../../shared/api.ts';
import type { GameSummary } from '../../shared/history.ts';

let store: Store;
let server: Server;
let origin: string;
let endAll: () => void;

before(async () => {
  store = new Store(':memory:');
  const files = new Files('');
  files.page = '<title>%TITLE%</title>';
  const app = createApp({ store, files, proxy: 'forwarded' });
  endAll = () => app.hub.endAll();
  server = createServer((request, response) => void app.handle(request, response));
  await new Promise<void>((done) => server.listen(0, done));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
after(() => {
  endAll();
  server.close();
  server.closeAllConnections();
});

let phones = 0;
/** A phone with its own cookie jar and its own network address. */
class Phone {
  cookie = '';
  address = `10.0.0.${++phones}`;
  name: string;

  constructor(name: string) {
    this.name = name;
  }

  get person() {
    return { name: this.name, avatar: '🦊', color: 'coral' };
  }

  async call<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: T; headers: Headers }> {
    const response = await fetch(origin + path, {
      method,
      headers: { cookie: this.cookie, 'x-forwarded-for': this.address, ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const cookie = response.headers.get('set-cookie');
    if (cookie) this.cookie = cookie.split(';')[0]!;
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T, headers: response.headers };
  }

  host = async () => (await this.call('POST', '/api/rooms', { person: this.person })).body.code as string;
  join = (code: string, seatId?: string) => this.call<Snapshot & { profile: { id: string } }>('POST', `/api/rooms/${code}/join`, { person: this.person, seatId });
  act = (code: string, action: object) => this.call<Snapshot>('POST', `/api/rooms/${code}/act`, action);

  /** Opens the live stream and collects its events. */
  async watch(code: string) {
    const abort = new AbortController();
    const response = await fetch(`${origin}/api/rooms/${code}/events`, { headers: { cookie: this.cookie, 'x-forwarded-for': this.address }, signal: abort.signal });
    const events: { event: string; data: any }[] = [];
    let wake = () => {};
    void (async () => {
      let buffer = '';
      try {
        for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
          buffer += chunk;
          const parts = buffer.split('\n\n');
          buffer = parts.pop()!;
          for (const part of parts) {
            const [, event = '', data = '{}'] = /^event: (.*)\ndata: (.*)$/s.exec(part) ?? [];
            events.push({ event, data: JSON.parse(data) });
          }
          wake();
        }
      } catch {
        // The test closed the stream.
      }
    })();
    const until = async (test: (event: string, data: any) => boolean): Promise<any> => {
      const deadline = Date.now() + 3000;
      for (;;) {
        const found = events.find(({ event, data }) => test(event, data));
        if (found) return found.data;
        if (Date.now() > deadline) throw new Error(`Never arrived. Saw: ${events.map(({ event }) => event).join(', ')}`);
        await new Promise<void>((done) => {
          wake = done;
          setTimeout(done, 100);
        });
      }
    };
    return { response, events, until, close: () => abort.abort() };
  }
}

const points = (typed: number): Hand => ({ ...emptyHand(), typed });

/** A started game with a host and some guests on their own phones. */
async function game(...names: string[]) {
  const host = new Phone('Ann');
  const code = await host.host();
  const others = names.map((name) => new Phone(name));
  for (const phone of others) await phone.join(code);
  const { room } = (await host.act(code, { type: 'start' })).body;
  const seat = (phone: Phone) => room.seats.find(({ name }) => name === phone.name)!.id;
  const bank = (phone: Phone, score: number, round: number, gameId = room.game!.id) =>
    phone.act(code, { type: 'hand', gameId, seatId: seat(phone), round, hand: points(score) });
  return { host, code, others, room, seat, bank };
}

test('hosting gives a five-digit code that others can join with', async () => {
  const host = new Phone('Ann');
  const code = await host.host();
  assert.match(code, /^[1-9]\d{4}$/);
  const { status, body } = await new Phone('Bob').join(code);
  assert.equal(status, 200);
  assert.deepEqual(body.room.seats.map(({ name }) => name), ['Ann', 'Bob']);
});

test('the cookie is private to the server, long-lived, and secure behind https', async () => {
  const plain = await new Phone('Ann').call('POST', '/api/rooms', { person: new Phone('Ann').person });
  assert.match(plain.headers.get('set-cookie')!, /^f7=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=34560000$/);
  const secure = await new Phone('Ann').call('POST', '/api/rooms', { person: new Phone('Ann').person }, { 'x-forwarded-proto': 'https' });
  assert.match(secure.headers.get('set-cookie')!, /; Secure$/);
});

test('nothing the server sends contains a login token', async () => {
  const { host, code } = await game('Bob');
  const token = host.cookie.split('=')[1]!;
  for (const path of ['/api/me', `/api/rooms/${code}`, '/api/history']) {
    assert.ok(!JSON.stringify((await host.call('GET', path)).body).includes(token), path);
  }
});

test('everybody sees a score the moment it is banked', async () => {
  const { host, code, others: [bob], bank } = await game('Bob');
  const stream = await bob!.watch(code);
  assert.match(stream.response.headers.get('content-type')!, /^text\/event-stream/);
  await stream.until((event) => event === 'hello');
  await bank(host, 44, 0);
  const update = await stream.until((event, data) => event === 'room' && Object.keys(data.room.game?.open ?? {}).length === 1);
  assert.equal((Object.values(update.room.game.open)[0] as Hand).typed, 44);
  stream.close();
});

test('cards show up on other phones while they are being tapped, and vanish once banked', async () => {
  const { host, code, others: [bob], room, seat, bank } = await game('Bob');
  const stream = await bob!.watch(code);
  const draft = (phone: Phone, seatId: string, cards: number[]) =>
    phone.call('POST', `/api/rooms/${code}/draft`, { gameId: room.game!.id, round: 0, seatId, hand: { ...emptyHand(), cards } });
  assert.equal((await draft(host, seat(host), [7, 12])).status, 204);
  const live = await stream.until((event, data) => event === 'live' && Object.keys(data.drafts).length === 1);
  assert.deepEqual(live.drafts[seat(host)].hand.cards, [7, 12]);
  assert.equal((await draft(bob!, seat(host), [1])).status, 401, 'nobody taps for a neighbor');
  await bank(host, 19, 0);
  const after = await stream.until((event, data) => event === 'room' && Object.keys(data.room.game.open).length === 1);
  assert.deepEqual(after.live.drafts, {});
  stream.close();
});

test('phones coming and going show as online and offline', async () => {
  const { host, code, others: [bob] } = await game('Bob');
  const mine = await host.watch(code);
  const theirs = await bob!.watch(code);
  await mine.until((event, data) => event === 'live' && data.online.length === 2);
  const watcher = await new Phone('Nobody').watch(code);
  await mine.until((event, data) => event === 'live' && data.watching === 1);
  watcher.close();
  theirs.close();
  mine.events.length = 0;
  await mine.until((event, data) => event === 'live' && data.online.length === 1 && data.watching === 0);
  mine.close();
});

test('a finished game lands in the history of everybody who played, and leaves it if reopened', async () => {
  const { host, others: [bob], bank, code } = await game('Bob');
  await bank(host, 200, 0);
  await bank(bob!, 30, 0);
  const history = async (phone: Phone) => (await phone.call<{ games: GameSummary[] }>('GET', '/api/history')).body.games;
  for (const phone of [host, bob!]) {
    const [game] = await history(phone);
    assert.deepEqual(game!.results.map(({ name, total, won }) => [name, total, won]), [['Ann', 200, true], ['Bob', 30, false]]);
  }
  assert.deepEqual(await history(new Phone('Stranger')), []);
  const [summary] = await history(host);
  assert.equal((await new Phone('Friend').call('GET', `/api/games/${summary!.id}`)).body.record.rounds.length, 1);

  await bank(host, 20, 0);
  assert.deepEqual(await history(host), []);
  await bank(host, 200, 0);
  assert.equal((await history(bob!)).length, 1);
  assert.equal((await host.act(code, { type: 'again', gameId: summary!.id })).body.room.game!.number, 2);
  assert.equal((await history(host)).length, 1, 'the next game does not disturb the last one');
});

test('the same people can be brought back, without a code', async () => {
  const { host, others: [bob], bank, code } = await game('Bob');
  await host.act(code, { type: 'add-guest', seatId: 'grandma000000', person: new Phone('Grandma').person });
  await bank(host, 200, 0);
  await bank(bob!, 30, 0);
  const { room } = (await host.call('GET', `/api/rooms/${code}`)).body;
  await host.act(code, { type: 'hand', gameId: room.game.id, seatId: 'grandma000000', round: 0, hand: points(5) });

  const again = await host.call('POST', '/api/rooms', { reunite: room.game.id });
  assert.equal(again.status, 201);
  const fresh = (await host.call('GET', `/api/rooms/${again.body.code}`)).body as Snapshot;
  assert.deepEqual(fresh.room.seats.map(({ name }) => name), ['Ann', 'Grandma']);
  const invite = (await bob!.call('GET', '/api/me')).body.tables.find((table: TableCard) => table.code === again.body.code);
  assert.equal(invite.invited, true);
  assert.equal(invite.hostName, 'Ann');
  await bob!.join(again.body.code);
  assert.equal((await bob!.call('GET', '/api/me')).body.tables.find((table: TableCard) => table.code === again.body.code).invited, false);
  assert.equal((await new Phone('Eve').call('POST', '/api/rooms', { person: new Phone('Eve').person, reunite: room.game.id })).status, 404);
});

test('changing a name changes it at the table', async () => {
  const { code, others: [bob] } = await game('Bob');
  await bob!.call('PUT', '/api/me', { person: { name: 'Bobby', avatar: '🐻', color: 'gold' } });
  const { room } = (await bob!.call('GET', `/api/rooms/${code}`)).body as Snapshot;
  assert.deepEqual(room.seats.map(({ name, avatar }) => [name, avatar])[1], ['Bobby', '🐻']);
});

test('taking over a seat keeps its name, on a phone that never entered one', async () => {
  const { code, others: [bob], seat } = await game('Bob');
  const phone = new Phone('');
  const { status, body } = await phone.join(code, seat(bob!));
  assert.equal(status, 200);
  assert.equal(body.room.seats.length, 2);
  assert.equal((await phone.call('GET', '/api/me')).body.profile.name, 'Bob');
});

test('banking at the same instant loses nothing', async () => {
  const names = Array.from({ length: 11 }, (_, i) => `P${i}`);
  const { host, others, bank } = await game(...names);
  const answers = await Promise.all([host, ...others].map((phone, i) => bank(phone, i, 0)));
  assert.ok(answers.every(({ status }) => status === 200));
  const { room } = answers.sort((a, b) => b.body.room.rev - a.body.room.rev)[0]!.body;
  assert.equal(Object.keys(room.game!.rounds[0]!).length, 12);
});

test('guessing codes gets slowed down, but never for players at the table', async () => {
  const { host, code } = await game('Bob');
  const guesser = new Phone('Eve');
  guesser.address = host.address;
  let last = 0;
  for (let i = 0; i < 31; i++) last = (await guesser.call('GET', `/api/rooms/${i % 2 ? 'abcde' : '00000'}`)).status;
  assert.equal(last, 429);
  assert.equal((await guesser.call('GET', `/api/rooms/${code}`)).status, 429, 'even a right guess gives nothing away');
  assert.equal((await host.call('GET', `/api/rooms/${code}`)).status, 200);
});

test('requests from other sites, oversized ones and nonsense are refused', async () => {
  const phone = new Phone('Ann');
  const code = await phone.host();
  assert.equal((await phone.call('POST', `/api/rooms/${code}/act`, { type: 'start' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await phone.call('POST', `/api/rooms/${code}/act`, { type: 'x'.repeat(20_000) })).status, 413);
  assert.equal((await phone.call('POST', `/api/rooms/${code}/act`, 'text')).status, 400);
  assert.equal((await phone.call('POST', `/api/rooms/${code}/act`, { type: 'start' }, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await new Phone('Eve').act(code, { type: 'start' })).status, 401);
  assert.equal((await phone.call('GET', '/api/nothing')).status, 404);
  assert.equal((await phone.call('GET', '/%E0%A4%A')).status, 400);
});

test('a shared link says whose game it is, safely', async () => {
  const host = new Phone('<b>&Ann');
  const code = await host.host();
  const page = async (path: string) => (await fetch(origin + path)).text();
  assert.equal(await page(`/${code}`), '<title>Join &#60;b&#62;&#38;Ann’s Flip 7 game</title>');
  assert.equal(await page('/history'), '<title>Flip 7 Scorekeeper</title>');
});

test('old codes are freed, finished games stay', async () => {
  const { host, others: [bob], bank, code } = await game('Bob');
  await bank(host, 200, 0);
  await bank(bob!, 1, 0);
  store.tidy(Date.now() + CODE_LIFETIME + 1000);
  assert.equal((await host.call('GET', `/api/rooms/${code}`)).status, 404);
  assert.equal((await host.call('GET', '/api/history')).body.games.length, 1);
});

test('forgetting a phone signs it out and keeps the game for the others', async () => {
  const { host, others: [bob], bank } = await game('Bob');
  await bank(host, 200, 0);
  await bank(bob!, 1, 0);
  const before = bob!.cookie;
  await bob!.call('DELETE', '/api/me');
  bob!.cookie = before;
  assert.equal((await bob!.call('GET', '/api/me')).body.profile, null);
  assert.equal((await host.call('GET', '/api/history')).body.games.length, 1);
});

test('links to an old address lead to the same page on the new one', async () => {
  const files = new Files('');
  files.page = '<title>%TITLE%</title>';
  const app = createApp({ store, files, moved: { from: 'old.example', to: 'new.example' } });
  const site = createServer((request, response) => void app.handle(request, response));
  await new Promise<void>((done) => site.listen(0, done));
  const visit = (host: string, path: string) =>
    new Promise<IncomingMessage>((done, fail) => {
      get({ port: (site.address() as AddressInfo).port, path, headers: { host }, agent: false }, (response) => done(response.resume())).on('error', fail);
    });
  const old = await visit('Old.example', '/12345?a=b');
  assert.equal(old.statusCode, 307);
  assert.equal(old.headers.location, 'https://new.example/12345?a=b');
  assert.equal((await visit('old.example', '//evil.example/')).headers.location, 'https://new.example//evil.example/');
  assert.equal((await visit('new.example', '/')).statusCode, 200);
  site.close();
});
