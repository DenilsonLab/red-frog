#!/bin/sh
# Builds the page (out/web) and the match server (out/red-frog). With an address, such as
# ./build.sh /play, the page looks for the match server there.
set -e
cd "$(dirname "$0")"
rm -rf out/web
mkdir -p out/web
blood build client --target wasm32-unknown-unknown --emit cdylib --release -o out/web/hunt.wasm
blood build red_frog.main --release -o out/red-frog
cp web/* out/web/
cd out/web
# Each file is asked for with a piece of its hash, so that nobody plays with half of an old version:
# browsers and Cloudflare keep the files for hours. First the files that others ask for.
stamp() { # file, and who asks for it
	sum=$(sha256sum "$1" | cut -c1-10)
	sed -i "s|\([\"(/]\)$1\([\")]\)|\1$1?v=$sum\2|g" "$2"
	grep -q "$1?v=$sum" "$2"
}
stamp hunt.wasm game.js
stamp red-sync.js game.js
stamp sound.js game.js
stamp jersey.woff2 style.css
stamp style.css index.html
stamp game.js index.html
stamp icon.svg index.html
stamp share.png index.html
if [ -n "$1" ]; then sed -i "s|name=\"red-sync\" content=\"\"|name=\"red-sync\" content=\"$1\"|" index.html; fi
