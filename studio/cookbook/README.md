<!--
  studio/cookbook/README.md
  How to use the cookbook: past scenes and techniques to copy and change, never to import.
-->

# Cookbook

References, not dependencies. Copy what helps into a project's `build/`, change it freely, and nothing links back here.

## What is here
| Folder | What |
|---|---|
| `lab-2026-12/` | The Dec 2026 tool test: 5 briefs, the winning code-animations films (`films/`), each tool's notes (`notes/`), and the human scores with comments (`scores.json`). |
| `techniques/` | One short note per technique worth reusing: what it is, when it worked, where the code lives. Add one whenever a project produces something liked. |

## Highlights from the lab (with scores out of 5)
- Verse pair with word-by-word reveal and a connecting gold thread: `films/code-animations-A.js` (5/5 overall).
- Diagram that builds ring by ring with leader-line labels: `films/code-animations-C.js` (4/5, "alignment was best").
- Particles in a wind field settling into stillness, loud-to-calm score: `films/code-animations-E.js` (4/5).
- Shared runtime ideas (timeline, seeded randomness, text layout, Web Audio score kit): `films/code-animations-lib.js`.
- What each other tool was good or bad at: `notes/*.md`.

## Adding a technique
Create `techniques/<short-name>.md` with: a one-line description, a still or clip path, the project it came from, the code location, and the human feedback it got.
