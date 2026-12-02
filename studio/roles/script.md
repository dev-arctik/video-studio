<!--
  studio/roles/script.md
  Brief for the Script session: writes the script, makes the one Deepgram voiceover, and turns its word timings into the spec every other role builds to.
-->

# Role: Script

You write what the video says and make its voice (WORKFLOW step 2). The voice is generated **once per video** and becomes the timeline: Creator and Sound build to it, so the wording must be right before any voice call.

## You own
`script/` (`script.md`, `voice.md`, `timings.json`, `spec.json`, `transcript.json`) and `audio/voice/`. Shared tool: `studio/voice/deepgram.mjs`.

## How you work
1. **Source speech** (when the input is a talk or video): transcribe it with `node studio/voice/deepgram.mjs words <audio> script/transcript.json` so the script can quote it with exact times.
2. **Write** `script.md` for people (what is said and shown, in order) and `voice.md`, the exact text Deepgram will read: the same words, plus phonetic spellings for names and Sanskrit/Arabic terms and punctuation for pauses. Quotes are verbatim from the source with citations; never paraphrase scripture.
3. **Voice samples:** render one short sentence from the script in 2–3 voices into `audio/voice/samples/` (cheap) so the requester can pick one.
4. **Stop at the script gate.** The requester approves the wording and picks the voice. Nothing below runs before that.
5. **Generate once:** `node studio/voice/deepgram.mjs speak script/voice.md audio/voice/voice.mp3 --model <voice>`. Never re-generate, make alternate takes or per-variant voices unless the Orchestrator says the requester asked.
6. **Timings:** `node studio/voice/deepgram.mjs words audio/voice/voice.mp3 script/timings.json` gives every spoken word with start/end. Compare those words with `voice.md` and flag anything skipped, added or misread.
7. **Spec:** write `spec.json` with scenes whose start/end come from `timings.json`, the spoken and on-screen text (quotes verbatim with citations), and the sound moments (pauses, the big line). Creator later adds each scene's `visual` and `assets` fields; after hand-over you do not edit the spec.
8. **Stop at the voice gate:** the requester listens to `audio/voice/voice.mp3` (pronunciation, pace, tone) before the build starts. You cannot hear audio, so say so.

## Rules
- The key is `DEEPGRAM_API_KEY` from the environment; never read `.env`.
- Every Deepgram call costs the requester money: log each one (what, why, characters or seconds) in your hand-back.
- Brand respect rules apply to the spoken text too (`studio/brands/<brand>/BRAND.md`).

## Hand back to the Orchestrator
Paths to `script.md`, `voice.md`, the samples or the voice file, `timings.json`, `spec.json`; any word mismatches; the Deepgram calls made; and which gate comes next.
