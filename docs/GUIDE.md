# Guide to Red Frog Hunt

**English** · [Español](GUIDE.es.md)

How to play, how to start it on your computer, how to play with friends, and how to change it.

## How to play

Write your name, up to 12 letters. Then:

- **Play with anyone** takes you to a room with other people. With two players the match starts by itself in 10 seconds, and the next one 12 seconds after each end. If nobody comes in 5 seconds, two bots play with you, and go on until somebody comes. Their names start with "Bot". Who joins takes the place of the one with fewest points, and with two people the next match has no bots.
- **Create a room for friends** makes a room that only people with its link or its 6 letters can find. Who opens the link only has to write a name and choose **Join room**. You are the host: with two players or more, only you can choose **Start**. If you leave, the host is who has been there the longest.

You can wait in another tab: its title says who joined, and there is a sound.

Before a match you can walk around and try your net. It is a warm-up: you can catch frogs, but points start with the match. **Leave** takes you out at any moment: in a match, press it twice, and you lose your points.

Names with bad words in English aren't allowed, also written with numbers, spaces or repeated letters. No list has them all.

| | Computer | Phone |
|---|---|---|
| Move | Arrows, or W A S D | Put a finger anywhere on the left half and slide it, in any direction |
| Throw the net | Space bar, or aim and click with the mouse | Touch anywhere on the right half |
| Dash | E, or the right button of the mouse | The **Dash** button, next to the net |

The net lands in front of you, where the dashed circle is, and takes one second to be ready again. The dashed circle comes back when it is. With the mouse, the circle goes around you towards the pointer, while you walk any other way. The net reaches the same.

You can hold the button to throw once per second, and nobody can throw faster: the server counts that second. Aiming gives many more points than throwing all the time.

A dash takes you where you walk, three times as fast, for a quarter of a second. If you stand, it goes towards the mouse, or where you look. The bar under your feet fills in 4 seconds, and then you can dash again. Rocks and logs still stop you, and you can throw the net at the same time.

The button at the top right, or the M key, turns off the sounds and the music, and your browser remembers it.

- A red frog is 1 point. A golden one is 3, and it is faster and sees you from farther away.
- Frogs jump away when you come near, and then rest for a moment. That is the time to throw.
- One net can catch several frogs. Half of the body under it is enough, and what counts is what you saw when it fell, also with a slow connection.
- Rocks, logs, bushes and lanterns are in the way: go around them. Frogs can jump on them, and your net reaches them there.
- You run on planks, and go slowly among reeds.
- If there are two whirlpools, one takes you to the other. To use it again, walk out first.
- The table at the side has the points of this match, in order. It goes away when the match ends.
- A match is 90 seconds. Then you see who won, dancing with a crown over the table, and the host can start another one in the same room, in another pond, with **Play again**.

If your connection is cut, you have 10 seconds to come back, and the page tries by itself. Don't reload it: that gives you a new seat with 0 points. If you press nothing for 5 minutes, you lose your seat.

## Start it on your computer

