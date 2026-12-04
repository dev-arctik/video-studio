<!--
  studio/qa/README.md
  How to run the studio's automatic QA (WORKFLOW step 7), what each check tests, and the text-box contract a build must ship so text can be checked without OCR.
-->

# Studio QA

Machines check before people watch. Every script here works on any project and profile and needs only node and ffmpeg/ffprobe (no npm install). `textmap.mjs` is the exception: it drives Chrome through `studio/engine/harness`.

## Run it

```bash
node studio/qa/run.mjs projects/<client>/<project>/drafts/v01
```

This runs every check on every video in the draft and writes `review/qa.md` (newest round first), `review/qa/<draft>-round<N>.json`, and the stills and contact sheets in `review/qa/<draft>-<video>/`. The exit code is 1 if anything FAILs. Options: `--only format,frames`, `--text <map>` and `--events <marks.json>` when they sit outside the draft folder, `--skip stills`, `--profile <name>` (otherwise taken from the file name), `--duration <s>`, `--no-write`.

Each check also runs on its own: `node studio/qa/<check>.mjs <video.mp4> [--profile name]`.

**In parallel:** run groups of checks at the same time, each with `--only <ids> --json part-X.json`, then `node studio/qa/run.mjs <same target> --merge part-A.json,part-B.json,…` writes one round to `review/qa.md` from all parts (in the order given).

**File names decide the profile:** `drafts/vNN/<profile>.mp4` for the main cut (for example `youtube-long.mp4`), and `drafts/vNN/<name>.<profile>.mp4` for cut-downs (for example `short-3.youtube-short.mp4`). The main cut is judged on the spec's clock. Cut-downs run on their own clock, so scene windows are not used for them.

## Checks

