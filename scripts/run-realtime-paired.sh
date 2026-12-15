#!/usr/bin/env bash
# Freeze the code for both arms so later UI edits cannot change this experiment.
set -euo pipefail
cd "$(dirname "$0")/.."
PAIR_OUT="$(realpath -m "${1:-data/autoplay-realtime-paired-20261121}")"
mkdir -p "$PAIR_OUT"
if [[ -e "$PAIR_OUT/source" ]]; then
  echo 'Output already has a source snapshot; use a fresh directory.' >&2
  exit 1
fi
PAIR_SOURCE="$PAIR_OUT/source"
mkdir -p "$PAIR_SOURCE/public"
cp server.js package.json "$PAIR_SOURCE/"
cp -a src tests "$PAIR_SOURCE/"
cp public/index.html public/*.mp3 "$PAIR_SOURCE/public/"
cp -a public/vendor public/models "$PAIR_SOURCE/public/"
ln -s "$PWD/public/assets" "$PAIR_SOURCE/public/assets"
ln -s "$PWD/node_modules" "$PAIR_SOURCE/node_modules"
cd "$PAIR_SOURCE"
node tests/tools/autoplay-batch.js --runs 1 --concurrency 2 --clock real --until 50 --damage 1 --label realtime-paired-baseline --out "$PAIR_OUT/baseline"
node tests/tools/autoplay-batch.js --runs 1 --concurrency 2 --clock real --until 50 --damage 0.95 --label realtime-paired-damage095 --out "$PAIR_OUT/damage095"