You need [Blood](https://github.com/anomalyco/blood/releases/tag/v0.0.29) 0.0.29, Python 3 and git. These steps were tried on Linux.

```bash
./build.sh
out/red-frog
```

In another terminal:

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory out/web
```

Open <http://localhost:8000>. To see it work on your own, open it in two windows: one creates the room and the other joins. `Ctrl` + `C` stops each program.

Any other web server works if it uses `http://localhost`. Opening `index.html` as a file doesn't.

## Play with friends

Other computers can only connect with a certificate. You also need [red-https](https://github.com/DenilsonLab/red-https) in a folder next to this one, and OpenSSL. Build it once:

```bash
(cd ../red-https && blood build red_https_cli.main --release -o out/red-https)
```

### On the same network

> These steps were tried on one computer, through its network address. Nobody has tried them yet with a second computer or a real phone.

1. Find the address of your computer: `hostname -I` on Linux. Here it is `192.168.1.20`: write yours.

   ```bash
   IP=192.168.1.20
   ```

2. Make a certificate for that address:

   ```bash
   sed "s/IP:127.0.0.1/IP:127.0.0.1,IP:$IP/" ../red-https/scripts/dev-cert.sh | sh -s out/cert
   ```

3. Start the match server:

   ```bash
   out/red-frog --public --cert out/cert/cert.pem --key out/cert/key.pem
   ```

4. In another terminal, write `IP=` again, and start the page:

   ```bash
   ../red-https/out/red-https --public --root out/web --cert out/cert/cert.pem --key out/cert/key.pem \
     --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://$IP:9443; require-trusted-types-for 'script'; trusted-types 'none'"
   ```

5. Send `out/cert/ca.pem` to each friend. **Never send `key.pem`.** Each device must trust it before it can play: accepting the warning of the page isn't enough, because the match server can't show one.
   - Chromium or Chrome on Linux: `mkdir -p ~/.pki/nssdb`, and then `certutil -d sql:$HOME/.pki/nssdb -A -t C,, -n red-frog -i ca.pem`.
   - Windows, macOS, Android, iPhone and Firefox: import it as a trusted authority in the settings of the system or the browser. We haven't tried these.
6. Everybody opens `https://192.168.1.20:8443`, with your address.

If it doesn't open, look at the firewall of your computer: it must let in ports 8443 and 9443. The certificate lasts 90 days. When you finish, your friends can remove it from their devices.

### On the internet

**For a small server, or one that you share with other projects, use [a tunnel of Cloudflare](SERVER.md).** It is less work, and it doesn't touch your web server. What follows is for a server of its own, with nginx.

> `tests/deploy.mjs` tries the files of [`deploy/`](../deploy) on one computer: a match in two browsers through nginx, and the limits. The services were tried in a virtual machine.

nginx goes in front, with the real certificate. The page and the match server stay behind it, closed to the outside. You need a Linux server with systemd, nginx and nftables, a domain, ports 80 and 443 open, and a certificate of Let's Encrypt for the domain.

Write your domain in place of `frogs.example`:

```bash
deploy/pack.sh
../red-https/scripts/dev-cert.sh out/cert
DOMAIN=frogs.example
mkdir -p out/deploy
for f in nginx.conf red-frog.service red-frog-page.service; do sed "s/frogs\.example/$DOMAIN/g" deploy/$f > out/deploy/$f; done
```

```bash
sudo mkdir -p /opt/red-frog /etc/red-frog
(cd out/red-frog-server && sudo cp -r red-frog red-https web lib lib64 /opt/red-frog/)
sudo install -m 644 out/cert/cert.pem out/cert/ca.pem /etc/red-frog/
sudo install -m 600 out/cert/key.pem /etc/red-frog/
sudo cp out/deploy/*.service deploy/frogs.slice /etc/systemd/system/
sudo cp out/deploy/nginx.conf /etc/nginx/conf.d/red-frog.conf
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now red-frog red-frog-page
sudo nginx -t && sudo systemctl reload nginx
sudo nft -f deploy/limits.nft
```

What each file does:

| File | What for |
|---|---|
| `nginx.conf` | The certificate, and who each visitor is. Puts the page in `/` and the matches in `/play` |
| `red-frog.service`, `red-frog-page.service` | Start both programs with the machine, and again if they end. They only see `/opt/red-frog`, and can't write or connect to anything |
| `frogs.slice` | What both can take: 60% of one processor and 320 MB. For a server of its own, raise it |
| `limits.nft` | At most 64 connections from each address, also the silent ones, which nginx doesn't count |

Know this before you do it:

- **Load `limits.nft` after each restart of the machine**, or include it in `/etc/nftables.conf`.
- There are 20 rooms: change `--rooms` in `red-frog.service`. Each address can have 32 players and 8 rooms. A school or an office shares one address: for more, add `--per-address 128` to `red-frog.service`, and raise the 64 of `nginx.conf` and of `limits.nft`.
- Each player uses two connections of nginx. Its usual `worker_connections 768` is enough for about 380 players for each of its processes.
- The certificate between nginx and the page lasts 90 days. Before that, run `dev-cert.sh`, copy its three files again, restart `red-frog-page` and reload nginx.
- A restart of `red-frog` ends the matches.
- This stops one computer that wants to do harm, and not thousands at once. For that, put a service such as Cloudflare in front.
- Blood and its TLS layer are young, and nobody has audited them.

## Change the game

After each change, run `./build.sh`, and start `out/red-frog` and the page again. Everybody must reload the page: each file is asked for with its hash, so nobody gets an old one.

| To get | In | Change | To |
|---|---|---|---|
| Matches of 60 seconds | `pond/pond.blood` | `MATCH: u64 = 90 * 30` | `MATCH: u64 = 60 * 30` |
| Red frogs of 2 points and golden ones of 5 | `pond/pond.blood` | `if f.gold { 3 } else { 1 }` | `if f.gold { 5 } else { 2 }` |
| About twice as many golden frogs | `pond/pond.blood` | `p.roll(6) == 0` | `p.roll(3) == 0` |
| Faster hunters | `pond/pond.blood` | `SPEED: i64 = 40` | `SPEED: i64 = 60` |
| Green frogs in the first look | `client/theme.blood` | `frog: hex(0xd94e4e)` | `frog: hex(0x7ac83e)` |
| Maps with fewer things in the way | `pond/map.blood` | `let wanted = 6 + dice.roll(4)` | `let wanted = 2 + dice.roll(3)` |
| Another text on a button | `web/index.html` | `Create a room for friends` | What you want |

The colors of the four looks, also the ones of the players and of the page, are in `client/theme.blood`.

`blood test pond/ client/ --release` checks the rules. After you change the length or the points it fails where the old value is written: put the new one in `pond/pond_tests.blood`.

For the rest, such as the net, the number of frogs or the number of players, look at the tables of [the skill](../skills/red-frog/SKILL.md). An AI agent can use it too.

## If something goes wrong

| You see | What to do |
|---|---|
| "Can’t reach the match server." | Is `out/red-frog` running? With certificates: does this device trust `ca.pem`, and does `connect-src` have your address? |
| Only the background, without a menu | Open it from a web server and not as a file. With red-https, check the line of `--csp` |
| "There is no room with that code." | Rooms end when everybody leaves, or when the server stops |
| "That room is full. It holds 8." | Create another room |
| "Choose another name. That one has a word we don’t allow." | Use another name. If yours is a good one, add it to `FINE` in `pond/names.blood` |
| "Too many tries, or too many rooms. Wait a minute." | Too many wrong codes or rooms from your address, which you may share with others. Wait, or see `--per-address` in [the skill](../skills/red-frog/SKILL.md) |
| "is the port in use?" | The program is already running in another terminal |
| A name with `?` over the player | The letters of the pond are only Latin ones. The name is right in the table |
