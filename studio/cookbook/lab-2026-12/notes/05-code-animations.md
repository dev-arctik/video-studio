<!--
  lanes/05-code-animations/NOTES.md
  Lane report for the code-animations skill test: what worked, what fought back, how the score was made, render times, verdict.
-->
# Lane 05 · code-animations — notes

## Status

| Video | Length / format | verify | audio --twice | lint 9:16 | review --check | Mastered loudness |
|---|---|---|---|---|---|---|
| A verse pair | 15.000 s, 1080×1920, 30 fps, 450 fr, AAC 48 k | ✅ OK | ✅ max 1 LSB | ✅ 0 FAIL (WARN density 37 words) | 🚫 only 16:9 lint (see below) | −14.0 LUFS, −1.4 dBTP |
| B who am I | 12.000 s, 360 fr | ✅ | ✅ | ✅ (WARN density 19) | 🚫 16:9 lint only | −15.1 LUFS, −1.1 dBTP |
| C coverings | 15.000 s, 450 fr | ✅ | ✅ | ✅ (WARN density 31) | 🚫 16:9 lint only | −14.0 LUFS, −1.3 dBTP |
| D logo | 12.000 s, 360 fr | ✅ | ✅ | ✅ 8/8 PASS | 🚫 16:9 lint only | −14.1 LUFS, −1.3 dBTP |
| E restless mind | 15.000 s, 450 fr | ✅ | ✅ | ✅ (WARN sync 5/6) | ✅ OK | −14.4 LUFS, −1.4 dBTP |

`qa.sh` on every final MP4: no blackdetect, no freezedetect hits, audio length = video length. Contact sheets at 4 samples/s are in `check/<id>-qa/`, six-still strips in `check/<id>-stills.png`; all were opened and looked at. All four brand fonts render (Cinzel small-caps, Nunito Sans, Noto Serif Italic for transliteration/quotes, diacritics ā ī ū ḥ ṛ ṣ ṇ correct); Amiri was not needed. All text sits inside the 220 / 420 / 60 px safe zone.

**Why review --check fails on A–D:** `harness/review.mjs` always runs lint with `--all-formats` (16:9 and 9:16). These films are laid out for 9:16 only (that is what the spec asks for), so on a 1920×1080 canvas text lands off-frame and lint FAILs safe-area in 16:9. The 9:16 rows are all PASS and every shot is answered, cited and scored ≥ 4. I did not edit the harness or the thresholds (the skill forbids it); the honest status is "fails the skill's own gate because the gate assumes 16:9 is always delivered". E passes because its centred layout happens to survive 16:9.

## How the work followed the skill

1. Brief + the four "story" questions and a `STORYBOARD.md` per film (`works/<id>/`), event times copied into `TL`.
2. One `TL` object per film drives both picture and score; `marks` and `shots` exported per the contract.
3. Hardest frame first with `shoot.mjs`, looked at, fixed (verse sizes, C diagram scale, E orphaned word, E frame 0 showing dots instead of streaks).
4. Gates: `verify` (forward/backward/cold seek pixel-identical), `audio --twice`, `lint`, then `review.mjs` sheets, each opened and answered by hand (`tools/answers/*.json`, pasted into `out/review-*/REVIEW.md` by `tools/fill_review.py`).
5. The review pass found and fixed 6 real defects: A pearls sitting on the citation and closing text ghosting over the verses; B answers ghosting under "You already are."; C leader lines reading as hyphens; D light sweep spilling past the logo rim; E scrim showing as a dark blotch once the ground warmed.

One deviation from "one hand-written index.html": the five films share ~250 lines (contract, fonts, text layout, score kit), so they live in `src/lib.js` + `src/films/<id>.js` and `build.mjs` inlines them with base64 fonts/logo into the single self-contained `works/<id>/index.html` the harness expects.

## How the score was made (all synthesised, no audio files)

Every film builds its sound in `renderAudio()` with an `OfflineAudioContext` (48 kHz stereo) from a small kit in `src/lib.js`:

