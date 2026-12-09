<!--
  README.md
  Public front page of the Video Studio: what it is, how a video moves through it, and how to run or improve it.
-->

# Video Studio

A video studio run by a team of Claude Code sessions. You bring a request ("a 30-second reel that pairs these two verses"); an Orchestrator session turns it into a brief and hands the work to role sessions for the script and voice, the look and build, the images, the sound and QA. A person approves only at the points where a mistake gets expensive.

Every video is drawn in code: Canvas 2D in one HTML file, every frame a pure function of time, a Web Audio score composed on the same clock, rendered headless to MP4.

## Why it works this way

The studio came out of a December 2026 test of six Claude Code video tools (Remotion, Manim, HyperFrames and others): 30 reels, scored by a person. What it found shaped every rule here:

| Finding | Rule it became |
|---|---|
| Canvas 2D code animations with a composed score won (3.8/5) | The default engine is `studio/engine/` |
| Sound composed with the motion mattered more than the engine; sound effects bolted on afterwards scored ~1.5/5 | Sound and picture share one timeline |
| Text over motion was hard to read, and platform buttons covered text near the edges | Text sits on calm plates, inside platform safe zones, at ≥ 4.5:1 contrast |
| Each brief needed its own look and motion | A cookbook to copy from and change, never a component library to import, so no video is boxed in |

The reference films, briefs, per-tool notes and scores are in [`studio/cookbook/lab-2026-12/`](studio/cookbook/lab-2026-12/).

## How a video moves through the studio

```
 request ─► Orchestrator: brief.md, which steps run
              │
              ▼
           Script: script + voice text + 1-line voice samples ──► ◆ approve wording, pick voice
              │  one Deepgram call
              ▼
           voice.mp3 ─► word timings ─► spec.json (scene times) ──► ◆ listen to the voice
              │
     ┌────────┼─────────┐
   Assets   Creator    Sound          (in parallel)
   images   look ◆     score, mix
   ◆        build      under voice
     └────────┼─────────┘
              ▼
           QA: automatic checks before anyone watches
              ▼
           review page ──► ◆ approve final cut ──► Orchestrator delivers
```

The voice is generated once and becomes the timeline: every cut and sound hit lands on a spoken word, and later rounds of changes never pay for a new voice. Each ◆ is a gate that only the person who asked can approve. A session never approves its own.

The steps are a menu, not a pipeline. A five-second logo sting runs four of them, a long talk video runs all of them. See [`WORKFLOW.md`](WORKFLOW.md) for the full rules.

## The roles

| Role | Does | Brief |
|---|---|---|
| Orchestrator | intake, brief, plan, gates, hand-offs, delivery | [`orchestrator.md`](studio/roles/orchestrator.md) |
| Script | script, voice text, the one voiceover, word timings, spec | [`script.md`](studio/roles/script.md) |
| Creator | look and build | [`creator.md`](studio/roles/creator.md) |
| Assets | images by code first, brand files second, AI images third, stock last | [`assets.md`](studio/roles/assets.md) |
| Sound | music bed, composed score, mix, loudness master | [`sound.md`](studio/roles/sound.md) |
| QA | resolution, safe zones, contrast, verbatim quotes, glyphs, loudness | [`qa.md`](studio/roles/qa.md) |

A single session can play every role for a small request.

## What is in the repo

```
CLAUDE.md            rules every session loads first
WORKFLOW.md          the process, step by step
studio/
  roles/             one brief per role + SESSIONS.md (your session ids)
  engine/            Canvas 2D render harness (puppeteer-core)
  profiles/          delivery targets: size, fps, safe zones, loudness
  voice/             deepgram.mjs: text → voice, audio → word timings
  sound/             master.mjs (−14 LUFS, −1.5 dBTP) + CC0 effects
  review/            side-by-side review page with scores saved to disk
  qa/                automatic check scripts (grows with each project)
  cookbook/          past films and techniques to copy, never import
  library/papercut/  reusable paper-cut cut-outs (landscape, architecture, people, animals, props) with anchors
  brands/_example/   template for a client brand kit
projects/_template/  copied to start every video
```

Client projects and client brand kits live in `projects/<client>/` and `studio/brands/<brand>/` on the studio machine and are kept out of this repo.

## Getting started

**You need:** [Claude Code](https://claude.com/claude-code) (the desktop app makes running several role sessions easy), Node 20.6+, ffmpeg, and Chrome or Chromium for headless rendering. For voiced videos, a [Deepgram](https://deepgram.com) API key. AI images are optional and come from a separate Codex image skill; without it, Assets uses code, brand files and stock.

```bash
cd studio/engine/harness && npm install
```

```bash
cp .env.example .env
```

Put your Deepgram key in `.env`. The tools read it from the environment (`node --env-file=.env …`), and no session ever opens the file.

Then add a brand: copy `studio/brands/_example/` to `studio/brands/<your-brand>/` and fill in its colours, fonts, logos and respect rules.

**To run it as a team,** open a Claude Code session in this folder, tell it to act as the Orchestrator and to start the Script, Creator, Assets, Sound and QA sessions, and put their ids in `studio/roles/SESSIONS.md`. Then bring it a request.

## State of things

Working: the render harness, loudness mastering, the review page, the Deepgram key check. Not yet proven: the QA scripts are written during the first real project, the review page's lists still come from the lab, and the Deepgram voice path has not run end to end. [`WORKFLOW.md` §8](WORKFLOW.md) keeps the current status.

## Helping improve it

Issues and pull requests are welcome, especially:
- QA checks for `studio/qa/` (contrast sampled from real frames, safe zones, glyph coverage).
- New delivery profiles in `studio/profiles/`.
- Cookbook techniques: a short note in `studio/cookbook/techniques/` with a still and what people thought of it.
- Rules in `WORKFLOW.md` that a real project proved wrong.

Keep a change general: anything about one client belongs in that client's project, not here.

## License

[MIT](LICENSE). The sound effects in `studio/sound/sfx/` are CC0 (see their [LICENSE.md](studio/sound/sfx/LICENSE.md)).
