# red-frog

**English** · [Español](README.es.md)

Red Frog Hunt: 2 to 8 players catch frogs in the same pond, on a computer or a phone. Written in [Blood](https://blood-lang.org).

![Eight hunters with nets among red frogs, lily pads and bridges, and the table of points at their side](docs/match.png)

Each player has a net that recharges in a second, and a dash that recharges in four. A red frog is 1 point, and a golden one, faster, is 3. After 90 seconds, whoever has more points wins. Each match is in a new pond, made from a number: rocks, logs and bushes in the way, planks to run on, reeds that slow you down, and whirlpools that take you to the other side. Play with anyone who is there, or create a room, share its link, and start when there are at least two.

- [Guide](docs/GUIDE.md): how to play, with friends too, and how to change the game.
- [How it was made](docs/HOW-IT-WAS-MADE.md): the maps, the points that nobody can forge, and what Blood brings.
- [Skill](skills/red-frog/SKILL.md): the same for AI agents, and for starting another game from this one.

## Play

You need Blood 0.0.29, and [red-https](https://github.com/DenilsonLab/red-https) next to this folder and already built.

```bash
./build.sh
../red-https/scripts/dev-cert.sh out/cert
out/red-frog --cert out/cert/cert.pem --key out/cert/key.pem
```

In another terminal:

```bash
../red-https/out/red-https --root out/web --cert out/cert/cert.pem --key out/cert/key.pem \
  --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://localhost:9443; require-trusted-types-for 'script'; trusted-types 'none'"
```

Trust `out/cert/ca.pem` in your system first: browsers don't let a page skip the warning for the match server. Then open <https://localhost:8443>.

Without certificates: run `out/red-frog` alone, and serve `out/web` with any `http://localhost` server.

For other computers, the [guide](docs/GUIDE.md#play-with-friends) has every step: on your network, and on the internet. To put it in a small server that you share with other projects, read [this other one](docs/SERVER.md).

## How it is made

| Folder | What it is |
|---|---|
| `pond/` | The rules and the maps, the same in the server and in the browser |
| `client/` | Prediction and drawing, compiled to WebAssembly |
| `server/` | The match server |
| `web/` | The page |
| `deploy/` | To put it on the internet: the package and its installer, systemd, nginx and the firewall |

Each piece is a project that you can use in others: [redraw](https://github.com/DenilsonLab/redraw) draws, [red-sync](https://github.com/DenilsonLab/red-sync) keeps the rooms together, and red-https serves the page.

## Tests

```bash
blood test pond/ client/ --release
```

```bash
node tests/rooms.mjs
```

```bash
node tests/e2e.mjs
```

The second one comes in by a link, leaves, plays with strangers and uses two thumbs. The third one plays a whole match between four browsers, with a cut, hostile clients and a player who cheats. They need Playwright and red-https. `tests/deploy.mjs` tries the files of `deploy/`, and `tests/load.mjs` fills rooms with players.

## License

[MIT](LICENSE). The font of the page, Jersey, has [its own](web/jersey-license.txt).
