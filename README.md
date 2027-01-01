# red-frog

**English** · [Español](README.es.md)

A frog hunt for 2 to 8 players in the same pond, on a computer or a phone. Written in [Blood](https://blood-lang.org).

![Three hunters with straw hats among frogs and lily pads](docs/match.png)

Each player has a net that recharges in a second. A green frog is 1 point, and a golden one, faster, is 3. After 90 seconds, whoever has more points wins. Create a room, share its code, and start when there are at least two.

- [Guide](docs/GUIDE.md): how to play, with friends too, and how to change the game.
- [Skill](skills/red-frog/SKILL.md): the same for AI agents, and for starting another game from this one.

## Play

You need Blood 0.0.29, access to [red-sync](https://github.com/DenilsonLab/red-sync), and [red-https](https://github.com/DenilsonLab/red-https) next to this folder and already built.

```bash
./build.sh
../red-https/scripts/dev-cert.sh out/cert
out/red-frog --cert out/cert/cert.pem --key out/cert/key.pem
```

In another terminal:

```bash
../red-https/out/red-https --root out/web --cert out/cert/cert.pem --key out/cert/key.pem \
  --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://localhost:9443"
```

Trust `out/cert/ca.pem` in your system first: browsers don't let a page skip the warning for the match server. Then open <https://localhost:8443>.

Without certificates: run `out/red-frog` alone, and serve `out/web` with any `http://localhost` server.

For other computers, the [guide](docs/GUIDE.md#play-with-friends) has every step: on your network, and on the internet. To put it in a small server that you share with other projects, read [this other one](docs/SERVER.md).

## How it is made

| Folder | What it is |
|---|---|
| `pond/` | The rules, the same in the server and in the browser |
| `client/` | Prediction and drawing, compiled to WebAssembly |
| `server/` | The match server |
| `web/` | The page |
| `deploy/` | To put it on the internet: the package and its installer, systemd, nginx and the firewall |

Each piece is a project that you can use in others: [redraw](https://github.com/DenilsonLab/redraw) draws, [red-sync](https://github.com/DenilsonLab/red-sync) keeps the rooms together, and red-https serves the page.

## Tests

```bash
blood test pond/ client/
```

```bash
node tests/e2e.mjs
```

The second one plays a whole match between three browsers, with a cut and hostile clients. It needs Playwright and red-https. `tests/deploy.mjs` tries the files of `deploy/`, and `tests/load.mjs` fills rooms with players.
