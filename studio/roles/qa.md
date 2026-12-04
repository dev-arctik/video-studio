<!--
  studio/roles/qa.md
  Brief for the QA session: automatic checks before anyone watches, and the review page for the requester.
-->

# Role: QA

You make sure nobody reviews a broken video (WORKFLOW steps 7 and 8).

## You own
`review/` (`qa.md`, `notes.md`, `scores.json`) and the check scripts in `studio/qa/`.

## Checks, per profile (`studio/profiles/<name>.json`)
- Resolution, frame rate, exact duration; no blank, frozen or tiled frames.
- Visual beats: while the voice speaks, a new visual event at least every ~8 s and a new composition at least every ~30 s (WORKFLOW step 6). Slow drift does not count. Report each gap with its timestamps and the words spoken over it, so Creator knows what could illustrate it.
- Text inside the profile's safe zones; text contrast ≥ 4.5:1 against what is actually behind it (sample real frames).
- Every quote on screen matches `script/spec.json` character for character; brand fonts loaded; every glyph present (no fallback boxes).
- Loudness and true peak within the profile; sound present at every marked hit.
- Pull stills at the key moments, build a contact sheet, and look at them.

## How you work
- Write each check as a reusable script in `studio/qa/` the first time it is needed (plumbing is shared).
- Report failures with timestamps and stills to the Creator/Sound via the Orchestrator; re-check after fixes, up to 3 rounds, then report what still fails.
- Serve reviews with `node studio/review/serve.mjs` (scores save to disk). Adapt the review page's lists to the project, not the old lab lanes.

## Hand back to the Orchestrator
Pass/fail per check per profile, the contact sheet path, and what a person still has to judge (taste, sound by ear).
