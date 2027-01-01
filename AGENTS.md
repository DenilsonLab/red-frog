# Working on red-frog

Red Frog Hunt, a multiplayer 2D game in [Blood](https://github.com/anomalyco/blood) 0.0.29. To build it, run it or change a common thing, read [`skills/red-frog/SKILL.md`](skills/red-frog/SKILL.md) first.

## Folders

| Folder | What it is |
|---|---|
| `pond/` | The rules, the maps, and the state as bytes. Runs in the server and in the browser |
| `client/` | Prediction and drawing, compiled to WebAssembly |
| `server/` | The options, and the link with red-sync |
| `web/` | The page. `red-sync.js` is a copy of the one in red-sync |
| `deploy/` | For the internet: `pack.sh` and `install.sh`, systemd, nginx and the firewall |
| `tests/` | `e2e.mjs`, a match in real browsers; `rooms.mjs`, coming in, leaving and touch; `deploy.mjs`, a match through nginx; `load.mjs`, full rooms |
| `docs/`, `skills/` | The guides for people, and the skill for agents |
| `out/` | What `./build.sh` makes. Not in git |

## Before a commit

```bash
./build.sh
blood check pond client server
blood test pond/ client/ --release
NODE_PATH=$(npm root -g) node tests/rooms.mjs
NODE_PATH=$(npm root -g) node tests/e2e.mjs
```

The last one takes about two minutes, and needs red-https built in `../red-https` and Playwright. Run it when you touch `server/`, `web/`, `client/` or the bytes of `pond/wire.blood`. When you touch `deploy/`, the options or the connection, run `tests/deploy.mjs` too: it needs nginx, and root for the firewall. It doesn't start the services with systemd: try `install.sh` in a virtual machine, because systemd ignores in silence some of what it can't do.

## Rules

- Everything is in English: code, comments, tests, commits and what the game shows. Only the `.es.md` documents are in Spanish. When you change one document, change its pair.
- `pond/` uses only integers, and no clock or outside randomness. The server and the page must get the same result.
- The server decides. A page sends only what is pressed, and `Pond.input` must survive any bytes.
- A value that is in two places changes in both. The skill has the list.
- A new rule needs a test in `pond/pond_tests.blood`. A change in the maps needs `blood test pond/ -k "no map" --release --seeds 0:2000`, which looks at 80,000 of them.
- Colors are only in `client/theme.blood`: the page asks for them.
- Don't edit `web/red-sync.js` here: change it in red-sync, and copy it.
- Grants go only in the root `workspace.blood`. After you change a dependency, run `blood pkg lock` inside the member that has it, and commit `package.lock`.
- Never commit certificates or keys. `*.pem` and `out/` are ignored.
- Short and plain documents: say what was tried, and what wasn't.
