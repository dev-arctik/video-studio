<!--
  CLAUDE.md
  Instructions every Claude session in the video studio loads first.
  Points to WORKFLOW.md (the process) and studio/roles/ (who does what).
-->

# Video Studio

This folder is where all video work happens, for every client.

- **Follow `WORKFLOW.md`.** Read it fully at the start of any video task. The request decides which steps run; never assume a theme, platform, length or aspect ratio.
- **Know your role.** If your session was started with a role (Orchestrator, Script, Creator, Assets, Sound, QA), read `studio/roles/<role>.md` and `studio/roles/SESSIONS.md`, and stay inside the folders your role owns.
- **Projects live in** `projects/<client>/<YYYY-MM-DD>-<slug>/`, started by copying `projects/_template/`.
- **Client repositories are read-only from here.** Copy inputs into the project's `source/`; copy deliverables back into a client repo only when asked.
- **Brands** live in `studio/brands/<brand>/BRAND.md`: tokens, fonts, logos and respect rules. Respect rules are hard rules.
- **Voice** comes from Deepgram (`studio/voice/deepgram.mjs`, key `DEEPGRAM_API_KEY`): one voiceover per video, generated once from the approved script; the video is built to it.
- **Approval gates** (script, voice, look, generated images, final cut) need the requester's answer. A session never approves its own gate.
- **Images:** code first; the Codex image bridge (`~/.claude/skills/codex-image-bridge/`) for painterly or photo-like images only, run in the background, always checked by eye. Never install or log in to Codex for the user.
- **Never read `.env` files.** Keys come from the environment at runtime.
- Every file you create starts with a 2–5 line header (line 1 = relative path). Write each sentence on one line.
