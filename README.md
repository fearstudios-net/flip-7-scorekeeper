<p align="center">
  <a href="https://flip7.fearstudios.net"><img src="public/preview.png" width="640" alt="Keep Score Together: a fan of Flip 7 number cards behind a banner"></a>
</p>

<h1 align="center">Flip 7 Scorekeeper</h1>

<p align="center">
  Keep score for <a href="https://theop.games/products/flip-7">Flip 7</a> together, each on your own phone.
</p>

<p align="center">
  <strong><a href="https://flip7.fearstudios.net">Play now at flip7.fearstudios.net</a></strong><br>
  Free, with no account and nothing to install. Hosted by Fear Studios.
</p>

## How it works

1. **Host a game** at [flip7.fearstudios.net](https://flip7.fearstudios.net). You get a five-digit code and a QR code.
2. **Everybody else joins** by scanning the QR code or typing the digits on their own phone.
3. **Tap the cards you got** each round. The app adds them up, and all phones show the same race to 200, live.

Your phone remembers who you are, so your history and stats are there next time.

## Features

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
git clone https://github.com/fearstudios-net/flip-7-scorekeeper.git
cd flip-7-scorekeeper
npm install
npm run dev      # http://localhost:7777, reloads as you edit
```

| Command | What it does |
| --- | --- |
| `npm run build` | Checks the types and builds the pages into `dist/` |
| `npm start` | Runs the built app |
| `npm test` | Tests the scoring rules, the game and the server |
| `npm run test:e2e` | Plays whole games in a browser with several phones. Run `npx playwright install chromium` once first |

## Host your own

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

## Settings

All are environment variables.

| Name | Default | Meaning |
| --- | --- | --- |
| `PORT` | `7777`, in Docker `3000` | The port to listen on |
| `DATA_DIR` | `./data`, in Docker `/data` | Where the database lives |
| `PROXY` | `none` | What stands in front of the app: `none`, `forwarded` (Traefik, Caddy or nginx) or `cloudflare`. It decides which header names the caller and whether cookies are marked secure |
| `MOVED_FROM`, `MOVED_TO` | | An old host name and the new one, such as `old.example.com` and `new.example.com`. Links to the old one lead to the same page on the new one. Both have to reach the app |

## How the code is organized

| Folder | Contents |
| --- | --- |
| `shared/` | The cards, the scoring rules and the shape of a game. Used by both sides |
| `server/` | A small Node server without dependencies: JSON over HTTP, live updates over server-sent events, SQLite |
| `src/` | The pages, in Preact |
| `tests/` | `unit` for rules and server, `e2e` for whole games |

A game code stops working after a week without play. The table behind it is deleted after 90 days. Finished games stay
in everybody's history.

## Credits

The scoring follows the publisher's rulebooks for
[Flip 7](https://cdn.svc.asmodee.net/production-asmodeeca/uploads/2025/12/FLIP_7-RULES.pdf) and
[Flip 7: With a Vengeance](https://officialgamerules.org/wp-content/uploads/2026/09/26_FLIP_7_VENGEANCE_RULES_C.pdf).

This is a fan project and is not affiliated with The Op Games. The cards, ribbons and signs are drawn for this app in
the style of the printed game.

## License

The code is under the [MIT License](LICENSE).

Created in [T3 Code](https://t3.codes).
