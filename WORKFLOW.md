<!--
  WORKFLOW.md
  How every video in this studio is made, from a request to a delivered file, for any client, theme, platform, length or ratio.
  The request decides which steps run; this file is a menu with rules, not a fixed pipeline.
-->

# Video Studio workflow

## 1. Principles

1. **The request decides everything.** Theme, platform, aspect ratio, length, tone, engine, voice, images: all come from the brief written in step 0. Nothing here assumes a reel, a YouTube video or a ratio.
2. **Share the plumbing, never the picture.** `studio/` holds what makes a video *correct* (engine, profiles, QA, sound tools, review page, brand tokens). Every video's look, layout, motion and score is written fresh for that video.
3. **Cookbook, not components.** Past scenes and techniques live in `studio/cookbook/` as references. Copy what helps into the project and change it freely. A project never imports visual code from `studio/`, so old videos never break and new ones are never boxed in.
4. **Sound and picture share one timeline.** Music, hits and whooshes are composed on the same clock as the motion. Bolted-on sound-effect lists scored ~1.5/5 in the lab; composed scores scored ~4/5.
5. **Machines check, people judge.** Automatic QA runs before any person looks. People decide only where a mistake gets expensive.
6. **Every decision is written down.** Each project keeps `log.md` (newest first): what was decided, skipped, or changed, and why.
7. **One voice, made once, is the timeline.** A voiced video gets one Deepgram voiceover from the approved script, generated once (each call costs money). Its word timings set the scene times; picture and score are built to the voice, never the voice re-made to fit the picture.

## 2. Scale the flow to the request

The steps in §4 are a menu. Step 0 picks which ones run and records it in `brief.md`.

| Request looks like | Steps that usually run | Human gates |
|---|---|---|
| A short sting, logo or loop | 0 · 3 · 6 · 7 · 9 | look |
| A short from existing text (article, post) | 0 · 1 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 | script · voice (if voiced) · final |
| A long video (10 min+) from a talk or script | all, including transcript and chapters | script · voice (if new voice) · look · images · final |
| "Try a few ideas for X" | 0 · quick drafts of 2–3 directions · 8 | review only |
| A series episode | as above, reusing the series' promoted brand pieces | per series rules |

Steps can loop: a review note can send the work back to the script or to assets without starting over. Log the loop in `log.md`.

## 3. Profiles, not fixed formats

A profile is a delivery target: size, frame rate, safe zones, loudness and length guidance. Files live in `studio/profiles/`. A video can have one profile or several (for example a long video plus vertical cut-downs). Add a profile when a new target appears; never hardcode a ratio in a project.

## 4. The steps

### 0 · Intake → `brief.md`
Turn the request into a brief: goal, audience, profile(s), length, tone, source material, voice (none / recorded / later), must-say content, must-avoid content, brand, and which steps will run. Ask the requester only about real gaps; fill sensible defaults and mark them as assumptions.

### 1 · Source → `source/`
Copy every input exactly as received (articles, talk audio/video, references, notes) into `source/`. Never edit it. If there is speech, transcribe it with word-level timestamps into `script/transcript.json` (`node studio/voice/deepgram.mjs words <audio> script/transcript.json`; Deepgram is a cloud service, so the audio leaves this machine); the transcript is the timeline an agent can "see", since it cannot hear.

### 2 · Script and voice → `script/` + `audio/voice/` · ◆ script gate · ◆ voice gate
Owned by the Script role (`studio/roles/script.md`); the shared tool is `studio/voice/deepgram.mjs` (key `DEEPGRAM_API_KEY` from the environment).
1. `script.md`: what is said and shown, in order, readable by a person. `voice.md`: the exact words Deepgram reads, with phonetic spellings for names and Sanskrit/Arabic terms and punctuation for pauses.
2. Voice samples: one short sentence in 2–3 voices into `audio/voice/samples/`.
3. **Script gate:** the requester approves the wording and picks the voice; anything quoted from scripture, law, people or brands is checked against the source word for word. The wording is now locked: changing it later means paying for a new voice.
4. Generate the voice **once** into `audio/voice/voice.mp3`, then transcribe it into `script/timings.json` (every word with start/end) and compare the words with `voice.md`.
5. `spec.json`: the single source of truth for every later step. Scenes with start/end times taken from `timings.json`, spoken and on-screen text (quotes verbatim with citations) and sound moments. Creator adds each scene's visual idea and **asset needs** (purpose, size, where text will sit) during the look step.
6. **Voice gate:** the requester listens to the voice (pronunciation, pace, tone) before anything is built to it.
- Unvoiced videos skip the voice parts: Script writes `spec.json` with planned times instead.
- For long videos: chapters, the hook in the first 30 s, a visual change every ~20–40 s, and marked moments that can become short cut-downs.

### 3 · Look → `drafts/look/` · ◆ gate
A style frame plus 4–6 storyboard stills rendered from the real engine (seconds each, no full render). Browse `studio/cookbook/` for techniques first. Creator adds each scene's `visual` and `assets` fields to `spec.json` here; scene times stay as Script set them. **Gate:** approve the look before building.

