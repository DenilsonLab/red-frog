# How Red Frog Hunt was made

**English** · [Español](HOW-IT-WAS-MADE.es.md)

The game is written in [Blood](https://blood-lang.org) from end to end: the server that sends the page, the one that runs the matches, the rules, the maps and every pixel of the pond. Only the buttons, the menu and the table of points are plain HTML, CSS and JavaScript. The page tells a shorter version of this, under the pond.

## Three programs, and each works alone

| Program | What it does |
|---|---|
| [red-https](https://github.com/DenilsonLab/red-https) | Sends the page over HTTPS. Its files are in memory from the start, so no request touches the disk |
| [red-sync](https://github.com/DenilsonLab/red-sync) | The rooms: codes, seats, encrypted connections and coming back after a cut. It knows nothing about frogs |
| red-frog | The frogs: rules, maps and drawing |

## A new pond for each match

The server sends one number of 32 bits, and each browser builds the same map from it, with the same code (`pond/map.blood`).

1. One of six shapes of water: a lake, a river, a lake with an island, islands, a marsh, or water nearly everywhere.
2. The planks that go with it: a pier, two bridges, two ways that cross.
3. What is in the way: rocks, logs, bushes and lanterns, 6 to 9 of them. There are always two free cells between them, so there is always a path.
4. In two of every three maps, two whirlpools far from each other.
5. Lilies, where frogs like to rest, and reeds near the shore.

Each thing has a limited number of tries to find its place, so making a map always ends. A map with few lilies is made again, at most three times.

A bad map would spoil a match, so a test looks for traps: a place without a way out, a frog that no net reaches, a player who starts inside of something. It went through 320,000 maps without finding one. We also broke the generator on purpose, to see that the test notices.

## Nobody waits alone

In a room for anybody, two bots play with who comes alone. They live in the rules of the server, in `pond/bots.blood`, and walk and throw with the same steps and the same second of recharge as people. They look at the pond only once or twice per second, and miss a little. Our first ones got 54 points per match; now one gets 13 and the other 3, so that people can win.

## Sounds without files

`web/sound.js` makes every sound in the browser, from waves and noise. The rules say what happened, such as a throw or a catch, and the page plays it. Your own throw sounds at once, without waiting for the server.

The music is four bars that go round, with drops that change each time. It has more rhythm during a match, and stops while you look at another tab. It is in the same key as the sounds, so a catch is always in tune.

## Points that nobody can forge

- A page sends which buttons are pressed, which way the net aims and which step of the pond it is showing, and nothing else. The server moves the hunters, decides what each net catches, and counts. No message says "I have 10 points".
- The number of the map says nothing about where the next frog will come out: they come from two different halves of the seed.
- What you see is a moment late, because it crosses the internet, and frogs run. So the server remembers the last steps, and a net takes what its hunter saw under it. It looks back 400 milliseconds at most: a page that lies about the moment can choose among those, and can't invent a frog.
- A net takes one second to be ready, and the server counts it. We sent it twice the moves, and moves in bursts, for 20 seconds: no seat threw more than 20 nets.
- A dash waits 4 seconds, and the server counts them too. It is three steps in one, each with its own check, so nobody goes through a rock.
- A name, a code or a link with HTML inside is shown as text. The page never makes HTML from text, and a policy tells the browser to refuse it if it ever tried. `tests/rooms.mjs` comes in with seven names like `<img src=x>`, and they are seen as they are, without making anything in the page.
- In `tests/e2e.mjs`, a player called Eve sends made-up states and points through her real connection during a whole match. She ends with 0.
- The table is only there during the match, and nothing is stored.

What remains open, as in any game, is a program that presses the buttons well for somebody. It would still have to play by the rules. In 40 simulated matches, one that walks at random and never stops throwing got 4 points per match, and one that aims got 25.

## What Blood brings

| What we use | What for |
|---|---|
| The same code for the processor of the server and for WebAssembly | The page runs your moves ahead of the server, with the same rules, collisions and map. Both always agree |
| `caps: []` in each package | `pond/`, `client/` and the library that draws use no disk, network or clock. If one tried, it wouldn't compile |
| Tests with `seed` and `std.Tape` | Random moves, maps and bytes. When one fails, Blood makes the case smaller and prints the command that repeats it |
| Checks that stay in the fast build | Going out of a list, or past the largest number, stops the program instead of writing over something else |
| Ownership, without a garbage collector | No pause in the middle of a frame, and a server that needs little memory |
| `needs` and `fails` in each function | You read in its first line what it touches and how it can fail |

### Next to other languages

| What this game needs | Blood | JavaScript | C | Go | Rust |
|---|---|---|---|---|---|
| The same rules on the server and in the page | Yes | Yes | Yes | Yes, carrying its runtime | Yes |
| No garbage collector | Yes | No | Yes | No | Yes |
| Stops when it goes out of a list | Yes | Gives `undefined` | No | Yes | Yes |
| Stops when a number overflows, in the fast build | Yes | Loses precision | No | No | Only if you turn it on |
| The compiler limits what each library can touch | Yes | No | No | No | No |
| Random tests that shrink the failure | In the language | With a library | With a library | In its tools | With a library |

This game could be written in any of them, and Rust comes closest. What Blood does is give all of it together, and from the start. We didn't write the game again in the others, so we don't say that it would be slower. And the others have what Blood doesn't: years of use, many libraries, and people who audited them.

## What it weighs

| | |
|---|---|
| Rules, maps and drawing for the browser | 254 KB, 79 compressed |
| To draw a frame with 8 hunters | 0.5 ms. A screen of 60 Hz gives 16 |
| To make a map and paint it | 12 ms, once for each match |
| The match server, with nobody playing | 3.5 MB of memory |
| The match server with 160 players in 20 rooms | 5 MB, and 3% of one processor |

Measured in a virtual machine with 4 processors: the browser part with Node 22, and the players from the same machine, without certificates. Your device will give other numbers.
