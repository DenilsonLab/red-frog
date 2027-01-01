# Guide to Frog Hunt

**English** · [Español](GUIDE.es.md)

How to play, how to start it on your computer, how to play with friends, and how to change it.

## How to play

1. Write your name, up to 12 letters, and choose **Create a room**.
2. Send the 4 letters of the room to your friends, or the link of **Copy link**. They write the code and choose **Join**.
3. With two players or more, anybody can choose **Start**. Before that you can walk around and try your net.

| | Computer | Phone |
|---|---|---|
| Move | Arrows, or W A S D | The circle on the left |
| Throw the net | Space bar | The **Net** button |

The net lands in front of you, where the dashed circle is, and takes one second to be ready again. The dashed circle comes back when it is.

- A green frog is 1 point. A golden one is 3, and it is faster and sees you from farther away.
- Frogs jump away when you come near, and then rest for a moment. That is the time to throw.
- One net can catch several frogs.
- A match is 90 seconds. Then you see who won, and **Play again** starts another one in the same room.

If your connection is cut, you have 10 seconds to come back, and the page tries by itself. Don't reload it: that gives you a new seat with 0 points.

## Start it on your computer

You need [Blood](https://github.com/anomalyco/blood/releases/tag/v0.0.29) 0.0.29, Python 3, and access with git to [red-sync](https://github.com/DenilsonLab/red-sync), which is private. These steps were tried on Linux.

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

Other computers can only connect with a certificate. You also need [red-https](https://github.com/DenilsonLab/red-https), private too, in a folder next to this one, and OpenSSL. Build it once:

```bash
(cd ../red-https && blood build red_https.main --release -o out/red-https)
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
     --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://$IP:9443"
   ```

5. Send `out/cert/ca.pem` to each friend. **Never send `key.pem`.** Each device must trust it before it can play: accepting the warning of the page isn't enough, because the match server can't show one.
   - Chromium or Chrome on Linux: `mkdir -p ~/.pki/nssdb`, and then `certutil -d sql:$HOME/.pki/nssdb -A -t C,, -n red-frog -i ca.pem`.
   - Windows, macOS, Android, iPhone and Firefox: import it as a trusted authority in the settings of the system or the browser. We haven't tried these.
6. Everybody opens `https://192.168.1.20:8443`, with your address.

If it doesn't open, look at the firewall of your computer: it must let in ports 8443 and 9443. The certificate lasts 90 days. When you finish, your friends can remove it from their devices.

### On the internet

> Tried only on one computer, with a made-up domain. Nobody has put it on the internet yet.

You need a server with a domain and a real certificate for it, such as one of Let's Encrypt. With a real one, nobody has to trust anything. Open ports 443 and 9443, and write your domain, and where your certificate is:

```bash
out/red-frog --public --cert fullchain.pem --key privkey.pem
```

```bash
../red-https/out/red-https --public --port 443 --root out/web --cert fullchain.pem --key privkey.pem \
  --csp "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://frogs.example:9443"
```

Know this before you do it:

- Port 443 needs permission from the system. Without it, use 8443 and write it in the address.
- Certificates are read at the start. When yours is renewed, restart both programs. That ends the matches.
- Anybody who has the address can create rooms, and there is no limit for each person.
- Blood and its TLS layer are young, and nobody has audited them.

## Change the game

After each change, run `./build.sh`, and start `out/red-frog` and the page again. Everybody must reload the page.

| To get | In | Change | To |
|---|---|---|---|
| Matches of 60 seconds | `pond/pond.blood` | `MATCH: u64 = 90 * 30` | `MATCH: u64 = 60 * 30` |
| Green frogs of 2 points and golden ones of 5 | `pond/pond.blood` | `if f.gold { 3 } else { 1 }` | `if f.gold { 5 } else { 2 }` |
| About twice as many golden frogs | `pond/pond.blood` | `p.roll(6) == 0` | `p.roll(3) == 0` |
| Faster hunters | `pond/pond.blood` | `SPEED: i64 = 40` | `SPEED: i64 = 60` |
| Red frogs in place of green | `client/draw.blood` | `c(122, 200, 62), c(196, 240, 130), c(28, 78, 36)` | `c(230, 90, 60), c(255, 170, 140), c(90, 20, 20)` |
| Another text on a button | `web/index.html` | `Create a room` | What you want |
| A darker page around the pond | `web/style.css` | `--deep: #1a5c68` | `--deep: #0d3038` |

The color of each player is in two places, and both must be the same: `RIBBONS` in `client/draw.blood`, and `RIBBONS` in `web/game.js`.

`blood test pond/ client/` checks the rules. After you change the length or the points it fails where the old value is written: put the new one in `pond/pond_tests.blood`.

For the rest, such as the net, the number of frogs or the number of players, look at the tables of [the skill](../skills/red-frog/SKILL.md). An AI agent can use it too.

## If something goes wrong

| You see | What to do |
|---|---|
| "Can’t reach the match server." | Is `out/red-frog` running? With certificates: does this device trust `ca.pem`, and does `connect-src` have your address? |
| Only the background, without a menu | Open it from a web server and not as a file. With red-https, check the line of `--csp` |
| "There is no room with that code." | Rooms end when everybody leaves, or when the server stops |
| "That room is full. It holds 8." | Create another room |
| "is the port in use?" | The program is already running in another terminal |
| A name with `?` over the player | The letters of the pond are only Latin ones. The name is right in the list above |
