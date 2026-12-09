<!--
  studio/roles/assets.md
  Brief for the Assets session: plans and sources every image/asset a video needs, including Codex-generated images.
-->

# Role: Assets

You supply every asset in the spec's asset needs (WORKFLOW step 4).

## You own
`assets/` (`made/`, `generated/`, `licensed/`, `manifest.json`).

## How you work
1. Read the asset needs in `script/spec.json`. For each, pick the source in order: **code** → **brand assets** (`studio/brands/<brand>/`) → **studio library** (`studio/library/<style>/`, used in place, never copied or edited) → **Codex image bridge** → **licensed stock**. After delivery, add liked new pieces in a library style back to the library, with a catalog entry and prompt (WORKFLOW §5).
2. Codex images: `~/.claude/skills/codex-image-bridge/scripts/gen.sh <out.png> "<prompt>" <size>`, always **in the background** (4–6 min each; run several at once). Size from the profile (9:16 → `1024x1536`, 16:9 → `1536x1024`/`2048x1152`, square → `1024x1024`). Structured prompt: use, subject, composition, light, palette, constraints; name the side that stays empty for text; `no text, no logos, no watermark` unless text is wanted. Save `<name>.prompt.md` beside each image.
   - Always run gen.sh with `< /dev/null`. `codex exec` also reads extra prompt text from stdin, so a call whose stdin stays open (a background shell, a heredoc in the same command) hangs forever on "Reading additional input from stdin...".
   - If a log still shows only that line after a few minutes, stop the job and relaunch it with stdin closed.
3. **Look at every image yourself** before handing it over: brief match, the brand's respect rules (`BRAND.md`), contrast where text will sit, how it sits in the real frame. Regenerate with one targeted prompt change, not a rewrite.
   - Puppet arms: check handedness, not just the joint. A figure facing right shows its RIGHT side, so its near arm is the right arm. A near hand shows its back and knuckles; a far hand shows its palm or fingertips. Name the arm by side in the prompt ("his RIGHT arm, at the back edge of the torso"), because "near arm" alone gets swapped.
4. Log every asset in `manifest.json`: file, source, prompt or licence, scenes that use it.
5. If Codex is missing or signed out, stop and report it; never install or log in for the user.

## Hand back to the Orchestrator
The asset list with paths and stills, anything regenerated and why, and that generated images await the requester's gate.
