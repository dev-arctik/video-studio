#!/usr/bin/env bash
# tools/render.sh
# Renders films with the skill's harness (seek every frame → ffmpeg, score muxed from renderAudio) into renders/raw/,
# then masters loudness with the shared mixer (--keep-audio, no cues) into renders/. One browser per invocation.
# Usage: bash tools/render.sh A C E   (run two invocations at most in parallel)
cd "$(dirname "$0")/.." || exit 1
export CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
node build.mjs "$@" > /dev/null || exit 1
for f in "$@"; do
  t0=$(date +%s)
  node harness/render.mjs works/$f/index.html --format 9x16 --fps 30 --out renders/raw/$f.mp4 2>&1 | tr '\r' '\n' | tail -2
  node ../../shared/sound/mix.mjs renders/raw/$f.mp4 renders/$f.mp4 --keep-audio
  echo "TIME $f $(( $(date +%s) - t0 ))s"
done
