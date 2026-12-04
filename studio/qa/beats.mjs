#!/usr/bin/env node
// studio/qa/beats.mjs
// Visual beats (WORKFLOW step 6–7): while the voice speaks, something new must reach the screen every few seconds and the composition must change now and then; slow drift does not count.
// Events = the build's event marks + text appearing (text map) + local frame-difference spikes; compositions = cuts and large changes. Each gap is reported with the words spoken over it, also written to beats.md beside the stills.
// Usage: node studio/qa/beats.mjs <video.mp4> [--profile name] [--events marks.json] [--beat-event 8] [--beat-comp 30]

import fs from "node:fs";
import path from "node:path";
import { rawFrames, result, cliContext, report, isMain, fmtT, sceneAt, projectRules, spokenWords } from "./lib.mjs";
import { outDir } from "./stills.mjs";

const FPS = 5, W = 320;           // analysis copy: 5 frames/s, 320 px grey
const BX = 16, BY = 9;            // block grid for local change
const BLUR = 3;                   // box-blur radius (px at 320) before differencing
const EV_LAG = 3;                 // frames (0.6 s): compare with this far back, so fades and slow entrances still register
const EV_T = 10;                  // block mean |Δ| (0..255) above which a block has visibly changed
const EV_REL = 3;                 // ...and at least 3× the frame's median block change, so global drift or a pan doesn't count
const COMP_LAG = 5;               // frames (1 s) for compositions
const COMP_T = 14, COMP_FRAC = 0.4; // a new composition changes 40% of blocks strongly within 1 s
const MERGE = 0.4;                // events closer than this are one beat
const PAUSE = 2.0;                // speech pauses shorter than this are still "speaking"; longer ones are holds
const DRIFT_MARK = /^(light|drift|ambient)\b|\bdrift\b/i;     // marks that describe slow change, not a beat
const COMP_MARK = /\b(cut|camera|composition|transition|scene change)\b/i;

// Thresholds: defaults by orientation, then profile.beats, then the project's review/qa-config.json, then CLI flags.
export function beatRules(ctx) {
  const tall = ctx.profile.height > ctx.profile.width;
  return projectRules(ctx, "beats", tall ? { event: 3, composition: 12 } : { event: 8, composition: 30 }, { event: "beat-event", composition: "beat-comp" });
}

// Speaking spans on the film clock: the project's speech map (audio/speech.json) or words from timings.json placed by spec voice segments.
function speech(ctx) {
  const words = spokenWords(ctx);
  let iv = [];
  const sPath = ctx.project && path.join(ctx.project, "audio", "speech.json");
  if (sPath && fs.existsSync(sPath)) iv = JSON.parse(fs.readFileSync(sPath, "utf8")).intervals || [];
  else iv = words.map((w) => [w.t, w.end]);
  const spans = [];
  for (const [a, b] of [...iv].sort((x, y) => x[0] - y[0])) {
    const l = spans[spans.length - 1];
    if (l && a - l[1] < PAUSE) l[1] = Math.max(l[1], b); else spans.push([a, b]);
  }
  return { spans, words, source: fs.existsSync(sPath || "") ? "audio/speech.json" : words.length ? "script/timings.json" : null };
}

const spoken = (spans, a, b) => spans.reduce((s, [x, y]) => s + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0);

// Frame analysis: onsets of local change (events) and of large change (compositions).
function frameEvents(video) {
  const raw = rawFrames(video, { fps: FPS, w: W });
  const { w, h } = raw;
  // A 5×5 box blur first: a sharp texture drifting by a pixel otherwise lights up every block it crosses; a new element is large enough to survive it.
  const blur = (px) => {
    const tmp = new Float32Array(px.length), out = new Float32Array(px.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -BLUR; k <= BLUR; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += px[y * w + xx]; n++; } } tmp[y * w + x] = s / n; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -BLUR; k <= BLUR; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; n++; } } out[y * w + x] = s / n; }
    return out;
  };
  const frames = raw.frames.map(blur);
  const bw = Math.floor(w / BX), bh = Math.floor(h / BY);
  const blocks = (a, b) => {
    const out = new Float32Array(BX * BY);
    for (let by = 0; by < BY; by++) for (let bx = 0; bx < BX; bx++) {
      let s = 0;
      for (let y = by * bh; y < (by + 1) * bh; y++) for (let x = bx * bw; x < (bx + 1) * bw; x++) s += Math.abs(a[y * w + x] - b[y * w + x]);
      out[by * BX + bx] = s / (bw * bh);
    }
    return out;
  };
  const ev = [], comp = [];
  let evOn = false, compOn = false;
  for (let i = 0; i < frames.length; i++) {
    const t = i / FPS;
    let isEv = false, isComp = false;
    if (i >= EV_LAG) {
      const d = blocks(frames[i], frames[i - EV_LAG]), sorted = [...d].sort((x, y) => x - y), med = sorted[sorted.length >> 1];
      isEv = d.some((v) => v > EV_T && v > EV_REL * med);
    }
    if (i >= COMP_LAG) {
      const d = blocks(frames[i], frames[i - COMP_LAG]);
      isComp = d.filter((v) => v > COMP_T).length / d.length >= COMP_FRAC;
    }
    // Rising edges only: a change that keeps going (a dot travelling) is one beat, not one per frame.
    if (isEv && !evOn) ev.push(t - EV_LAG / FPS / 2);
    if (isComp && !compOn) comp.push(t - COMP_LAG / FPS / 2);
    evOn = isEv; compOn = isComp;
  }
  return { ev, comp, duration: frames.length / FPS };
}

