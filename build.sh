#!/bin/sh
# Builds the page (out/web) and the match server (out/red-frog).
set -e
cd "$(dirname "$0")"
mkdir -p out/web
blood build client --target wasm32-unknown-unknown --emit cdylib --release -o out/web/hunt.wasm
blood build red_frog.main --release -o out/red-frog
cp web/* out/web/
