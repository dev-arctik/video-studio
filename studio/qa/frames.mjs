#!/usr/bin/env node
// studio/qa/frames.mjs
// Picture-health checks on the rendered file: blank (one flat colour), frozen (no change for seconds) and tiled (the picture repeated side by side or top and bottom) frames.
// Thresholds match the engine lint (studio/engine/harness/lint.mjs) so a work that passes lint does not fail here for a different reason.
// Usage: node studio/qa/frames.mjs <video.mp4> [--profile name] [--fps 5]

import { rawFrames, result, cliContext, report, isMain, fmtT, sceneAt } from "./lib.mjs";

const BLANK_STD = 4.0;      // luma std (0..255) of the 160 px frame: below this it is one flat colour
const BLANK_FAIL = 0.5;     // seconds: a dip to black on a cut is fine, a held blank is not
const STILL_DIFF = 0.25;    // mean luma change vs the first frame of a still run (ffmpeg freezedetect n=0.001)
const STILL_PIX = 0.002;    // ...and under 0.2% of pixels changed by more than 12/255: a verse line fading in is small on average but sharp, and a viewer sees it
const STILL_WARN = 2.0;     // seconds
const STILL_FAIL = 3.0;     // seconds: reads as a stalled player
const TILE_DIFF = 1.5;      // mean luma difference between two halves: below this the halves are copies
const TILE_STD = 12;        // only frames with real detail can be judged tiled; two halves of a near-black frame always match

// Merge per-sample flags into [start, end] runs in seconds.
function runs(flags, step) {
  const out = [];
  let s = null;
  flags.forEach((f, i) => {
    if (f && s === null) s = i;
    if ((!f || i === flags.length - 1) && s !== null) { out.push([s * step, (f ? i + 1 : i) * step]); s = null; }
  });
  return out;
}

function stats(px) {
  let sum = 0;
  for (let i = 0; i < px.length; i++) sum += px[i];
  const mean = sum / px.length;
  let v = 0;
  for (let i = 0; i < px.length; i++) v += (px[i] - mean) ** 2;
  return Math.sqrt(v / px.length);
}

// Halves compared by translation, not mirroring, so a centred symmetric design is not mistaken for a tiling bug.
function halfDiff(px, w, h) {
  let lr = 0, tb = 0;
  const hw = w >> 1, hh = h >> 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < hw; x++) lr += Math.abs(px[y * w + x] - px[y * w + x + hw]);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) tb += Math.abs(px[y * w + x] - px[(y + hh) * w + x]);
  return Math.min(lr / (hw * h), tb / (w * hh));
}

export function checkFrames(ctx) {
  const fps = Number(ctx.args?.fps || 5), step = 1 / fps;
  const { frames, w, h } = rawFrames(ctx.video, { fps, w: 320 }); // 320 px keeps a line of text visible to the diff; 160 px averaged it away
  const std = frames.map(stats);
  const where = (t) => `${fmtT(t)} (scene ${sceneAt(ctx.spec, t)})`;

  // Blank
  const blank = runs(std.map((s) => s < BLANK_STD), step);
  const bItems = [], bStat = [];
  for (const [a, b] of blank) {
    const st = b - a > BLANK_FAIL ? "FAIL" : "WARN";
    bStat.push(st);
    bItems.push(`${st} flat frame ${where(a)}–${fmtT(b)} (${(b - a).toFixed(1)} s)`);
  }
  if (std[0] < BLANK_STD && !bStat.includes("FAIL")) { bStat.push("WARN"); bItems.unshift("WARN the first frame is flat: it is the default thumbnail and the swipe decision"); }
  const minStd = Math.min(...std);
  const out = [result("blank-frames", bStat.includes("FAIL") ? "FAIL" : bStat.length ? "WARN" : "PASS", `${blank.length} flat stretch(es); lowest luma std ${minStd.toFixed(1)} (floor ${BLANK_STD})`, bItems)];

  // Frozen: compare against the first frame of the current still run, so slow drift still adds up.
  const still = [false];
  let anchor = frames[0];
  for (let i = 1; i < frames.length; i++) {
    let d = 0, big = 0;
    const f = frames[i];
    for (let k = 0; k < f.length; k++) { const x = Math.abs(f[k] - anchor[k]); d += x; if (x > 12) big++; }
    d /= f.length;
    const isStill = d < STILL_DIFF && big / f.length < STILL_PIX;
    still.push(isStill);
    if (!isStill) anchor = f;
  }
  const frozen = runs(still, step).map(([a, b]) => [Math.max(0, a - step), b]); // the run starts at the frame before the first still sample
  const fItems = [];
  let fWorst = "PASS", longest = 0;
  for (const [a, b] of frozen) {
    const d = b - a;
    longest = Math.max(longest, d);
    const st = d > STILL_FAIL ? "FAIL" : d > STILL_WARN ? "WARN" : null;
    if (!st) continue;
    if (st === "FAIL" || fWorst === "PASS") fWorst = st;
    fItems.push(`${st} frozen ${where(a)}–${fmtT(b)} (${d.toFixed(1)} s)`);
  }
  out.push(result("frozen-frames", fWorst, `longest still stretch ${longest.toFixed(1)} s (WARN > ${STILL_WARN} s, FAIL > ${STILL_FAIL} s)`, fItems));

  // Tiled
  const tiled = runs(frames.map((f, i) => std[i] >= TILE_STD && halfDiff(f, w, h) < TILE_DIFF), step);
  out.push(result("tiled-frames", tiled.length ? "FAIL" : "PASS", tiled.length ? `${tiled.length} stretch(es) where the picture repeats` : `no repeated halves in ${frames.length} samples`, tiled.map(([a, b]) => `FAIL tiled ${where(a)}–${fmtT(b)}`)));
  return out;
}

export const id = "frames";
export const run = checkFrames;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkFrames(ctx));
}