| Voice | Recipe | Used for |
|---|---|---|
| drone | saw + sine partials (1, 1.5, 2, 3×) through a 900 Hz lowpass, slow swell | D2 bed under every film |
| pad | detuned sine/triangle pairs per chord tone, lowpassed, slow attack/release | one chord per scene (e.g. A: Dadd9 → Bm → Gmaj9 → D) |
| bell | inharmonic sine partials (1, 2, 2.76, 5.4) with staggered decays | pearls, citations, per-word notes on a D pentatonic |
| pluck / tick / pop / drop / thump | short enveloped oscillators and band-passed seeded noise | every visible landing (the `marks`) |
| whoosh / wind | seeded noise through a sweeping band-pass, peak on the cue | verse entries, B hook, D 1.5 s riser, E wind bed |
| impact / impact-soft | 110→36 Hz pitch-drop sine + dark noise burst + long reverb | the one big moment per film |

Reverb is a `ConvolverNode` fed a seeded noise impulse; level is set by a deterministic peak-normalise to −3 dBFS in JS (no DynamicsCompressor, which the skill notes breaks determinism). `audio --twice` differs by at most 1 LSB on all five. Lint's onset detector confirmed sync: A 13/13, B 16/17, C 16/17, D 9/9, E 5/6 (the 5.00 s verse hit is audible but masked by the wind bed for the detector). The mixer was run with `--keep-audio` only; **no shared CC0 SFX were layered** (the skill's own score already has transition sounds).

## What worked

- **Determinism is real.** Pure `seek(t)` plus seeded RNG meant frame-exact re-renders, the verify gate never failed, and fixes were surgical: change a number in `TL`, re-render in ~15 s.
- **Sound and picture share one timeline.** Putting a sound on every mark was trivial and lint proves the sync to ±40 ms, something the cue-file lanes cannot check.
- **Procedural motion (E) is where it shines.** 700 particles advected through a curl-noise wind, precomputed once at load, with a warped clock for the slow-down: hard to do in a layout tool, easy here.
- **Fast renders.** 8–17 s per video for the harness render, ~11–21 s including mastering, two in parallel.
- **The review gate catches things.** Forcing a written answer per shot with tile citations surfaced six defects I would otherwise have shipped.

## What fought back

- `review.mjs` hard-codes 16:9 lint, so a 9:16-only deliverable can never pass `--check` (above).
- A JS syntax error in a film makes every harness command hang 60 s on `waitForFunction` and then report a timeout, not the error (`lib.mjs` collects page errors but only after `ready`). Cost me a stuck gate run.
- Text quality is all on you: wrapping, orphans, diacritic glyph coverage (Cinzel has no ḥ ṛ ṣ, so those must be set in Nunito/Noto) and safe zones are hand-coded; lint's safe-area is 4 % of 1080 px, much looser than Instagram's 220/420 px, so I enforced the spec's zones myself.
- Lint's onset detector misses hits under a continuous noise bed (E wind), and a whoosh peaking on a mark masks the impact (D, fixed by moving the peak 50 ms early).
- Writing six review answers × 24 shots is slow; the "no identical answers across shots" rule rejected honest short answers like "No cut."
- Everything visual is drawn from primitives: the D geometry is a reasonable 8-point lattice, not designer-grade, and there is no easing editor or timeline UI.

## Render times (final pass, two queues in parallel)

| Video | harness render (frames → MP4 + score) | + mix.mjs mastering |
|---|---|---|
| A | 12.8 s | 16 s |
| B | 8.3 s | 11 s |
| C | 12.4 s | 16 s |
| D | 17.4 s | 21 s |
| E | 16.0 s | 19 s |

## Shared-file notes

- `shared/sound/mix.mjs`: works; with `--keep-audio` B only reaches −15.1 LUFS because the −1.5 dBTP ceiling binds on its punchy hook. Not a bug, worth knowing when comparing loudness across lanes.
- `shared/audio/music/` is empty, so no bed is added for any lane.
- No other shared-file problems found.

## Verdict

1. Best tool here for precise, deterministic, procedural motion with its own perfectly synced score; rendering is fast and every frame is editable code.
2. Polish depends entirely on the author: typography, layout and illustration are hand-built, so expect "clean and correct" rather than "designed".
3. Its QA gates are genuinely useful, but the review gate's built-in 16:9 assumption blocks a portrait-only delivery from ever passing.
