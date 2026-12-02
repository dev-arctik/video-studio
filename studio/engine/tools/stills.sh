#!/usr/bin/env bash
# tools/stills.sh
# QA helper: pulls six stills per final MP4 (renders/<id>.mp4) at hand-picked moments into check/, plus one tiled
# image per video (check/<id>-stills.png) so each film can be inspected in a single look. Usage: bash tools/stills.sh
cd "$(dirname "$0")/.." || exit 1
times() { case "$1" in A) echo "0.5 3.5 8.0 11.5 12.8 14.5";; B) echo "0.1 2.3 7.5 9.6 10.5 11.8";; C) echo "0.6 3.5 7.0 10.5 12.3 14.6";;
  D) echo "0.4 2.8 4.6 6.5 9.2 11.8";; E) echo "0.0 3.0 7.5 10.8 11.9 14.5";; esac; }   # macOS bash 3: no associative arrays
for f in A B C D E; do
  fs=()
  for t in $(times $f); do o="check/$f-t$t.png"; ffmpeg -v error -y -ss "$t" -i "renders/$f.mp4" -frames:v 1 "$o"; fs+=("$o"); done
  bash tools/tile.sh "check/$f-stills.png" "${fs[@]}" > /dev/null
done
ls check/*-stills.png
