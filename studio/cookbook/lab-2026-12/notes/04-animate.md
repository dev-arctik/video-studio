# Lane 04 notes — the `animate` skill

Tool under test: **cth9191/animate** — procedural single-file canvas animation, built-in styles, story/look/storyboard check-ins, a code-synthesized score, headless export, and a measured review pass.

## Style per brief

The skill ships 7 styles (cut paper, crosshatch, riso, sketchbook, math, pixel, isometric). The brand spec (Cinzel / Nunito Sans / Noto Serif Italic, ivory–midnight–teal–gold, "smooth eases, no shaky effects") rules out most of them: cut paper, crosshatch, riso and sketchbook all boil on 2s with texture and hand lettering, pixel is a bitmap look, and isometric is product line art. The **math** style (manim look: clean vector strokes, motion on 1s, sigmoid easing, glyph-by-glyph *Write*, *ShowCreation*, *Flash*, *Indicate*) is the only one whose grammar fits a reverent typographic channel, so all five use it, re-skinned through `lib/brand.js` (palette re-pointed at brand tokens, brand fonts).

| brief | style | format (FORMATS.md) | key idea |
|---|---|---|---|
| A verse pair | math on midnight | locked-off build | verses *Written* word by word into teal / gold panels; a gold thread strings 6 pearls through both |
| B who am I | math on ivory | locked-off build, beat-stepped | WHO AM I? slams in on a heavy spring and rises to become the constant heading; identities every 2 beats at 112.5 BPM |
| C coverings | math on sand | locked-off build | the figure built in the order of the argument: light, labels, ring, labels, ring, labels, pulse (Indicate outer→inner) |
| D logo reveal | math on midnight | morph chain (1 bridge) | the skill's **shape morph**: the converged 8-point lattice star morphs into the roundel's circle at 5.0s and the logo opens out of it |
| E restless mind | math on midnight→teal | locked-off build | 700 closed-form particles on a warped clock; staggered ease onto one disc of light |

## Decisions made in place of the check-ins

The skill insists on stopping three times (story, look, storyboard) and asking the user. Per the lane brief I decided myself:

- **Intake:** 9:16 only, 30 fps (spec) → the skill's 30 fps grid of 112.5 BPM (an 8th = 8 frames). Music only, no voice-over, composed score. Hero: none (respect rule: no figures; the pi-hero of the math style is also off-tone). Assets: the roundel PNGs (B icon, D full logo), downscaled copies in `pieces/*/assets/`.
- **Story check:** the briefs' beat tables were taken as the approved beats. Act roles (build / peak / silence / gift / goodbye) were added so the review can measure the sound arc.
- **Look check:** `tools/still.mjs` frames rendered per piece and inspected (`check/*-look.png`); fixed A's wrap/opaque panels and two-line payoff, D's muddy morph blob (made it a glow flash), E's random-jitter streaks (made them wind-coherent), E's over-wide closing line.
- **Storyboard:** `TIMELINE.board` filled for every piece; `check/A-storyboard.png` rendered and approved by me; the boards are the same scene functions as the video.

## How the audio was made

Entirely **synthesized in code by the skill** (`kit/score-head.js`: pluck, pad, drone, sub, noiseHit, sweep, riser, chime, blip) rendered in an OfflineAudioContext during export, with the kit's loudness stage (−17 dBFS RMS, −1 dBFS limiter). No downloaded audio and no shared SFX/cues. The brief's sound moments map to synth events: whoosh = band-passed noise sweep, impact = chord stab + sub + low noise hit, tick/pop = sine blips, drop = falling blip, confirm = chime. Then mastered with `shared/sound/mix.mjs --keep-audio` (loudness only).

The review's SOUND/STORY ARC section measured each mix (loudest 100 ms window, silence before it, LUFS) and I iterated with `export.mjs --only-audio`. Final arc: A, C, D, E pass 4/4; B fails "gift is the loudest act" on purpose — the brief puts the one impact on the WHO AM I? hook. D's morph is at 5.0s, off the 112.5 BPM 8th grid (brief-mandated time) → review "MORPHS not on grid" FAIL, accepted. I can't listen to the scores; only the numbers were checked.

## Render times (export with 3 page workers in one Chrome; frames + audio + mux)

| piece | frames | export | review |
|---|---|---|---|
| A | 450 | ~16 s | text PASS, arc PASS, 1 dead-beat WARN (7.2–10.9s: brief's slow verse) |
| B | 360 | ~14 s | text PASS (slide-offs ignored), arc 4/5 (hook is the loudest, per brief) |
| C | 450 | ~14 s | text PASS, arc PASS, 1 dead-beat WARN (1.3–4.8s) |
| D | 360 | ~24 s | text PASS, arc PASS, morph off-grid FAIL (5.0s per brief), dead-beat WARN on the end card |
| E | 450 | ~46 s | text PASS, arc PASS |

Full `./render.sh` (build + export + mix, per piece, run while other lanes were rendering): A 51 s, B 49 s, C 20 s, D 27 s, E 48 s — about 3.3 min for all five. Mixer input was −15.3 to −16.6 LUFS, mastered to −14.

Final check (ffprobe): all five 1080×1920, 30 fps, yuv420p, AAC audio stream, durations exactly 15/12/15/12/15 s. Stills in `check/*-final-stills.png` show brand fonts everywhere and no clipping. Weakest opening: D's first second is only a pen-glow and the first strokes, so it moves but reads thin as a hook.

## What fought me / hacks (all in the lane copy, vendor untouched)

1. **Fonts:** the skill forbids font files ("local system fonts only"; `build.mjs` rejects data URIs). Patched `skill/tools/build.mjs` to embed `piece.json "fonts"` as base64 → `FontFace`, hold `renderFrame` until loaded, and throw if a family fails (no silent fallback).
2. **Browser:** tools launch Playwright's bundled Chromium; patched every `chromium.launch` to `channel: 'chrome'` (system Chrome) to avoid a global browser download. Playwright installed locally in the lane.
3. **ffmpeg 8 here has no `drawtext`** (no libfreetype): `review.mjs` crashed making contact sheets; removed the time-label overlay.
4. The math kit's `writeText` only knows regular/bold, so `lib/brand.js` adds `writeTextB` (same Write effect, any weight, brand fonts).
5. Brief times (1.2s, 5.0s, 12.5s…) don't sit on the skill's 30fps/112.5 BPM grid; I kept the brief's times.

## Verdict

Strong engine: deterministic single-file canvas, a real synth score, and a review pass that *measures* the arc, text clipping and loudness caught real issues I would have shipped.
Weak fit for brand work: its styles are illustration looks (6 of 7 unusable here), it bans the font files a brand needs, and its 4-step check-in flow assumes a human in the loop.
Best at diagrams, typography-as-motion and procedural scenes (C, D, E); the hand-written score is serviceable but generic.