function markEvents(ctx) {
  let list = [];
  const cand = [ctx.args?.events, ctx.video.replace(/\.[^.]+$/, ".marks.json")].filter(Boolean);
  const file = cand.find((f) => fs.existsSync(f));
  if (file) { const j = JSON.parse(fs.readFileSync(file, "utf8")); list = Array.isArray(j) ? j : j.marks || []; }
  else if (ctx.text?.marks) list = ctx.text.marks;
  const norm = list.map((m) => (typeof m === "number" ? { t: m, what: "" } : { t: Number(m.t ?? m.at), what: m.what || "", kind: m.kind }));
  const keep = norm.filter((m) => m.kind !== "drift" && !DRIFT_MARK.test(m.what));
  return { from: file ? path.basename(file) : ctx.text?.marks ? "text map marks" : null, ev: keep.map((m) => m.t), comp: keep.filter((m) => m.kind === "cut" || COMP_MARK.test(m.what)).map((m) => m.t) };
}

const merge = (ts) => { const s = [...ts].sort((a, b) => a - b), out = []; for (const t of s) if (!out.length || t - out[out.length - 1] > MERGE) out.push(t); return out; };

export function checkBeats(ctx) {
  const rules = beatRules(ctx);
  const sp = speech(ctx);
  if (!sp.spans.length) return [result("beats", "WARN", "no speech map or timings: beats are judged only while the voice speaks, so nothing was judged")];
  const fr = frameEvents(ctx.video), mk = markEvents(ctx);
  const textEv = (ctx.text?.runs || []).filter((r) => !/^PLACEHOLDER/.test(r.text)).map((r) => r.start);
  const comps = merge([...fr.comp, ...mk.comp]);
  const events = merge([...fr.ev, ...mk.ev, ...textEv, ...comps]); // a cut is also a new visual event
  const D = ctx.text?.duration || fr.duration;

  // Gaps between consecutive beats, measured in spoken seconds (holds and silence don't count against the picture).
  const gaps = (ts, limit) => {
    const pts = [0, ...ts, D], out = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], s = spoken(sp.spans, a, b);
      if (s > limit) out.push({ a, b, spoken: s, words: sp.words.filter((w) => w.t >= a && w.t < b).map((w) => w.w).join(" ") });
    }
    return out;
  };
  const evGaps = gaps(events, rules.event), compGaps = gaps(comps, rules.composition);
  const line = (g, kind) => `FAIL ${kind} ${fmtT(g.a)}–${fmtT(g.b)} (scene ${sceneAt(ctx.spec, g.a)}): ${g.spoken.toFixed(1)} s spoken, ${(g.b - g.a).toFixed(1)} s on screen — "${g.words.slice(0, 140)}${g.words.length > 140 ? "…" : ""}"`;

  // Full list with every word for Creator, beside the stills.
  const dir = outDir(ctx);
  fs.mkdirSync(dir, { recursive: true });
  const row = (g) => `| ${fmtT(g.a)} | ${fmtT(g.b)} | ${sceneAt(ctx.spec, g.a)} | ${g.spoken.toFixed(1)} | ${g.words.replace(/\|/g, "/")} |`;
  fs.writeFileSync(path.join(dir, "beats.md"), [
    "<!--", `  ${path.relative(ctx.project || ".", path.join(dir, "beats.md"))}`, `  Visual-beat gaps in ${path.basename(ctx.video)} with the words spoken over each, for Creator. Written by studio/qa/beats.mjs.`, "-->", "",
    `# Visual beats · ${path.basename(ctx.video)}`, "",
    `Rules (${ctx.profile.name}): a new visual event within ${rules.event} s of speech, a new composition within ${rules.composition} s of speech. Gaps count spoken seconds only (speech from ${sp.source}; pauses under ${PAUSE} s count as speaking).`, "",
    `Found ${events.length} events (${fr.ev.length} frame spikes, ${mk.ev.length} build marks from ${mk.from || "none"}, ${textEv.length} text appearances) and ${comps.length} compositions.`, "",
    `## Gaps over ${rules.event} s without a new visual event (${evGaps.length})`, "", "| from | to | scene | spoken s | words over it |", "|---|---|---|---|---|", ...evGaps.map(row), "",
    `## Stretches over ${rules.composition} s without a new composition (${compGaps.length})`, "", "| from | to | scene | spoken s | words over it |", "|---|---|---|---|---|", ...compGaps.map(row), "",
    `Events (s): ${events.map((t) => t.toFixed(1)).join(" ")}`, "", `Compositions (s): ${comps.map((t) => t.toFixed(1)).join(" ")}`, "",
  ].join("\n"));

  const longest = (l) => (l.length ? Math.max(...l.map((g) => g.spoken)).toFixed(1) : "0");
  return [
    result("beats-event", evGaps.length ? "FAIL" : "PASS", `${evGaps.length} gaps over ${rules.event} s of speech with no new visual event (longest ${longest(evGaps)} s); ${events.length} events; list in beats.md`, evGaps.map((g) => line(g, "no event"))),
    result("beats-composition", compGaps.length ? "FAIL" : "PASS", `${compGaps.length} stretches over ${rules.composition} s of speech with no new composition (longest ${longest(compGaps)} s); ${comps.length} compositions`, compGaps.map((g) => line(g, "no new composition"))),
  ];
}

export const id = "beats";
export const run = checkBeats;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkBeats(ctx));
}