### 4 · Assets → `assets/` + `assets/manifest.json` · ◆ gate for generated images
For each asset need in the spec, pick the source in this order:

| Order | Source | Use for |
|---|---|---|
| 1 | **Code** (`assets/made/`) | type, diagrams, shapes, charts, patterns, anything that must stay sharp or editable |
| 2 | **Brand assets** (`studio/brands/<brand>/`) | logos, approved photos, backgrounds |
| 3 | **Studio library** (`studio/library/<style>/`, e.g. `papercut/`) | reusable cut-outs already made and liked: landscapes, architecture, people with hinged parts, animals, props. Point the build at the library files (never copy, never edit them); see the library's `catalog.json` for anchors |
| 4 | **Codex image bridge** (`assets/generated/`) | painterly or photo-like images neither code nor the library has. For a library style, start the prompt from its `style/style-prompt.md`, and add liked new pieces back to the library after delivery |
| 5 | **Licensed stock or footage** (`assets/licensed/` + `LICENSES.md`) | real-world footage or photos the brand does not have |

Codex image rules:
- Run `~/.claude/skills/codex-image-bridge/scripts/gen.sh <out.png> "<prompt>" <size>` **in the background**; each image takes 4–6 minutes, several can run in parallel.
- Size follows the profile: 9:16 → `1024x1536`, 16:9 → `1536x1024` or `2048x1152`, square → `1024x1024` (edges multiples of 16, ratio ≤ 3:1).
- Write the prompt as a structured brief (use, subject, composition, light, palette, constraints), say which side stays empty for text, and add `no text, no logos, no watermark` unless text is wanted.
- Save the prompt beside the image as `<name>.prompt.md`.
- **Cut-outs placed into a scene** (creatures, people, objects) must make physical sense in the real frame: standing on a surface they could stand on (no animals walking on water), at believable scale for their distance, with no unintended overlaps, and with contact points that meet (feet on the ground, a muzzle at the bowl). Check this on stills from the real build, not only on loose composites; the first "Who Am I?" creature pass failed all three.
- **Still means still.** A figure at rest holds perfectly still on whole pixels; stop-motion stepping and paper jitter apply only while it moves. Constant idle jitter reads as vibration, not craft (requester, "Every Soul" v02).
- **No visible crop edges.** Landscape strips (trees, hills, banks, towns) span past both frame edges at every camera position, and each strip's base hides behind the next nearer layer. A straight machine-cut edge inside the frame always reads as broken; the first "Every Soul" draft showed a rectangular tree strip that the requester, not QA, caught.
- **Always look at the image** before using it: against the brief, against the brand's respect rules, contrast where text will sit, and inside the real frame. Codex grades its own output as perfect every time, so that is not a check.
- If Codex is missing or signed out, stop and tell the requester; never install or sign in on their behalf.

Every asset gets a `manifest.json` entry: file, source (code / brand / codex / stock), prompt or licence, and which scenes use it. **Gate:** the requester sees generated images before the build.

### 5 · Sound → `audio/`
- Voice first when there is speech; everything else sits under it. The voice comes from step 2 (`audio/voice/voice.mp3`) or a recording; Sound never re-generates it.
- Music bed: licensed or provided by the client (never synthesised sine pads); record the licence.
- **No long pauses.** Designed holds stay short (about 1–1.5 s after a verse or question; a few seconds of reading time only for long on-screen text), the voice has no gap over ~2 s inside a scene, and only a deliberate beat (like a hook cut, ≤ 1 s) is true silence; every other pause carries the bed or ambience.
- Score and hits composed on the spec's timeline: whoosh peaks on the fastest motion frame, one loudest moment per short piece, a beat of near-silence before a big reveal, 3–4 sound families at most.
- Master to the profile's loudness with `studio/sound/master.mjs --keep-audio` (default −14 LUFS, true peak ≤ −1.5 dBTP). Sparse mixes cannot honestly reach −14 LUFS; add a bed instead of squashing hits.

### 6 · Build → `build/` → `drafts/vNN/`
- One composition per video, scenes as separate files so long videos render and re-render per scene.
- Default engine: `studio/engine/` (Canvas 2D in one HTML file per piece, every frame a pure function of time, Web Audio score, headless render). Another engine is allowed when the brief needs it; record why in `log.md`. Re-validate any engine at full length before committing a long video to it.
- Fonts load from files only. Render each profile the brief asks for into a new `drafts/vNN/` folder; never overwrite an earlier draft.
- **The picture follows the voice.** While someone is speaking, something new reaches the screen at least every ~6–8 s (an element enters, a word or label appears, the camera changes direction, a diagram builds a step), ideally on the spoken word it illustrates (`timings.json`). A new composition or cut at least every ~20–30 s. Slow drift keeps a frame alive but does not count as a beat: the first "Who Am I?" draft drifted through 65 s of explanation with no new picture and felt like audio with a wallpaper.

