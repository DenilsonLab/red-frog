# Put Red Frog Hunt in a small server

**English** · [Español](SERVER.es.md)

For a server that you share with other projects. The game goes in on its own, with a limit, and comes out with one command. A tunnel of Cloudflare brings the players.

```
players ──► Cloudflare ──► tunnel ──► page (red-https)
                              └─────► matches (red-frog)
```

- **No port is opened**, and your web server isn't touched: the tunnel calls out. Nobody sees the address of your server.
- **It can take at most** 60% of one processor, 320 MB of memory and 20 rooms (160 players). At rest it uses about 15 MB. When the server is busy, your other projects go first.
- **It is on its own.** The game and the page can't see the files or the programs of the others, write on the disk, or connect to anything.

You need:

- a server with systemd, on x86-64 (Intel or AMD), with Ubuntu 22.04, Debian 12 or newer,
- a domain in Cloudflare. The free plan is enough.

## 1. Make the package

On your computer, with what [the guide](GUIDE.md#play-with-friends) asks for and red-https in the folder next to this one:

```bash
deploy/pack.sh
```

It makes `out/red-frog-server.tar.gz`, of about 5 MB. Nothing is compiled in the server.

## 2. Prepare Cloudflare

Here the address is `frogs.example`: write yours.

1. In the [dashboard](https://dash.cloudflare.com/?to=/:account/tunnels), **Networking → Tunnels**, create a tunnel called `red-frog`.
2. Add two routes to it, in this order, both for `frogs.example`:

   | Path | Service | More settings |
   |---|---|---|
   | `^/play$` | `http://127.0.0.1:19443` | |
   | (empty) | `https://127.0.0.1:18443` | Origin server name: `localhost`. Certificate authority pool: `/cert.pem` |

3. In your domain, **Rules → Redirect Rules**, send `http://frogs.example` to `https://frogs.example`.
4. Copy the token of the tunnel, in its **Overview** tab. It is a password: whoever has it can answer in place of your server.

## 3. Install

Copy the package to the server, from your computer:

```bash
scp red-frog-server.tar.gz root@YOUR_SERVER:
```

In the server:

```bash
tar xzf red-frog-server.tar.gz
```

```bash
cd red-frog-server && sudo ./install.sh frogs.example
```

It asks for the token, downloads `cloudflared` from Cloudflare, and checks each part. At the end it says `Play on https://frogs.example`.

If it stops halfway, run it again: it goes on with what there is.

## Bring it up to date

Make the package again, and repeat step 3: copy it, unpack it and run `install.sh` with the same address. It keeps the token and your limits, and doesn't touch Cloudflare. The matches of that moment end. Who has the page open must reload it.

## Look after it

| To | Run |
|---|---|
| See if it works | `systemctl status 'red-frog*'` |
| See what it uses | `systemd-cgtop frogs.slice` |
| Read its messages | `journalctl -u red-frog -u red-frog-page -u red-frog-tunnel -n 50` |
| Start it again. It ends the matches | `sudo systemctl restart red-frog` |
| Stop all of it | `sudo systemctl stop red-frog red-frog-page red-frog-tunnel` |
| Change the token | `sudo rm /etc/red-frog/token`, and `install.sh` again |
| Take it out | `sudo ./install.sh --remove`. Then delete the tunnel and its address in Cloudflare |

### Change the limits

```bash
sudo systemctl edit frogs.slice
```

Write only what changes, such as a whole processor:

```ini
[Slice]
CPUQuota=100%
```

For the rooms, or the players from one address, run `sudo systemctl edit red-frog`. The empty line is needed:

```ini
[Service]
ExecStart=
ExecStart=/red-frog --port 19443 --proxy 127.0.0.1 --rooms 40 --per-address 128
```

Then `sudo systemctl restart red-frog`. These changes stay when you update.

## If something goes wrong

| What you see | What to do |
|---|---|
| `port 18443 is taken by another program` | See which one: `sudo ss -ltnp 'sport = :18443'` |
| `the tunnel doesn't connect` | Is the token right? Does a firewall stop port 7844 on the way out? |
| The browser says error 1033 or 530 | The tunnel is down: `systemctl status red-frog-tunnel` |
| The browser says error 502 | The page is down, or the second route isn't as in step 2 |
| "Can’t reach the match server." | The first route isn't as in step 2, or it isn't the first |
| "The server is full", or matches that stop and go | It reached its limit: see [Change the limits](#change-the-limits) |

## What was tried, and what wasn't

It was installed in virtual machines with Ubuntu 22.04, Ubuntu 24.04 and Debian 12, with 2 processors and 1 GB: the limits, the isolation, a match in two browsers, and taking it out. The connection of the tunnel couldn't be tried there, nor how much processor `cloudflared` needs with many players.

- The game can't connect to anything. The tunnel can: it needs the internet, and it can also reach the other programs of the server through the network. Whoever controls your Cloudflare account can use that.
- All the programs of the server share one Linux. For more separation than this, use another server.
