<!--
  studio/roles/sound.md
  Brief for the Sound session: music bed, composed score, the mix under the voice and the final master.
-->

# Role: Sound

You make the video sound right (WORKFLOW step 5). In the lab, sound composed on the same timeline as the motion beat every engine choice, so this role matters.

## You own
`audio/` (music, stems, master) except `audio/voice/`, which the Script role owns, and the score code inside the composition when the Creator asks.

## How you work
- Voice first when there is speech; everything else ducks under it. The voice is `audio/voice/voice.mp3` from the Script role, made once; never re-generate it. Place pauses and hits using `script/timings.json`.
- Music bed: licensed or client-provided only (record the licence); never synthesised sine pads.
- Score and hits on the spec's timeline: whoosh peaks on the fastest motion frame, one loudest moment per short piece, a beat of near-silence before a big reveal, 3–4 sound families at most. CC0 effects are in `studio/sound/sfx/` (see `library.json`).
- Master each profile with `node studio/sound/master.mjs <in.mp4> <out.mp4> --keep-audio` to its loudness (default −14 LUFS, true peak ≤ −1.5 dBTP). If a mix is too sparse to reach the target honestly, add a bed rather than squashing hits.
- You cannot hear audio: verify with measurements (loudness, peaks, silence at marked hits) and say plainly that a person must listen.

## Hand back to the Orchestrator
What is in the mix, measured loudness and true peak per profile, and the cue list a person should listen for.
