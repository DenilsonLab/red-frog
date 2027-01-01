#!/bin/sh
# Makes out/red-frog-server.tar.gz, with all that a server needs: nothing is compiled there.
# For Linux on x86-64.
set -e
cd "$(dirname "$0")/.."
https="${RED_HTTPS:-$(cd .. && pwd)/red-https}"
# Any processor since 2009, in place of only those with AVX2.
export BLOOD_CPU=x86-64-v2
./build.sh /play
dir=out/red-frog-server
rm -rf "$dir"
mkdir -p "$dir"
(cd "$https" && blood build red_https_cli.main --release -o "$OLDPWD/$dir/red-https")
cp -r out/red-frog out/web deploy/install.sh deploy/red-frog*.service deploy/frogs.slice "$dir/"
# The C library that they were built with. They don't see the one of the server, which may be older.
for lib in lib/x86_64-linux-gnu/libc.so.6 lib64/ld-linux-x86-64.so.2; do
  mkdir -p "$dir/$(dirname $lib)"
  cp -L "/$lib" "$dir/$lib"
done
tar -czf "$dir.tar.gz" --owner=0 --group=0 -C out red-frog-server
echo "$dir.tar.gz"
