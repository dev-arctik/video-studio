<!--
  lanes/03-remotion-styles/NOTES.md
  Lane 03 findings: how the deenukhan/animation-styles pack (39 Remotion styles) did on briefs A–E, which style per brief and why, what fought back, render times.
-->

# Lane 03 · animation-styles pack: notes

## Workflow followed
The skill's own path, end to end: `node vendor/.../scripts/new-project.mjs animation-films` → local `npm install` (7 s) → pick a style per brief → copy that style's look into `src/films/<brief>-<style>.tsx` (never editing the 39 originals) → a story file that owns all timing (`src/films/reels-story.ts`, beat tables at the top) → register in `src/films/index.ts` → check stills → final render. The cue lists are generated from the same story file (`scripts/write-cues.mts`), so the sounds and the picture use the same times.

## Style per brief
| Brief | Style | Why this one | What was kept | What was changed |
|---|---|---|---|---|
| A verse pair | **13 One line** | The brief's whole idea is one gold thread; the style is literally "one unbroken line draws everything". | One continuous path, the leading dot while drawing, the decaying wiggle from its pour segment, the grain layer | Gold on midnight instead of cream on orange; the line is the centre spine first, then bends into the thread past both panels, and pearls get strung on it |
| B who am I? | **31 Silkscreen poster** | A hook needs a bold graphic punch; flat poster inks plus a sunburst gives that without going near "meme". | Flat ink screens, salt-mesh texture filter, sunburst rays, scalloped band, teeth border, offset shadow ink (used on the type) | Ivory/sand/teal/gold/ink inks; misregistration **frozen** (the pack re-jitters it every 6 frames, which looks like shake) |
| C coverings | **52 Math diagram** | The only explainer/diagram style in the pack: grid, dashed construction, hatching, labels with endpoint dots. | Grid pattern, dashed guides, drawn-on strokes (`pathLength`), 45° hatch cross-section, italic labels | Sand ground instead of navy board, ink guides, teal/gold label mapping, Noto Serif Italic instead of STIX |
| D logo reveal | **34 Art deco** | Gold lines, strict symmetry and a sunburst that opens at the peak are the brief's mood already. | Shimmering gold gradient, stepped arch frame, corner diamonds, the sunburst fan opening on the climax | Midnight/teal instead of black/emerald; fan shortened so it never crosses the wordmark; lattice geometry and logo are new |
| E restless mind | **89 Generative abstract** | Vector field plus particles on canvas, all computed from the frame: exactly chaos → order. | Flow-field stroke lattice, additive particles, deterministic seeded `rng`, `Raster` canvas helper | Brand gold/ivory particles, the field turns concentric as it calms, particles gather into a ring, background warms midnight → teal |

## What worked
- **Picking was fast and the matches were good.** The catalog plus the 720×900 preview MP4s made choosing a style a five-minute job, and four of five briefs had an obvious fit.
- **Real techniques to borrow, not presets.** The salt-mesh SVG filter, `pathLength` draw-on, the hatch pattern, the shimmer gradient and the `Raster` canvas helper each saved real time and carry the look.
- **Determinism is built in** (seeded rng, no `Math.random`), so stills and full renders match frame for frame.
- **Rendering is fast:** about 30–50 s per reel at `--concurrency=2`.

## What fought back
- **The pack is a one-story template, not a typography or brand system.** Every style is built around a fixed kettle-and-cup story at 1080×1350. None of it handles text layout, safe zones, 9:16 or brand colours. In practice I kept the style's *techniques* and rewrote every film from scratch. That is far more than "swap the shapes", which is all the skill describes.
- **The kit's `Stage` and `region` are hard-wired to 1080×1350** (`story.ts` W/H). I needed my own `ReelStage`/`reelRegion` for 1080×1920.
- **The font rule clashes with the spec.** The skill says "fonts only via `@remotion/google-fonts`", which is a network fetch. I loaded the shared TTFs from `public/fonts` with `FontFace` + `delayRender` instead (`brand.tsx`). Cinzel has no ḥ/ṛ/ṣ, so rūḥ and Kṛṣṇa go in Noto Serif Italic and Nunito Sans. Nunito Sans has no italic, so there is no faux italic anywhere.
- **The pack's `render.mjs` cannot render at reel size.** It only does `--scale=2/3` or `2`. I rendered with `npx remotion render` directly (`scripts/render-reels.sh`).
- **Capture glitches with the system Chrome.** With `--browser-executable` pointed at Google Chrome.app, a few frames came out as tiled, half-drawn screenshots (C frames 121/230/266/415, E 120–121/243/279). Stills of the same frames were fine. I switched to Remotion's own chrome-headless-shell (downloaded into the lane's `node_modules/.remotion`) and added `scripts/glitch-check.sh`, an SSIM isolated-dip detector that runs after every render.
- **Pixel format.** JPEG frames + `--pixel-format=yuv420p` still gave `yuvj420p` (full range). `--color-space=bt709` fixes it to tv-range `yuv420p`.
- Small things: `tsconfig` has an old DOM lib (`FontFaceSet.add` needs a cast). The pack's sticker/silkscreen "slap" and jitter motion is too energetic for this brand and had to be toned down.

## Render times (1080×1920, 30 fps, crf 18, concurrency 2, other lanes rendering in parallel)
| Reel | Length | Final render (headless shell) | Earlier run (system Chrome) | Glitch check |
|---|---|---|---|---|
| A | 15.0 s | 15 s | 40–44 s | clean |
| B | 12.0 s | 33 s | 29–40 s | clean |
| C | 15.0 s | 13 s | 38–51 s | clean |
| D | 12.0 s | 13 s | 30–31 s | clean |
| E | 15.0 s | 21 s | 42–45 s | clean |

Each mix took a few seconds more. All five are 1080×1920, 30 fps, H.264 yuv420p + AAC, mastered to -14 LUFS by the shared mixer, and hit their exact durations. Build time (reading, choosing styles, writing five films, two QA passes) took far longer than rendering.

## Verdict
1. The style library made choosing a look fast and handed me a few excellent techniques. It did not save build time: every reel was still written from scratch around brand typography.
2. It is strong where a brief is mostly *image* (E particles, D deco reveal) and weak for text-led reels (A, B), where the style is only a backdrop.
3. For islamvedas, keep plain Remotion (lane 02) as the base and treat this pack as a reference of borrowable effects, not as the starting point.
