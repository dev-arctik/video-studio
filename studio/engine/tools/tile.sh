#!/usr/bin/env bash
# tools/tile.sh
# Joins several PNG stills side by side (each scaled to 420 px wide) into one image, so a set of frames can be
# inspected in a single look. Usage: bash tools/tile.sh out.png a.png b.png ...
set -e
out="$1"; shift; n=$#; ins=(); fl=""
i=0; for f in "$@"; do ins+=(-i "$f"); fl+="[$i:v]scale=420:-2[v$i];"; i=$((i+1)); done
st=""; for ((j=0;j<n;j++)); do st+="[v$j]"; done
ffmpeg -v error -y "${ins[@]}" -filter_complex "${fl}${st}hstack=inputs=$n" "$out"
echo "$out"
