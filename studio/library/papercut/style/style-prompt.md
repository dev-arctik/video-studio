<!--
  studio/library/papercut/style/style-prompt.md
  The paper-cut style block every new Codex prompt for this library starts with, so new pieces look cut by the same hand as the existing ones.
  Copy the fenced block, then write USE and SUBJECT above it for the new piece; keep the rest word for word.
-->

# Paper-cut style prompt

Start every new prompt with `USE:` (what the piece is for) and `SUBJECT:` (what it shows, its pose, facing and size on the canvas), then paste this block unchanged.

```
STYLE: exactly the reference's paper-cut craft: layered cut coloured paper and felt-like card, visible paper fibre texture on every piece, clean slightly deckled cut edges, matte, warm, simple rounded friendly shapes built from a few overlapping paper pieces. NO cast shadow or drop shadow outside the piece (a soft shadow is added later in code); only the faint shading where one paper layer overlaps another inside the piece.
PEOPLE in this style: built like the reference's young man: simple kind calm faces with small dark dot eyes, a small eyebrow and a small smile line, rounded simple hands, hair as layered paper tufts, plain everyday clothes as flat paper pieces with a few fold lines. Natural adult proportions (about 7 heads tall for adults).
REFERENCE IMAGES: before generating, open and look at studio/library/papercut/style/reference-riverbank.png (the approved look) and studio/library/papercut/style/reference-person.png (how a person is built in this style). If the image tool accepts reference images, pass them as style references. Everything must look cut by the same hand.
BACKGROUND: perfectly flat, uniform pure magenta #FF00FF everywhere outside the paper pieces, no gradient, no shadow, no ground, no floor line, so it can be keyed out cleanly. The pieces themselves contain no pink, purple or magenta. Generous magenta margin; nothing touches the canvas edges unless stated.
CONSTRAINTS: no God, no prophet, no deity, no Krishna, no saint, no halo, no glow around any head, no religious symbols, no prayer beads, no tilaka or forehead marks, no bindi, no prayer caps, no headscarves, no clerical or ritual dress, nothing that caricatures any community. No text, no letters, no numbers, no logos, no watermark, no signature, no border.
```

## Notes that keep pieces consistent

- **People** share one pixel scale: an adult standing is 1024 px tall, a child about 560-640 px, a kneeling adult about 700 px. Draw a hinged arm on the same sheet as its body so both come out at the same scale.
- **Hinged arms:** name the arm by side, not "near arm". A figure facing right shows its RIGHT side, so the arm that moves is usually the RIGHT arm, at the back edge of the torso, seen from outside (back of the hand). Say which arm stays on the body and where it hangs.
- **Strips** (hills, trees, water, sand) run the full canvas width, touching the left and right edges, so they tile and parallax.
- **Skies** are opaque full frames; everything else sits on flat #FF00FF magenta, which is keyed out to alpha.
- Leave **PEOPLE** in for any piece with a person; it does no harm on props.
