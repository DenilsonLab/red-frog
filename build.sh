#!/bin/sh
# Builds the page (out/web) and the match server (out/red-frog). With an address, such as
# ./build.sh /play, the page looks for the match server there.
set -e
cd "$(dirname "$0")"
mkdir -p out/web
blood build client --target wasm32-unknown-unknown --emit cdylib --release -o out/web/hunt.wasm
blood build red_frog.main --release -o out/red-frog
cp web/* out/web/
if [ -n "$1" ]; then sed "s|name=\"red-sync\" content=\"\"|name=\"red-sync\" content=\"$1\"|" web/index.html > out/web/index.html; fi
