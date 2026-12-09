<!--
  studio/library/papercut/README.md
  The shared paper-cut cut-out library: finished alpha PNGs, their anchors and prompts, reused across videos and grown with each new one.
  Explains what is here, how to use a piece in a project, the naming rules and how to add new pieces.
-->

# Paper-cut library

Layered cut-paper cut-outs for code-animated explainer videos. Each one is an alpha PNG drawn in one hand-made style (felt-like card, visible fibre, soft deckled edges, no baked shadows), ready to stack, parallax and hinge in code. `catalog.json` describes every file.

![style reference](style/reference-riverbank.png)

## What's here

| Folder | What | Contact sheet |
|---|---|---|
| `style/` | the style reference frame, an assembled person reference, and `style-prompt.md` | |
| `landscape/` | skies (night, pre-dawn, sunrise, day, sunset), sun, moon, stars, hills, tree lines, town, rivers, waves, ripples, banks, sand, sun glints | `_contact/landscape.png` |
| `architecture/` | building silhouettes, no people | `_contact/architecture.png` |
| `people/` | one folder per character, with bodies and their hinged arms | `_contact/people.png` |
| `animals/` | one folder per animal (deer, bird) | `_contact/animals.png` |
| `props/` | lamp, tools, flag, bowl, books, scroll, cards and frames | `_contact/props.png` |
| `prompts/` | `<id>.prompt.md`, the Codex prompt behind every piece | |

## Using a piece in a project

1. Find it in `catalog.json` or on a contact sheet.
2. **Copy** the PNG into the project's `assets/` (the library is shared; never point a build at it directly, so it can change without breaking old projects). Log it in the project's `manifest.json` with `"source": "studio/library/papercut/<file>"`.
3. Copy its `anchors` too. They are in the PNG's own pixels, so they stay correct at any scale if you scale them with the image.

### Anchors

| Key | Meaning |
|---|---|
| `ground` | the row the feet stand on; place it on the scene's ground line |
| `shoulder` / `elbow` | on a body: where its hinged arm's `pivot` pins |
| `pivot` | the point a piece rotates about (arm root, lamp flame base, flag pole top, tool grip) |
| `hand` / `grip` | where a prop attaches (pin the prop's `grip` or `pivot` on the arm's `hand`) |
| `hip`, `rim`, `muzzle`, `neck_pivot`, `ear_base`, `tail_root` | named per piece; see that entry |

**Hinged people:** each body in `people/` lists its `hinged` parts (for example `"arm-right": "people/man/arm-right.png"`). Draw the body, then the arm **over** it with the arm's `pivot` on the body's `shoulder` (or `elbow`), and swing the arm about its pivot. Arms are named by the character's own side; a figure facing right shows its right side, so the hinged arm is usually its right arm.

**Two scales.** Pieces marked `"scale": "cast-1024"` share one pixel scale (an adult standing is 1024 px), so any of them can stand together unscaled. Pieces marked `"riverbank-2048"` were cut for one 2048×1152 sunset scene; the riverbank man's `assembly` gives the offsets that rebuild him from his four pieces. Everything else is `"free"`: scale it to taste.

**Respect rules** (keep them when adding pieces): no God, prophet, deity or saint as a figure; people are ordinary, with no religious symbols or ritual dress; prayer and meditation stay generic; architecture holds no people; no text, logos or real-country flags in any piece. Titles and words are drawn in code on `props/card-*.png` or inside `props/frame-manuscript.png`.

## Naming

- Lowercase kebab-case: `<subject>[-<pose>][-<part>][-<side>].png`.
- People and animals get a folder per character: `people/<character>/<pose-or-part>.png` (`people/man/body.png`, `people/man/arm-right.png`, `people/seeker/kneeling.png`).
- The catalog `id` is the file name, prefixed with its folder for people and animals (`man-arm-right`, `deer-drinking`, `sky-night`). The prompt is `prompts/<id>.prompt.md`.
- A second version of an existing subject gets a describing suffix, not a number (`sun-sunset`, `trees-far-thin`, `river-thin`).

## Adding new pieces

1. Generate with the Codex image bridge, starting the prompt from `style/style-prompt.md` (write `USE:` and `SUBJECT:`, paste the block unchanged). Draw a hinged arm on the same sheet as its body.
2. Key the magenta to alpha, crop tight with about 3% margin (none under the feet of a standing figure), and check it by eye: style match, respect rules, joints and handedness, no magenta fringe.
3. Put the PNG in the right folder with a library name, save its prompt as `prompts/<id>.prompt.md` (2-5 line header, line 1 = its path; no machine paths or client names inside), and add a `catalog.json` entry with every field the others have.
4. Redraw the contact sheets: `python3 studio/library/papercut/_contact/make_sheets.py`.
5. Only finished cut-outs go in: no raw sheets, rejects or logs.
