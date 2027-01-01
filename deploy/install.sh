#!/bin/sh
# Puts the game in a server, behind a tunnel of Cloudflare, or brings it up to date:
#   sudo ./install.sh frogs.example
# It only writes in /opt/red-frog, /etc/red-frog and its own files of /etc/systemd/system.
# To take all of it out: sudo ./install.sh --remove
set -eu
cd "$(dirname "$0")"
opt=/opt/red-frog etc=/etc/red-frog units=/etc/systemd/system
services="red-frog.service red-frog-page.service red-frog-tunnel.service"
stop() { echo "install.sh: $*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || stop "run it with sudo"
if [ "${1:-}" = --remove ]; then
  systemctl disable --now $services 2> /dev/null || true
  systemctl stop frogs.slice 2> /dev/null || true
  for unit in $services frogs.slice; do rm -rf "$units/$unit" "$units/$unit.d"; done
  rm -rf "$opt" "$etc"
  systemctl daemon-reload
  echo "The game is out. Its tunnel and its address are still in Cloudflare."
  exit
fi

domain="${1:-}"
case "$domain" in
  *[!a-z0-9.-]* | "" | .* | *. | -*) stop "write the address of the game: sudo ./install.sh frogs.example" ;;
  *.*) ;;
  *) stop "write the whole address, such as frogs.example" ;;
esac
for tool in curl openssl ss systemctl; do command -v $tool > /dev/null || stop "$tool is missing"; done
[ "$(uname -m)" = x86_64 ] || stop "these programs are for x86-64, and this computer is $(uname -m)"
version="$(systemctl --version | sed -n '1s/^systemd \([0-9]*\).*/\1/p')"
[ "${version:-0}" -ge 249 ] || stop "systemd 249 or newer is needed: Ubuntu 22.04, Debian 12"
for port in 18443 19443 19444; do
  if ss -Hltn "sport = :$port" | grep -q . && ! systemctl is-active -q frogs.slice; then stop "port $port is taken by another program"; fi
done

new="$(mktemp -d)"
trap 'rm -rf "$new"' EXIT
if [ ! -s "$etc/token" ]; then
  printf 'Paste the token of the tunnel, or the whole command of Cloudflare (it is not shown): '
  if [ -t 0 ]; then stty -echo; trap 'stty echo; rm -rf "$new"' EXIT; fi
  read -r line || true
  if [ -t 0 ]; then stty echo; fi
  echo
  (umask 077; printf '%s' "$line" | grep -o 'eyJ[A-Za-z0-9+/=_-]*' | head -n 1 | tr -d '\n' > "$new/token")
  [ -s "$new/token" ] || stop "that isn't a token: it starts with eyJ"
fi
echo "Downloading cloudflared"
curl -fsSL --retry 3 -o "$new/cloudflared" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
chmod 755 "$new/cloudflared"
"$new/cloudflared" --version

install -d -m 755 "$opt"
install -d -m 700 "$etc"
if [ -f "$new/token" ]; then install -m 600 "$new/token" "$etc/token"; fi
# Only for the way from the tunnel to the page, inside this computer.
if [ ! -s "$etc/key.pem" ]; then
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -noenc -days 3650 -subj "/CN=localhost" \
    -addext "basicConstraints=critical,CA:FALSE" -addext "subjectAltName=DNS:localhost" \
    -keyout "$etc/key.pem" -out "$etc/cert.pem" 2> "$new/log" || { cat "$new/log" >&2; stop "openssl failed"; }
fi
# New files and then a change of name, because a program in use can't be written over.
for program in red-frog red-https "$new/cloudflared"; do
  name="$(basename "$program")"
  install -m 755 "$program" "$opt/$name.new"
  mv "$opt/$name.new" "$opt/$name"
done
for folder in web lib lib64; do
  rm -rf "${opt:?}/$folder.new"
  cp -r "$folder" "$opt/$folder.new"
  # Links that people share need the whole address of their picture.
  if [ "$folder" = web ]; then sed -i "s|content=\"share.png|content=\"https://$domain/share.png|" "$opt/web.new/index.html"; fi
  rm -rf "${opt:?}/$folder"
  mv "$opt/$folder.new" "$opt/$folder"
done
install -m 644 "$etc/cert.pem" "$opt/cert.pem"
chmod -R u=rwX,go=rX "$opt"
for unit in $services frogs.slice; do sed "s/frogs\.example/$domain/g" "$unit" > "$units/$unit"; chmod 644 "$units/$unit"; done
systemctl daemon-reload
systemctl enable -q $services
systemctl restart $services

tries() { n="$1"; shift; while ! "$@" > /dev/null 2>&1; do n=$((n - 1)); [ "$n" -gt 0 ] || return 1; sleep 1; done; }
page() { curl -fs --noproxy '*' --max-time 2 --cacert "$etc/cert.pem" --resolve localhost:18443:127.0.0.1 https://localhost:18443/; }
match() {
  curl -s --noproxy '*' --max-time 2 -o /dev/null -w '%{http_code}' -H "Host: $domain" -H "Origin: https://$domain" -H 'X-Forwarded-For: 192.0.2.1' \
    -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
    http://127.0.0.1:19443/play | grep -q 101
}
tunnel() { curl -fs --noproxy '*' --max-time 2 http://127.0.0.1:19444/ready; }
fault() { journalctl -n 15 --no-pager -o cat -u "$1" >&2; stop "$2"; }
tries 10 page || fault red-frog-page "the page doesn't answer"
tries 10 match || fault red-frog "the match server doesn't answer"
echo "The page and the match server answer."
tries 40 tunnel || fault red-frog-tunnel "the tunnel doesn't connect: is the token right, and can this computer reach port 7844 outside?"
echo "The tunnel is connected. Play on https://$domain"
