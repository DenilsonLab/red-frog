---
name: red-frog
description: Use when building, running, testing, changing or deploying Red Frog Hunt (the red-frog repository), or when making another small multiplayer browser game in Blood with red-sync and redraw from it. Covers its server options, certificates, where the rules, prediction and drawing live, and errors such as "Can't reach the match server", a page stuck on loading, or a hunter that slides back.
---

# red-frog

A multiplayer game where the server decides everything. `pond/` holds the rules and is compiled twice: into the server, and into the WebAssembly of the page, which runs your own moves ahead of the server. **After a change in the rules, rebuild both with `./build.sh` and restart the server.**

Spanish: [SKILL.es.md](SKILL.es.md). For people: [the guide](../../docs/GUIDE.md).

## Build and run

You need Blood 0.0.29 and git. The build downloads red-sync and redraw.

```bash
./build.sh          # out/red-frog (server) and out/web (page)
```

Without certificates, only on this computer:

```bash
out/red-frog
python3 -m http.server 8000 --bind 127.0.0.1 --directory out/web     # another terminal
```

Open <http://localhost:8000>. The page looks for the match server on its own host, port 9443.

With certificates you also need [red-https](https://github.com/DenilsonLab/red-https) next to this folder, and OpenSSL:

```bash
(cd ../red-https && blood build red_https_cli.main --release -o out/red-https)
../red-https/scripts/dev-cert.sh out/cert
out/red-frog --cert out/cert/cert.pem --key out/cert/key.pem
# another terminal:
../red-https/out/red-https --root out/web --cert out/cert/cert.pem --key out/cert/key.pem \
  --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://localhost:9443; require-trusted-types-for 'script'; trusted-types 'none'"
```

Trust `out/cert/ca.pem` before you open <https://localhost:8443>. For Chromium on Linux:

```bash
mkdir -p ~/.pki/nssdb
certutil -d sql:$HOME/.pki/nssdb -A -t C,, -n red-frog -i out/cert/ca.pem    # -D -n red-frog removes it
```

For other computers, follow [the guide](../../docs/GUIDE.md#play-with-friends).

### Options of `out/red-frog`

| Option | What it does |
|---|---|
| `--port PORT` | 9443 if you don't say otherwise. With another one, build with the whole address, `./build.sh wss://localhost:9500`, and write it in `connect-src` |
| `--cert FILE`, `--key FILE` | Certificate chain and private key, in PEM. Both or none. None means `ws://` |
| `--origin URL` | Another origin whose pages can play, such as `https://example.com`. Exact, with its port. Can be repeated |
| `--per-address N` | Connections that one address can have at once: 32. Also N / 4 rooms open, and N rooms and N wrong codes per minute. 0 is no limit |
| `--rooms N` | Rooms at once: 256. The services of `deploy/` use 20 |
| `--proxy ADDRESS` | The proxy in front, such as `127.0.0.1`. It has to send `X-Forwarded-For`, and only it can connect. Without this, everybody behind it shares one limit |
| `--public` | Listen to other computers. Needs `--cert` and `--key` |

On the internet, `deploy/pack.sh` makes a package for a server behind a tunnel of Cloudflare, and `install.sh` puts it there: see [the steps](../../docs/SERVER.md). With nginx, see [the guide](../../docs/GUIDE.md#on-the-internet).

Certificates are read once, at the start. Rooms live in memory: a restart ends them.

## Where things are

| What | Where |
|---|---|
| Rules, constants, frogs, points | `pond/pond.blood` |
| Who is the host, and the rooms for anybody | `pond/pond.blood`: `host`, `open`, `begin`. `Hunt.welcome_all` in `server/main.blood` |
| Bots for who is alone | `pond/bots.blood`. `Pond.follow` in `pond.blood` says when they come and go |
| Words that a name can’t have | `pond/names.blood`. The page asks first, and the server decides |
| State as bytes, and its reader | `pond/wire.blood`: `Pond.write`, `View.read` |
| Prediction and correction of your hunter | `client/client.blood`: `move_`, `state`, `shown` |
| The maps: water, things in the way, planks, lilies | `pond/map.blood`: `Map.new` makes one from a number and a look |
| The pond without anybody | `client/scene.blood`: `paint`, once for each map |
| Hunters, frogs and everything that moves | `client/draw.blood`: `draw`, each frame. Their drawings are letters in `client/sprites.blood` |
| Every color, also the ones of the page | `client/theme.blood` |
| Functions that the page calls | `client/web.blood`, all named `hunt_*` |
| Options, and the link with red-sync | `server/main.blood` |
| Screens, keys, touch, texts | `web/game.js`, `web/index.html`, `web/style.css` |
| Sounds and music | `web/sound.js`. What happened comes from `Client.heard`, one bit each: the list `NEWS` in `game.js` has the same order |
| Connection, and coming back after a cut | `web/red-sync.js`, a copy of `js/red-sync.js` of red-sync. Don't edit it here |

Distances are integers in 1/16 of a pixel (`UNIT`), and times are steps, 30 per second. Don't use floats, a clock or other randomness in `pond/`: both sides must get the same result.

## Change common things

In `pond/pond.blood` unless another file is named. "Tests" are the ones in `pond/pond_tests.blood` that have the old value written.

| To change | Edit | Also |
|---|---|---|
| Match length | `MATCH`, seconds × 30. Up to 65,535 steps (36 minutes): the clock travels in 16 bits | Tests: 2700, 2699 and 2650. The description in `index.html`, and the time in `tests/e2e.mjs` |
| Points | `Pond.catches`: `if f.gold { 3 } else { 1 }` | Tests: 1 and 4. `draw.blood` paints `+3` or more in gold |
| How many are golden | `Pond.hatch`: `p.roll(6) == 0` is 1 of 6 | |
| Speed of hunters | `SPEED`, per step. 40 is 75 pixels per second. `RUN` on planks and `WADE` among reeds | |
| Things in the way | `Map.scatter` in `map.blood`: `wanted`, and the list of `turn` | Keep the gap of 2 in `m.clear`: with it there is always a path. Run the test of the maps with `--seeds 0:2000` |
| A new shape of water | `Map.dig`: another number for `shape`, and its planks in `Map.build` | `dice.roll(6)` in `Map.new`. The same test |
| Recharge of the net | `RELOAD`, up to 255 | `game.js`: `(cool * 100) / 30`. Tests: 3, 10 and 30 throws |
| The dash | `DASH_STEPS` and `BREATH`, steps, up to 255. Three paces per step: `paces` in `Body.step` | `game.js`: `(rush * 100) / 120` |
| Size of the net | `NET`, the one that is drawn, and `CATCH`, the one that counts | |
| How late a page can be and still catch what it saw | `BACK`, in steps, up to 15 | Tests: 22 steps ago is too long |
| How frogs flee | `fear` in `Pond.hop`, `far` in `Pond.leap` | |
| Number of frogs | `wanted` in `Pond.tick`: `6 + 2 * players` | If it goes over 22: `FROGS`, every `[Frog; 22]` and `[Frog {}; 22]`, and `[Seen; 22]` and `[Seen {}; 22]` in `wire.blood`. Up to 128. Tests: 10 and 22 |
| Play alone, to try things | `p.players() < 2` in `Pond.start` | `game.js`: `disabled = all.length < 2`. Tests: the first one |
| When matches for anybody start | `SOON`, 10 seconds, and `NEXT`, 12 | `game.js`: `NEXT` |
| How many bots, and when they come | `CROWD`, players with them, `LONELY` and `HELLO` in `pond/bots.blood` | Tests: 3 players, two bots in seats 6 and 7 |
| How well bots play | The pairs `if h.good { ... }` in `Pond.think` | Tests: between 8 and 20 points per match, and between 2 and 9 |
| A word in names | `INSIDE`, `WHOLE` or `FINE` in `pond/names.blood`, which say what each one is for | `pond/names_tests.blood` |
| The feel of the touch stick | `REACH` and `STILL` in `game.js`, in pixels | `tests/rooms.mjs` |
| Time without playing | `AWAY`, seconds × 30: 5 minutes | `game.js`: "5 minutes". Tests: 8999 and 4001 |
| Fewer players | `server/main.blood`: add `seats: 4` to `red_sync.Limits` | `game.js`: "It holds 8" |
| More players | As above, and `SEATS`, and every `[Hunter; 8]` and `[Hunter {}; 8]` in `pond.blood` and `wire.blood` | `game.js`: `SEATS`. `theme.blood`: `seats`. `draw.blood`: the numbers 30 and 44, where the hunters and the lanterns end. More frogs, or they stop growing. `join` puts seats 8 and up on top of the first ones: tried with 12 |
| Color of a player, of frogs, water, wood | `client/theme.blood`, for each of the four looks | |
| Texts | `index.html`, and `PROBLEMS` and `say(...)` in `game.js` | `tests/e2e.mjs` looks for some of them |
| Title | `<title>` and `<h1>` in `index.html`, and `share` in `game.js` | The frog on it is `icon.svg`. The picture of shared links is `web/share.png`, 1200 × 630, and its texts are the `og:` lines of `index.html` |

## What must stay equal

- **Rules and maps:** server and `hunt.wasm` from the same build. The server sends the number of the map, not the map. `Pond.write` and `View.read` change together, byte by byte.
- **`web/game.js` repeats values of `pond/`:** the phases, the bits of a move, `NEXT`, `SEATS`, 30 steps per second and `RELOAD`. It also takes 15 states per second from red-sync (`STATE`) and up to 4096 bytes for each.
- **Size of the pond, 480 × 270:** `pond.blood`, `map.blood` (30 × 17 cells of 16), `client.blood`, `SIZE` in `draw.blood`, `game.js` and the canvas of `index.html`.
- **Text from people** goes to the page only with `textContent` or `value`. The policy of `deploy/red-frog-page.service` forbids to make HTML from text, so `innerHTML` throws.
- **Lengths of arrays** are numbers and not constants: `FROGS` and `SEATS` don't change them.
- A function that the page calls needs `@export("hunt_…")`. Records that cross to WebAssembly need `@repr(C) @derive(Copy)`.

## Test

```bash
blood test pond/ client/ --release                     # 46 tests of rules, names, bytes, prediction and drawing
NODE_PATH=$(npm root -g) node tests/rooms.mjs          # links, leaving, the host, strangers, names and two thumbs
NODE_PATH=$(npm root -g) node tests/e2e.mjs            # a 90-second match in four browsers, one of them cheating
NODE_PATH=$(npm root -g) node tests/deploy.mjs         # a match through nginx, and the limits; as root, the firewall too
node tests/load.mjs ws://127.0.0.1:9443 40 8           # 40 full rooms, 8 seconds, against a server with --per-address 0
```

`e2e.mjs` needs `./build.sh`, red-https built next to this folder (or `RED_HTTPS=folder`), Playwright with Chromium, and ports 8443, 8444, 9443 and 9444 free. `rooms.mjs` needs only `./build.sh`, Playwright, and ports 9460 and 9461. `SHOTS=folder` saves pictures: the folder must exist. `load.mjs` needs Node 22.

`somebody caught a frog` can fail, because its players move at random: run it again.

## Errors

| You see | Cause |
|---|---|
| "Can’t reach the match server." | `out/red-frog` isn't running, the browser doesn't trust `ca.pem`, `connect-src` lacks the exact `wss://host:port`, or the page comes from another host (the console says 403: use `--origin`) |
| "Can’t reach the match server.", behind a proxy | Without `X-Forwarded-For` the answer is 400, and over the limit 429. 429 for everybody: `--proxy` is missing |
| `the certificate is an authority's (CA:TRUE)` | `openssl req -x509` makes them so. Use `dev-cert.sh`, or add `-addext basicConstraints=critical,CA:FALSE` |
| The page stays empty, `data-screen="loading"` | No `'wasm-unsafe-eval'` in the CSP, a web server that doesn't send `application/wasm`, or the page opened as a file |
| A warning on the page is accepted, and the match still fails | A browser can't skip the warning for `wss://`. Trust `ca.pem` |
| A change isn't seen | `./build.sh` is missing, or the server is the old one. red-https also reads its files only at the start |
| Your hunter slides or jumps all the time | `hunt.wasm` and the server have different rules |
| `index 22 out of bounds for len 22` | `FROGS` grew and an array didn't |
| `can't listen on …: is the port in use?` | Another `red-frog` is running |
| `…holds a private key: take it out of the folder` | red-https serves `out` and not `out/web` |
| A build asks for a grant | They go only in the root `workspace.blood`. `blood pkg lock` runs inside a member, such as `server/` |

## Start another game from it

1. Write your rules in place of `pond/pond.blood`, with a `step` that the page can run ahead. Keep integers and a seed.
2. Write what each player sees in `wire.blood`, and read it back. Keep the test that compares both, and the one of random bytes: `input` receives anything.
3. `server/main.blood` only joins them: the functions of `red_sync.Game`.
4. Keep `move_` and `state` of `client.blood`, and change the drawing and the page.

## Limits

- 8 players per room, 256 rooms and 1,000 connections, which are the defaults of red-sync. Names have up to 12 characters, and repeated ones get a number.
- The names filter is for English and has no list of everything: somebody will find a way around it.
- Strangers meet only if they are there at the same time. Until then, bots play with who is alone.
- A cut player has 10 seconds to come back to the same seat. Reloading the page loses it.
- The font of the pond has only Latin letters: other alphabets show `?` over the player. The table of scores shows them well.
- Nobody has tried it yet on a real phone.
