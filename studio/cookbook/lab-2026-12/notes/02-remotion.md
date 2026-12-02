<!--
  lanes/02-remotion/NOTES.md
  Lane 02 findings: what plain Remotion + the official remotion-dev skills did well, what fought back, render times, hacks, verdict.
-->

# Lane 02 — Remotion + official remotion-dev skills: notes

## Result

| Video | Duration | Raw render (450/360 frames, `--concurrency=2`, incl. bundling) | Status |
|---|---|---|---|
| A verse pair | 15.00 s | 14 s | done |
| B who am I | 12.00 s | 10 s | done |
| C coverings diagram | 15.00 s | 12 s | done |
| D logo reveal | 12.00 s | 10 s | done |
| E restless mind | 15.00 s | 20 s | done |

All finals: H.264, yuv420p, 1080×1920, 30 fps, AAC from the shared mixer (−14 LUFS). Mixing adds ~2–3 s each.

## What worked

- **Speed.** Whole lane renders in about a minute. Still/frame renders (`render --frames`) take ~2 s, so the look-fix-look loop was nearly free.
- **Determinism.** Everything is a pure function of the frame. Even the 420-particle storm in E (seeded `random()` + `@remotion/noise`, wind time integrated per frame) renders identically every time and supports scrubbing.
- **Precise timing.** Beats are written straight in seconds (`8.5 * fps`), so cue lists line up with the visuals frame by frame with no guessing.
- **Official packages carried the polish.** `@remotion/paths` (`evolvePath`, `getPointAtLength`) drew the gold thread and placed the pearls in A. `@remotion/effects` `shine()` gave D a real WebGL light sweep across the PNG. `@remotion/fonts` loads local TTFs through `delayRender`, so fonts can never fall back silently.
- **The skills' rules are concrete and useful.** Examples: `Easing.spring`/`bezier` instead of CSS transitions, `output: 'perceptual-scale'` for scale moves, `scale`/`translate`/`rotate` CSS props, `Config.setChromiumOpenGlRenderer("angle")` for effects, `Track` plus `Interactive.create()` for editable beats (B's five identities are separate clips on one Track).

## What fought me

- **Interactivity rules vs. DRY.** For Studio to edit a style, the skill wants literal values inline: no constants, no spreads, no maths, and the hex colour repeated on every element. I followed this on the hand-written text layers (`Interactive.Div`). Computed layers stay plain React and are not editable in Studio: word-by-word reveals, diagram labels, particles and the lattice. The skill allows this for per-frame computed content.
- **The skill's workflow assumes a person in the loop.** It says to open Studio before building and to render only when the user explicitly asks. Neither fits an unattended agent lane, so I skipped Studio and rendered from the CLI.
- **`create-video` refuses a non-empty folder.** I had to delete the empty `renders/` folder first. It also runs `git init` inside the lane.
- **No design opinions.** The skills cover API correctness, not motion design. Every layout, easing choice and composition decision was mine. The only layout guidance is minimum type sizes (84 px headline, 44 px supporting) and an 80/100 px safe area.
- **Font coverage.** Cinzel has no ṛ ṣ ṇ ḥ glyphs. So "Kṛṣṇa" uses Nunito Sans and the transliterations (rūḥ, ātmā…) use Noto Serif Italic. Brief C's terms all ended up in Noto Serif Italic, which suits transliteration anyway.
- **Small type paper-cut.** `getPointAtLength` returns a nullable value.

## Hacks / deviations

- Gold *text* on light backgrounds (B's Gita answer and C's right-hand labels) uses a darker gold (`#B07F27` / `#A8781F`). Brand `#C9973A` on ivory is only about 2.5:1, too faint at reel size. Lines and shapes still use the brand gold.
- Font families are registered under unique names (`IVCinzel`, `IVNunito`…). If a load ever failed, the text would show as an obvious system font instead of silently matching a locally installed copy.
- B's "WHO AM I?" starts at 25 % opacity on frame 0, so frame 1 already shows the hook mid-slam.
- `scripts/sheet.sh` (frames → contact sheet) is a lane-local helper for visual QA. It is not part of the skill.

## Shared files

The mixer worked as written. `shared/audio/music/` is empty, so every final has SFX only and no music bed (the mixer logs "no music bed"). Nothing in `shared/` needed changing.

## Verdict

Remotion + the official skills is the most controllable and repeatable lane: frame-exact timing, real code for geometry and particles, ~10–20 s renders.
The skills make the code correct and Studio-editable, but they add no taste. Every visual decision still comes from the author.
Choose it when you need precision, data-driven or templated reels. It is a poor fit when you want an AI to supply the design sense.