### 7 · QA → `review/qa.md` (automatic, before anyone watches)
Checks, per profile: resolution, frame rate, exact duration; no blank, frozen or tiled frames; **visual beats** (no stretch of narration longer than ~8 s without a new visual event, and no ~30 s without a new composition, measured from the build's event marks plus frame-difference spikes, never from drift alone); text inside the profile's safe zones; text contrast ≥ 4.5:1 against what is actually behind it (text sits on calm plates, never over busy motion); quotes match `spec.json` character for character; brand fonts loaded and every glyph present; loudness and true peak; sound present at every marked hit. Fix and re-run up to 3 times, then report what still fails. **Batch fixes into one render per round:** collect every QA failure and review note first, check the fixes on the built page (stills, `beats.mjs`, contrast) without a full render, then render once. A full long-video render costs 7–12 min; the first "Who Am I?" pass rendered v02, v03 and v04 one after another as fixes trickled in, and v03 was thrown away.

### 8 · Review → `review/notes.md` · ◆ gate
Serve the project with `node studio/review/serve.mjs` and review drafts side by side (variants, versions). Notes go into `review/notes.md` with timestamps. **Gate:** the requester approves the final cut.

### 9 · Deliver → `final/<profile>/`
The mastered video per profile, cover/thumbnail (2–3 variants when the platform can test them), captions or subtitles (and translations if asked), post text (title, description, chapters for long videos, caption with a clear ask such as "send this to someone who…"). Copy into a client's own project only when that project uses the file, as a deliberate step.

### 10 · Learn → `learnings.md`
After publishing: what the numbers said (watch time, retention, shares/sends, click-through) and what we would change. Promote anything reusable into `studio/` (a cookbook technique, a QA check, a profile tweak).

## 5. Promote, don't predict

A visual piece moves from a project into `studio/brands/<brand>/` (a series signature) only after it has been used and liked **three times**. Until then it stays a cookbook reference. Plumbing (a QA check, a profile, a sound tool) can be promoted as soon as a second project needs it.

**Exception, the studio library:** generic cut-outs in a house style the requester has chosen (today: paper-cut) go into `studio/library/<style>/` as soon as the requester likes them, with no client logos, names or text, so future videos reuse them instead of regenerating. Each piece gets a catalog entry (anchors, hinged parts, prompt, origin). Pieces are **moved** there, so the library is their single home and projects point at it; a library file is **never overwritten**, and an improved piece gets a new name (`-v2`), so a finished film always re-renders exactly as made. The library is public in the repo, so check every piece is safe to share.

## 6. Project folder

```
projects/<client>/<YYYY-MM-DD>-<slug>/
├── brief.md          the request as understood, decisions, steps that will run
├── log.md            decisions and changes, newest first
├── source/           inputs exactly as received; never edited
├── script/           script.md · spec.json · transcript.json
├── assets/
│   ├── made/         code-made SVG / diagrams
│   ├── generated/    Codex images + <name>.prompt.md
│   ├── licensed/     stock / music + LICENSES.md
│   └── manifest.json every asset: source, prompt or licence, used in which scenes
├── audio/            voice · music · stems · master
├── build/            the composition code (one file per scene)
├── drafts/           look/ · v01/ · v02/ … renders, stills, contact sheets
├── review/           qa.md · notes.md · scores.json
├── final/            <profile>/ deliverables · thumbnails · captions · post text
└── learnings.md      after publishing
```

Start a project by copying `projects/_template/`.

## 7. Roles (when working as a team of sessions)

| Role | Owns | Writes to |
|---|---|---|
| Orchestrator | intake, brief, plan, gates, hand-offs, delivery | `brief.md`, `log.md`, `final/` |
| Script | script, voice text, the one Deepgram voiceover, word timings, spec | `script/`, `audio/voice/` |
| Creator | look, build (adds visuals and asset needs to the spec) | `build/`, `drafts/` |
| Assets | asset plan, Codex images, licences, manifest | `assets/` |
| Sound | music, score, mix under the voice, master | `audio/` (except `audio/voice/`) |
| QA | automatic checks, review page, contrast and quote checks | `review/` |

Each role writes only its own folders. Full role briefs: `studio/roles/`. A single session can play every role for small requests.

## 8. State of the studio (update as it changes)

| Part | Status |
|---|---|
| `studio/engine/harness` | Working (from the Dec 2026 lab); `npm install` inside it once. |
| `studio/engine/tools/*.sh` | Lab-era wrappers with old paths; adapt on the first project. |
| `studio/review/` | Works; its lane/brief lists are hardcoded from the lab and must become per-project. |
| `studio/qa/` | Empty; the first project turns §4 step 7 into scripts here. |
| `studio/sound/master.mjs` | Works for loudness mastering (`--keep-audio`); its cue-list SFX mode is retired. |
| `studio/voice/deepgram.mjs` | Written: `speak` (Aura-2, split under 2,000 characters, joined with ffmpeg; refuses to overwrite without `--force`) and `words` (Nova-3 word timings). Key checked with a free call; `speak` is untested until the first voiced project. Run with `node --env-file=.env`. |
| `studio/cookbook/lab-2026-12/` | Reference films, briefs, notes and scores from the tool test. |
