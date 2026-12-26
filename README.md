<img src="public/icon.svg" width="72" height="72" alt="">

# Flip 7 Scorekeeper

Keep score for [Flip 7](https://theop.games/products/flip-7) together. One person hosts a game on the website and
reads out a five-digit code. Everybody else joins with it on their own phone and enters their own cards. All phones
show the same race to 200, live.

There are no accounts and nothing to install. A phone remembers who it belongs to.

## What it does

- **Tap your cards** and it does the sums: numbers, modifiers, ×2, freezes, busts and the 15 points for seven cards.
  Or type in a total.
- **Three decks:** classic Flip 7, *With a Vengeance*, and its Brutal mode. Race to 100, 150, 200, 250, 300 or any
  other number.
- **Everybody can fix their own scores**, in any round, even after the game. The host can fix anybody's.
- **People without a phone** can play too. Somebody else enters their cards.
- **Ties** go to one more round, or are shared.
- **Same people again:** start another game with a group you have played with, without a code.
- **History, player stats, a league table and records** for everybody you have played with.
- **Bad connections are fine.** Cards you bank while offline are sent as soon as the phone is back.

## Run it on your computer

You need Node.js 24 or newer.

```sh
npm install
npm run dev      # http://localhost:7777, reloads as you edit
```

| Command | What it does |
| --- | --- |
| `npm run build` | Checks the types and builds the pages into `dist/` |
| `npm start` | Runs the built app |
| `npm test` | Tests the scoring rules, the game and the server |
| `npm run test:e2e` | Plays whole games in a browser with several phones. Run `npx playwright install chromium` once first |

## Settings

All are environment variables.

| Name | Default | Meaning |
| --- | --- | --- |
| `PORT` | `7777`, in Docker `3000` | The port to listen on |
| `DATA_DIR` | `./data`, in Docker `/data` | Where the database lives |
| `PROXY` | `none` | What stands in front of the app: `none`, `forwarded` (Traefik, Caddy or nginx) or `cloudflare`. It decides which header names the caller and whether cookies are marked secure |
| `MOVED_FROM`, `MOVED_TO` | | An old host name and the new one, such as `old.example.com` and `new.example.com`. Links to the old one lead to the same page on the new one. Both have to reach the app |

## Put it on a server

The `Dockerfile` builds everything. Mount a volume at `/data` to keep the scores.

```sh
docker build -t flip7 .
docker run -d -p 3000:3000 -e PROXY=forwarded -v flip7:/data flip7
```

On Coolify, add the repository as an application with these settings:

- **Build pack:** Dockerfile
- **Port:** 3000
- **Environment:** `PROXY=forwarded`
- **Persistent storage:** a volume at `/data`

Run one copy only. Live updates and the database belong to a single process. To back up, copy the whole `/data` folder.

## How it is made

| Folder | Contents |
| --- | --- |
| `shared/` | The cards, the scoring rules and the shape of a game. Used by both sides |
| `server/` | A small Node server without dependencies: JSON over HTTP, live updates over server-sent events, SQLite |
| `src/` | The pages, in Preact |
| `tests/` | `unit` for rules and server, `e2e` for whole games |

A game code stops working after a week without play. The table behind it is deleted after 90 days. Finished games stay
in everybody's history.

The scoring follows the publisher's rulebooks for
[Flip 7](https://cdn.svc.asmodee.net/production-asmodeeca/uploads/2025/12/FLIP_7-RULES.pdf) and
[Flip 7: With a Vengeance](https://officialgamerules.org/wp-content/uploads/2026/09/26_FLIP_7_VENGEANCE_RULES_C.pdf).
This is a fan project and has nothing to do with The Op Games. The cards, ribbons and signs are drawn for this app in
the style of the printed game.

Created in [T3 Code](https://t3.codes).
