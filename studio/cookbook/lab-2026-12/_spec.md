<!--
  briefs/_spec.md
  The rules every lane follows so the 30 videos are a fair comparison: format, brand, safe zones, sound hand-off, file names.
  Read this first, then the five brief files (A–E).
-->

# Shared spec for all lanes

## Format
- **1080 × 1920, 30 fps, H.264 (yuv420p), MP4.** Instagram Reel / YouTube Short.
- Duration is set per brief (12–15 s). Hit it within ±0.2 s.
- **Safe zones:** keep all text out of the top 220 px and the bottom 420 px (Instagram puts the caption, buttons and progress bar there) and 60 px in from the sides.
- First 1.5 s must already show something moving (the hook). No slow fade from black.

## Brand (islamvedas.com — Lattice Roundel)
| Token | Hex | Use |
|---|---|---|
| bg / ivory | `#FBF6EC` | light backgrounds |
| sand | `#F7F1E5` | light panels |
| midnight | `#0E2235` | dark backgrounds |
| teal | `#0F4C5C` | Qur'an side accent |
| peacock | `#155866` | secondary accent |
| gold | `#C9973A` | citations, highlights, lines |
| glow | `#F6C453` | light, emphasis |
| ink | `#14202B` | text on light |

Fonts in `shared/fonts/`: **Cinzel** (display/headlines), **Nunito Sans** (body), **Amiri** (Arabic), **Noto Serif Italic** (transliteration). Load them from those files — never let the renderer fall back to a system font.

Assets in `shared/assets/`: `logo-2-roundel-color-transparent.png` (full roundel), `logo-2-roundel-icon-transparent.png` (icon only), and four soft backgrounds (`bg-jali-light`, `bg-lotus-geometry`, `photo-night-stars`, `photo-desert-dawn`). Use them only if they help; most briefs are typography and shapes.

Tone: calm, reverent, intelligent. **No** meme energy, glitch, neon, emoji, or shaky "TikTok" effects. Smooth eases, generous space, gold lines.

## Respect
- Quote verses exactly as written in the brief. Do not paraphrase scripture.
- Never depict God, prophets or Krishna as figures. Abstract shapes, light, calligraphy-style type and geometry only.

## Sound hand-off
Lanes **01, 02, 03, 06** render **silent** video and write a cue list next to it. The shared mixer adds the sound so every one of those lanes is mixed identically:

```
renders/raw/A.mp4          silent video
renders/raw/A.cues.json    {"cues":[{"role":"whoosh","at":1.20},{"role":"impact","at":4.00,"gainDb":0}]}
node ../../shared/sound/mix.mjs renders/raw/A.mp4 renders/A.mp4 --cues renders/raw/A.cues.json
```

- `at` is seconds on the timeline — put it on the frame the thing happens (the mixer pre-rolls whooshes so their peak lands there).
- Roles available: `whoosh`, `impact`, `impact-soft`, `drop`, `pop`, `confirm`, `open`, `close`, `tick`, `select`, `click-soft`, `click-firm` (see `shared/audio/sfx/library.json`). There is **no riser** — use a whoosh into the impact.
- Follow the rules in `vendor/Razee4315_coldframe/.claude/skills/sound-design/SKILL.md` §3–4: every visible landing/move gets a sound, 3–4 sound families, **one** impact per video (the big moment), whoosh peak on the fastest frame.
- Lanes **04, 05** make their own audio (that is part of what is being tested), then run the mixer with `--keep-audio` (no cues) for loudness only.

## Output
Final files: `lanes/<lane>/renders/A.mp4 … E.mp4` (with sound). Also write `lanes/<lane>/NOTES.md`: what the skill did well, what fought you, render time per video, anything you had to hack.
