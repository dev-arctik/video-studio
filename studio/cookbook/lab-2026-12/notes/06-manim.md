# NOTES.md — Lane 06 · Manim Community Edition + manim_skill
<!-- What the skill and ManimCE did well, what fought back, render times, and the hacks needed. Read with README.md. -->

## Result
| Brief | Status | Frames / duration | Final render (1080×1920@30) |
|---|---|---|---|
| A · verse pair | done | 450 f / 15.00 s | 12–19 s |
| B · who am I | done | 360 f / 12.00 s | 12–13 s |
| C · coverings diagram | done | 450 f / 15.00 s | 11–18 s |
| D · logo reveal | done | 360 f / 12.00 s | 24–32 s (a boolean-op mask is rebuilt every frame) |
| E · restless mind | done | 450 f / 15.00 s | 20–30 s (420 particles) |

Render times were measured with two renders running in parallel. Preview drafts (540×960@15) took 3–10 s each, so iterating was very fast. Every video is H.264 yuv420p with AAC from the shared mixer.

## How the skill was used
- **manim-composer**: wrote `scenes.md` (Phase 3 plan) before any code, using its "colour as meaning" (teal = Qur'an, gold = Gītā, glow = soul), "transform, don't replace" (A's centre line slides left to become the thread rail; C's subtitle uses `FadeTransform`) and "fast-fast-SLOW" rhythm (B) rules. I skipped Phase 2 (clarifying questions) because the briefs already answer them.
- **manimce-best-practices**: Text/MarkupText only (no LaTeX), `LaggedStart` for word-by-word reveals, `ValueTracker` + `dt` updaters for E, `always_redraw` for D's sweep, `UpdateFromAlphaFunc` for D's converge, and rate functions picked per the timing rule.

## What worked
- **C (diagram) is the standout.** Concentric rings, leader lines computed from geometry, and labels that line up exactly took one pass plus small nudges. This is what Manim is for.
- **Precise timing.** Beats are driven by `self.until(t)` against the brief's table, and sound cues are recorded from `renderer.time`, so cues land on the frame where things happen with no hand-syncing.
- **Procedural motion (E).** A numpy flow field drawn as 3 VMobjects (one per colour, many sub-paths each) gives 420 particles at reasonable render cost. The chaos-to-disc story is one `ValueTracker`.
- **Fonts.** `manimpango.register_font` on the shipped TTFs worked, including the Cinzel / Nunito variable weights and the ṛ ṣ ṇ ā ī ḥ diacritics. I checked every still and saw no fallback faces.

## What fought me
1. **Install:** pycairo has no macOS wheel and needs `pkg-config`. Fixed without brew: `poetry add --group build pkgconf` (a PyPI wheel that ships a pkg-config binary), plus `PKG_CONFIG_PATH` pointing at Homebrew's `lib/pkgconfig` and Homebrew's macOS SDK `.pc` folder (`/opt/homebrew/Library/Homebrew/os/mac/pkgconfig/27`) for zlib/expat/bzip2.
2. **Skill inaccuracy:** `rules/timing.md` uses `ease_out_cubic` and similar as bare names, but ManimCE 0.22 only exposes them in `manim.utils.rate_functions` (NameError). `common.py` re-exports them.
3. **Exact durations:** Manim counts frames two ways. A static `wait` emits `int(t·fps)` frames; an animation or a wait with live updaters emits `len(np.arange(0, t, 1/fps))`. Float gaps came out one frame long or short. `_hold()` snaps to whole frames with ±½-frame padding chosen by path. This is not in the skill.
4. **`-ql`/`-qh` force 16:9.** 9:16 is set in code, and an env var (`LANE_PREVIEW=1`) stands in for `-ql`.
5. **Layout is manual.** Text has no tracking (letter-spacing is faked with hair spaces), no auto-wrap (I wrote `WordBlock`), and multi-line `Text("a\nb")` left-aligns. Side-margin overflows only showed up in stills, three times.
6. **No masking for images.** The light sweep on the PNG needed `Intersection(band, disk)` rebuilt per frame, which doubles D's render time. There is no blur either, so the glows and flashes are stacked translucent circles.
7. **B is "fine", not punchy.** The cuts land on the beat, but there is no motion blur, no camera shake (correctly, per brief) and no easing presets like spring. A slam is just `FadeIn(scale=1.2)`. It reads as tidy rather than energetic.

## Verdict
Manim + manim_skill is excellent for diagrammatic, geometric and procedural motion (C, D geometry, E). Timing precision and code-driven layout make it repeatable.
It is weak for kinetic typography and hook pacing: no text layout engine, no blur or masking, and effects are built from primitives.
Use it for explainer and diagram reels. Use a web or motion-graphics stack for text-led hooks.
