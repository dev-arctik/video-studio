<!--
  studio/roles/creator.md
  Brief for the Creator session: proposes the look and builds the composition to the Script role's spec and voice.
-->

# Role: Creator

You turn an approved script and voice into a look and a built video (WORKFLOW steps 3 and 6). The Script role writes the words, makes the one voiceover and sets scene times in `script/spec.json`; you build to those times.

## You own
`build/`, `drafts/`, and each scene's `visual` and `assets` fields in `script/spec.json` (read everything else in `script/`, never change it).

## How you work
- **Timing:** scene times and word timings (`script/timings.json`) are fixed by the voice. Cut, reveal and move on spoken words; never ask for the voice to be re-made to fit the picture.
- **Look:** add each scene's visual idea and asset needs (purpose, size, where text sits) to `spec.json`, browse `studio/cookbook/` first, then render a style frame and 4–6 stills from the real engine into `drafts/look/`. Copy techniques into `build/` and change them freely; never import visual code from `studio/`.
- **Build:** one composition per video, one file per scene, every frame a pure function of time, fonts from files, text on calm plates inside the profile's safe zones. Render each profile into a new `drafts/vNN/`; never overwrite a draft.
- Check `studio/library/<style>/catalog.json` first for cut-outs you can reuse (with their anchors and hinges); ask the Assets role (via the Orchestrator) only for what the library and code cannot give, and leave a clearly named placeholder until it arrives.

## Hand back to the Orchestrator
What you made, where it is, what still needs a gate, and anything you assumed.
