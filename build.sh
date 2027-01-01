#!/bin/sh
# Builds the page (out/web) and the match server (out/caza-ranas).
set -e
cd "$(dirname "$0")"
mkdir -p out/web
blood build client --target wasm32-unknown-unknown --emit cdylib --release -o out/web/hunt.wasm
blood build caza_ranas.main --release -o out/caza-ranas
cp web/* out/web/