| Script | Check id | Tests | FAIL when |
|---|---|---|---|
| `format.mjs` | resolution, frame-rate, duration, audio-track, pixel-format, loop-seam | size, fps and frame count against the profile and the expected length (`--duration`, the text map, or the spec runtime for the main cut) | the size or fps differs, the length is off by more than 1 frame, an audio track is missing (or present on a silent profile), or a looping profile's last frame doesn't return to its first |
| `frames.mjs` | blank-frames, frozen-frames, tiled-frames | 5 samples/s of a 320 px grey copy; "still" means under 0.25/255 mean change and under 0.2% of pixels changed sharply | a flat frame lasts more than 0.5 s, the picture is still for more than 3 s (same rule as the engine lint), or the two halves of the frame are copies |
| `edges.mjs` | edges | hard crop edges: 2 samples/s of a 960 px colour copy, looking for a horizontal or vertical run with a sharp colour step whose sub-pixel position stays on one exact line (a bounding-box cut is axis-aligned to the pixel; painted shapes drift). **With `layers[]` in the map** (written by `textmap.mjs`), a run counts only when it lies on a cut side of an image layer drawn at that moment, and the report names the layer; a layer whose box holds text is a card and allowed. **Without it**, shape rules stand in: the frame border, closed outlines, rectangles and thin objects are allowed, and every crop needs a look. Text boxes and a margin of 4× the text size around them (the card) are allowed in both modes. A segment must hold its place for 2 samples, so a wipe doesn't count; nearby findings are grouped into one place | a straight edge of 60 px or more with a step of 28 or more (largest RGB channel, 0–255) stays inside the frame. Each place gets a red-boxed crop in `edges/` beside the stills. Override with `edges` in the profile, `review/qa-config.json` (`{"edges": {"<profile>": {"px": 60, "step": 28}}}`) or `--edge-px` / `--edge-step`; `--start` / `--end` limit the scan |
| `beats.mjs` | beats-event, beats-composition | while the voice speaks (`audio/speech.json`, else `script/timings.json` placed by the spec's voice segments; pauses under 2 s count as speaking): events = build marks (`<video>.marks.json` or `--events`, except `light:`/drift marks) + text appearing (text map) + local frame-difference spikes on a blurred 320 px copy; compositions = cuts (40% of the frame changes within 1 s) and `cut`/`camera` marks | a gap of more than 8 s of speech with no new event, or 30 s with no new composition (9:16 profiles: 3 s and 12 s). Override with `beats` in the profile, `review/qa-config.json` (`{"beats": {"<profile>": {"event": 6}}}`) or `--beat-event` / `--beat-comp`. Every gap, with the words spoken over it, goes to `beats.md` beside the stills |
| `loudness.mjs` | loudness, true-peak, hits | EBU R128 integrated loudness and true peak against the profile; level and onsets at each marked hit | loudness is more than 2 LU off target, true peak is over the ceiling, or nothing is playing at a marked hit |
| `pauses.mjs` | voice-gaps, dead-audio | gaps between spoken words (`script/timings.json` placed on the film clock by the spec's voice segments, main cut only) and momentary loudness (EBU R128, 400 ms) | a gap between words lasts more than 4 s (WARN over 2 s), counting only the part no spec `holds[]` entry accounts for, or the audio sits under −50 LUFS momentary for more than 1 s outside a hold or sound cue that says "silence" (the hook cut). Designed holds are listed with their length. Override with `pauses` in the profile, `review/qa-config.json` (`{"pauses": {"<profile>": {"warn": 2, "fail": 4, "dead": 1, "deadLufs": -50}}}`) or `--pause-warn` / `--pause-fail` / `--dead-s` / `--dead-lufs`. The full list, with the words either side of each gap, goes to `pauses.md` beside the stills |
| `safezone.mjs` | safe-zone, end-screen-corner | every resting text box against the profile's safe insets | a text box crosses a safe line |
| `contrast.mjs` | contrast | text colour against the 2nd/50th/98th-percentile pixels behind the box, measured with the text hidden | a run is below 4.5:1 |
| `quotes.mjs` | quotes | each spec quote (original, transliteration, English, prayer lines) is on screen during its scene, character for character, and no on-screen line is a near-copy of a quote | a scripture or prayer string is missing or differs by even one code point (the report names the code point) |
| `glyphs.mjs` | glyphs | every character of every run exists in the font file the run asks for, and that font has loaded | a character has no glyph (the browser would silently draw it from another font), or a brand font did not load |
| `stills.mjs` | stills | full-size stills at the first and last frames, at each scene's opening and middle, and at each hit, plus `contact.png` and an index in `stills.md` | never fails: a person has to look at them |

Marks for `hits` come from `--marks <json>` if given, then the text map's `marks` (exact frame times, where sync to ±40 ms is also judged), then the spec's `sound[].at` (the director's intent, where only presence is judged). A mark whose description says "silence" must drop at least 10 dB instead.

The onset detector (`onsets.mjs`) measures flux over 48 bands rather than per FFT bin as the engine lint does. Per-bin flux disappears under a voice or noise bed: in testing it found 0 of 3 clear hits. The banded version found every audible hit and correctly ignored a 12 ms click that was only 0.3 dB above the bed.

## The text-box contract (build → QA)

Text is never checked by OCR. Each render ships a companion file beside it: `drafts/vNN/<video>.text.json`.

```json
{
  "width": 1920, "height": 1080, "fps": 30, "duration": 636.12,
  "marks": [0.6, 49.939],
  "fontFaces": [{ "family": "Amiri", "status": "loaded" }],
  "fonts": { "IVDisplay": "studio/brands/islamvedas/fonts/Cinzel.ttf" },
  "runs": [
    {
      "text": "And I did not create the jinn and mankind",
      "start": 92.3, "end": 101.3,
      "box": [556.3, 509.0, 1361.2, 548.5],
      "kind": "fill",
      "font": "44px \"Nunito Sans\"", "px": 44,
      "color": "#fbf6ec", "alpha": 1,
      "bg": [{ "t": 92.5, "p": [[14, 34, 53], [15, 36, 55], [21, 88, 102]] }]
    }
  ]
}
```

| Field | Meaning | Needed by |
|---|---|---|
| `width`, `height` | the render's size; must match the profile | all text checks |
| `duration`, `marks` | the exact length and the exact hit times | format, hits |
| `runs[]` | one entry per string while it **rests** on screen (moving text that never settles is left out) | all text checks |
| `box` | ink box `[x0, y0, x1, y1]` in video pixels, after transforms | safe zone, contrast, quotes (reading order) |
| `font` | the canvas/CSS font string actually used | glyphs |
| `color`, `alpha` | the text colour (`#rrggbb` or `rgba()`; `null` for gradients, which are then checked by eye) and its resting (highest) alpha | contrast |
| `bg` | for samples over the run's time (`t`, the alpha `a` at that moment): the background pixels at the 2nd, 50th and 98th luminance percentile inside the box, **with all text hidden** | contrast (without it, a ring outside the box is used and the check can only WARN) |
| `fontFaces`, `fonts` | which faces loaded; `fonts` maps any alias family to its file | glyphs |
| `layers` (optional) | samples every 0.5 s of each image layer that shows a cut side inside the frame: `{ t, name, a, box, edges: [["v"|"h", pos, from, to]] }`, a cut side being one whose source pixels are opaque right up to the image's edge, in video px after transforms (axis-aligned draws only). `textmap.mjs` writes it by wrapping `drawImage` | edges (only edges on a cut side FAIL, named by layer) |

**On the default engine, the build writes nothing by hand.** Run:

```bash
node studio/qa/textmap.mjs build/<work>.html --profile youtube-long --out drafts/v01/youtube-long.text.json
```

It wraps `fillText`/`strokeText` from outside, as the engine lint does, so the work needs no change. Three rules for the work:

1. Draw text straight onto `__anim.canvas`. Text drawn on an offscreen canvas and copied over is not mapped (the map counts it in `offscreenTextDraws`).
2. Draw each quote line as plain strings, with its exact characters copied from `spec.json`. The check rebuilds lines in reading order (RTL for Arabic) and treats a spec ` / ` as a line break.
3. Register each FontFace under the font file's real family name (`Cinzel`, `Nunito Sans`, `Amiri`, `Noto Serif`), or add a `fonts` alias map to the JSON.

Another engine writes the same JSON itself.

## What a person still judges
Taste, motion feel and pacing; sound by ear (voice clarity, mix balance, seams); whether stills read on a phone; gradient-coloured text; and every WARN.
