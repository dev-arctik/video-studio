<!--
  lanes/01-hyperframes/NOTES.md
  Evaluation notes for lane 01: HyperFrames (HeyGen) v0.10.4, HTML + GSAP rendered to MP4, building briefs A–E.
-->

# Lane 01 · HyperFrames — notes

**Setup:** `hyperframes@0.10.4` installed locally (`package.json` in this folder), CLI run as `./node_modules/.bin/hyperframes` with `DO_NOT_TRACK=1 HYPERFRAMES_NO_TELEMETRY=1`. One `hyperframes init --resolution portrait` project per brief, single `index.html` each. Renders: `--quality delivery --workers 2`.

## Results

| Brief | Duration | Render (HyperFrames "rendered in") | Wall clock incl. mix | Size |
|---|---|---|---|---|
| A verse pair | 15.0 s | 17.6 s | 21 s | 2.0 MB |
| B who am I | 12.0 s | 8.8 s | 10 s | 1.3 MB |
| C coverings diagram | 15.0 s | 16.4 s | 18 s | 0.9 MB |
| D logo reveal | 12.0 s | 16.3 s | 19 s | 6.0 MB |
| E restless mind (canvas, 900 particles) | 15.0 s | 24.9 s | 27 s | 41 MB |

All 1080×1920, 30 fps, H.264 yuv420p, AAC from the shared mixer. Renders are faster than real time on this Mac (hardware-GPU screenshot capture).

## What HyperFrames did well

- **`check` is the star.** One command runs lint + runtime + layout + contrast + "craft" on the seeked timeline. It caught real bugs I would have shipped: `letterSpacing` tweens that snap to whole pixels under frame-seeking (→ per-glyph `x`), text blocks overlapping at the closing beat, a title in the Reels top band, closing lines held under 2 s, two GSAP tweens fighting over one property. `--safe-zone reels` knows the actual Instagram band.
- **`snapshot --at …`** gives exact PNGs + a contact sheet in ~5 s without rendering. My whole iterate loop was edit → check → snapshot → look; I only rendered once per brief.
- **It is just the web.** SVG + GSAP for diagrams/geometry (C, D), CSS mask for the logo light sweep (D), DOM measurement for layout-aware motion (A's thread lights the actual laid-out words), a plain `<canvas>` driven by the `hf-seek` event for 900 deterministic particles (E). Variable TTF fonts via `@font-face` worked first time, no fallback anywhere.
- **Deterministic and fast**: 9–25 s per video at 2 workers; GSAP is vendored in the package so the CDN `<script>` tag needs no network.
- The skill's motion guidance (arrive slow/leave clean, ease by role, hold 0.5 s + 0.3 s/word, no breathing loops) is genuinely good taste and pushed the pieces toward calm/premium.

## What fought me

- **Checks can't see SVG stroke-dash drawing or canvas.** D and E get a false `dead_stretch` ("nothing changes for 4.9 s") during the busiest motion. You still have to look at the frames.
- **`pathLength="1"` + dash on `<circle>` rendered wrong under seek** (frame 0 blank, ring complete too early). Fixed by drawing circles as two-arc paths and dashing with real `getTotalLength()`.
- **Craft rules vs. the brief.** Brief B's ~1 s identity beats trip `line_unread` (wants 1.27 s for 4 words); brief spec allows text to y=1500, HyperFrames' Reels zone stops at 1248, so lower lines in A/C/D/E warn. I kept the brief's timing and safe zones (that's the fair comparison) and left those warnings.
- **Skill vs. this task's rules.** The skill wants its own `npx` launcher (downloads into the npm cache from `$HOME`), a usage beacon and feedback telemetry, a Studio preview + human approval before rendering, and sub-compositions per scene (`timeline_track_too_dense` warns at 6+ clips). I installed locally, turned telemetry off, skipped the preview/approval gate (unattended run) and kept one file per 12–15 s piece. The skill's docs are dense and spread over ~30 reference files; finding the canvas/seek protocol and safe-zone numbers took digging.
- `check --json` prints extra lines after the JSON, so it isn't directly pipeable; wrote `scripts/check-summary.mjs` to read the saved report instead.
- E at delivery quality is 41 MB (particles are hard on H.264); fine for upload, heavy for a phone preview.

## Hacks

- `common/` + `scripts/sync-common.sh` copy brand.css/lane.js/fonts/images into each project's `assets/` (HyperFrames wants project-relative `assets/...`).
- Per-glyph x-spread instead of letter-spacing tweens (`lane.splitChars` / `lane.spreadX`).
- Gold text on ivory/sand uses a darker step `#8A6420` (brand gold `#C9973A` fails contrast for text); brand gold kept for lines.
- E's particles use a closed-form time warp (integral of 1 − smoothstep) so slowing down stays a pure function of t.

## Verdict

HyperFrames is the best of "write the web, get a video": precise typography, real SVG/canvas, deterministic and fast renders.
Its `check` + `snapshot` loop is the differentiator — an automated reviewer that catches layout, timing and contrast bugs before you render.
Weak spots: checks are blind to SVG-dash/canvas motion, the skill is heavy on its own process (launcher, telemetry, Studio approval), and it needs a web developer at the wheel.
