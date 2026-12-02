#!/usr/bin/env bash
# tools/gates.sh
# Runs the skill's automated gates (verify, audio --twice, lint) on the given films in 9:16, one browser at a time.
# Usage: bash tools/gates.sh A B C D E   (run from the lane folder; rebuilds works/ first)
cd "$(dirname "$0")/.." || exit 1
export CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
node build.mjs "$@" > /dev/null || exit 1
for f in "$@"; do
  echo "===== $f"
  node harness/verify.mjs works/$f/index.html --format 9x16 2>&1 | tail -1
  node harness/audio.mjs works/$f/index.html --twice 2>&1 | grep -E "twice|FAIL|wrote" | sed "s|out/score.wav|score|"
  node harness/lint.mjs works/$f/index.html --format 9x16 --json out/lint-$f.json 2>&1 | grep -E "^\| [a-z]|FAIL|miss|WARN |lint:" | grep -v "| PASS |"
done
