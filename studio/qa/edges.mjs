#!/usr/bin/env node
// studio/qa/edges.mjs
// Hard crop edges: a long, perfectly straight horizontal or vertical edge with a sharp step inside the frame, the tell of a layer cut off by its bounding box (a paper strip with a sliced side or a flat floating bottom).
// With layers[] in the text map (textmap.mjs), only uncut image layers (strips, landscape) can FAIL; cards, the manuscript frame and label plates are designed straight. Without layers, findings are WARN leads, filtered by shape rules (frame border, closed outlines, rectangles, thin objects, text margins).
// Each finding gets a crop still (red box) in review/qa/<draft>-<video>/edges/. Usage: node studio/qa/edges.mjs <video.mp4> [--profile name] [--text map.json] [--edge-px 60] [--edge-step 28] [--start s] [--end s]

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { rawFrames, probe, result, cliContext, report, isMain, fmtT, sceneAt, projectRules } from "./lib.mjs";
import { outDir } from "./stills.mjs";

const FFMPEG = process.env.FFMPEG || "ffmpeg";
const FPS = 2;            // samples per second; a crop edge sits for seconds, a wipe passes in one sample
const AW = 960;           // analysis width (half of 1080p): area-scaled, so a hard edge stays a 1–2 px step
const CHUNK = 20;         // seconds decoded at a time, to keep memory flat on long films
const BORDER = 4;         // analysis px: edges this close to the frame border are the border
const GAP = 1;            // analysis px of break allowed inside one straight run
const CORNER = 24;        // analysis px: a perpendicular edge ending this close counts as a corner (rounded card corners included)
const PAIR = 40;          // analysis px: a parallel edge this close, overlapping by half, makes a thin object (cane, leg, label)
const TIE = 0.85;         // a hard edge blended over two rows has two near-equal steps: both count, or the run would break wherever the strongest one flips
const CURVE = 2.5;        // runs shorter than this × the minimum may be a curve's flat top; longer ones on a single pixel row are straight by any eye (a hill would need a radius of thousands of px)
const DRIFT = 0.35;       // analysis px the fitted edge may slope over its whole length: a bounding-box cut is axis-aligned to the pixel, a painted outline is not
const WOBBLE = 0.4;       // analysis px any point may stray from that line
const CARD_M = 4;         // text sizes of margin around text that belong to its card or frame
const SITE_T = 1.5;       // s: findings this close in time…
const SITE_PX = 150;      // …and place (video px) are one site
const PERSIST = 2;        // consecutive samples a segment must hold its place for, so a moving transition doesn't count
const DEFAULTS = { px: 60, step: 28, allow: "card|plate|frame|label|manuscript|border|panel|scroll" };   // allow: layer names whose straight sides are designed   // full-res px of straight edge; colour step (0..255, largest RGB channel) across it

export const edgeRules = (ctx) => projectRules(ctx, "edges", DEFAULTS, { px: "edge-px", step: "edge-step" });

// Straight runs in one RGB frame: [{ o: "v"|"h", at, a, b }] in analysis px (at = column for vertical edges, row for horizontal).
// A pixel is on an edge when the step across 3 px is above `step` and is the strongest within ±2 px, so a soft gradient or a blurred curve doesn't qualify.
export function segments(px, w, h, step, minLen) {
  const out = [];
  const diff = (i, j) => Math.max(Math.abs(px[i] - px[j]), Math.abs(px[i + 1] - px[j + 1]), Math.abs(px[i + 2] - px[j + 2]));
  // Step map for one orientation: s[y*w+x] = colour step centred between x and x+1 (vertical) or y and y+1 (horizontal).
  const stepMap = (vert) => {
    const s = new Uint8Array(w * h);
    for (let y = 1; y < h - 2; y++) for (let x = 1; x < w - 2; x++) {
      const i = 3 * (y * w + x);
      s[y * w + x] = vert ? diff(i - 3, i + 6) : diff(i - 3 * w, i + 6 * w);
    }
    return s;
  };
  for (const vert of [true, false]) {
    const s = stepMap(vert);
    const len = vert ? w : h, along = vert ? h : w;
    const S = (at, k) => (vert ? (k >= 0 && k < h ? s[k * w + at] : 0) : (k >= 0 && k < w ? s[at * w + k] : 0));
    // A gentle curve (a hill crest) sits on one row for a while and then carries on one or two rows over; a cut edge stops or turns a corner.
    const carriesOn = (at, from, dir) => {
      if (from + dir * 8 < 0 || from + dir * 8 >= along) return true;   // runs into the frame border: can't tell, treat like a curve end
      let hits = 0;
      for (let d = 3; d <= 8; d++) { const k = from + dir * d; if ([-2, -1, 1, 2].some((o) => at + o >= 0 && at + o < len && S(at + o, k) >= step * 0.6)) hits++; }
      return hits >= 4;
    };
    // Sub-pixel edge position along the run (centroid of the step across ±2 rows), fitted with a line: a bounding-box cut is exactly axis-aligned, a painted cane or a drawn hill drifts or wobbles.
    const straightness = (at, a, b) => {
      const ps = [];
      for (let k = a; k <= b; k++) {
        let peak = 0, sw = 0, so = 0;
        for (let o = -2; o <= 2; o++) peak = Math.max(peak, S(at + o, k));
        for (let o = -2; o <= 2; o++) { const wt = Math.max(0, S(at + o, k) - 0.5 * peak); sw += wt; so += wt * o; }
        ps.push(at + (sw ? so / sw : 0));
      }
      const n = ps.length, mk = (n - 1) / 2, mean = ps.reduce((x, y) => x + y, 0) / n;
      let num = 0, den = 0;
      ps.forEach((v, i) => { num += (i - mk) * (v - mean); den += (i - mk) ** 2; });
      const slope = den ? num / den : 0;
      return { mean, drift: Math.abs(slope) * (n - 1), wobble: Math.max(...ps.map((v, i) => Math.abs(v - mean - slope * (i - mk)))) };
    };
    const mine = out.length;
    for (let at = BORDER; at < len - BORDER; at++) {
      let start = -1, last = -1;
      const flush = (end) => {
        if (start >= 0 && end - start + 1 >= minLen && !(end - start + 1 < CURVE * minLen && carriesOn(at, start, -1) && carriesOn(at, end, 1))) {
          const fit = straightness(at, start, end);
          if (fit.drift <= DRIFT && fit.wobble <= WOBBLE) out.push({ o: vert ? "v" : "h", at, p: fit.mean, a: start, b: end });
        }
        start = -1;
      };
      for (let k = 1; k < along - 2; k++) {
        const x = vert ? at : k, y = vert ? k : at, v = s[y * w + x];
        let on = v >= step;
        if (on) for (let d = -2; d <= 2 && on; d++) { if (!d) continue; const xx = vert ? x + d : x, yy = vert ? y : y + d; if (xx >= 0 && yy >= 0 && xx < w && yy < h && s[yy * w + xx] * TIE > v) on = false; }
        if (on) { if (start < 0) start = k; last = k; }
        else if (start >= 0 && k - last > GAP) flush(last);
      }
      flush(last);
    }
    // One edge blended over two rows shows up as two runs side by side: keep the longest.
    const list = out.splice(mine).sort((x, y) => (y.b - y.a) - (x.b - x.a));
    for (const q of list) if (!out.some((r) => r.o === q.o && Math.abs(r.p - q.p) <= 2 && Math.min(r.b, q.b) > Math.max(r.a, q.a))) out.push(q);
  }
  return out;
}

// A designed shape, not a crop: a closed outline (a corner or the frame border at both ends, as a card's or a split line's side has), a rectangle (a parallel side of the same extent), or a thin object (a cane, a leg: a parallel edge close by).
// A cropped layer has one straight side and organic content everywhere else, so none of these hold for it.
export function closed(seg, all, w, h) {
  const size = seg.o === "v" ? h : w;
  const endOk = (p) => {
    if (p <= BORDER + 1 || p >= size - BORDER - 2) return true;
    return all.some((q) => q.o !== seg.o && Math.abs(q.p - p) <= CORNER && seg.p >= q.a - CORNER && seg.p <= q.b + CORNER);
  };
  if (endOk(seg.a) && endOk(seg.b)) return true;
  return all.some((q) => {
    if (q === seg || q.o !== seg.o || Math.abs(q.p - seg.p) < 3) return false;
    const rect = Math.abs(q.a - seg.a) <= CORNER && Math.abs(q.b - seg.b) <= CORNER;
    const overlap = Math.min(q.b, seg.b) - Math.max(q.a, seg.a);
    return rect || (Math.abs(q.p - seg.p) <= PAIR && overlap >= 0.5 * Math.min(q.b - q.a, seg.b - seg.a));
  });
}

// Allowed regions on the full-res frame at time t: the margin around text boxes from the text map.
// Text sits on a card, label or framed plate whose edges are straight by design, so the margin around each text box (CARD_M × the text size) is allowed too.
function allowedBoxes(ctx, t) {
  const boxes = [];
  for (const r of ctx.text?.runs || []) if (t >= r.start - 0.5 && t <= r.end + 0.5) { const m = Math.max(24, CARD_M * (r.px || 12)); boxes.push([r.box[0] - m, r.box[1] - m, r.box[2] + m, r.box[3] + m]); }
  return boxes;
}

const inside = (seg, box) => {
  const [x0, y0, x1, y1] = box;
  return seg.o === "v" ? seg.x >= x0 && seg.x <= x1 && seg.y0 >= y0 && seg.y1 <= y1 : seg.y >= y0 && seg.y <= y1 && seg.x0 >= x0 && seg.x1 <= x1;
};

// Layer mode (the map has layers[], written by textmap.mjs): a segment counts only when it lies on a cut side of an image layer drawn at that moment, and the layer's name goes in the report.
// Only uncut image layers (strips, landscape pieces) can fail: a layer textmap tagged kind "card" (text drawn inside it), one whose box holds a text run, or one whose name matches rules.allow (cards, the manuscript frame, label plates) is designed straight. Returns the layer name, or null.
const LAYER_POS = 4;      // video px between a layer's cut side and the edge seen in the frame
function layerFor(ctx, t, seg, allow) {
  const runs = (ctx.text.runs || []).filter((r) => t >= r.start && t <= r.end);
  for (const L of ctx.text.layers) {
    if (Math.abs(L.t - t) > 0.5 / FPS) continue;
    if ((L.kind && L.kind !== "image") || allow.test(L.name || "")) continue;
    if (runs.some((r) => r.box[0] >= L.box[0] - 2 && r.box[1] >= L.box[1] - 2 && r.box[2] <= L.box[2] + 2 && r.box[3] <= L.box[3] + 2)) continue;
    for (const [o, pos, from, to] of L.edges) if (o === seg.o && Math.abs(pos - seg.pos) <= LAYER_POS && Math.min(to, seg.to) - Math.max(from, seg.from) >= 0.5 * (seg.to - seg.from)) return L.name;
  }
  return null;
}

// One red-boxed crop around a finding, full resolution.
function cropStill(ctx, f, file) {
  const p = probe(ctx.video), m = 140;
  const [x0, y0, x1, y1] = f.region ? [f.region[0] - 2, f.region[1] - 2, f.region[2] + 2, f.region[3] + 2] : f.o === "v" ? [f.pos - 2, f.from, f.pos + 2, f.to] : [f.from, f.pos - 2, f.to, f.pos + 2];
  const cx = Math.max(0, Math.round(x0 - m)), cy = Math.max(0, Math.round(y0 - m));
  const cw = Math.min(p.width - cx, Math.round(x1 - x0 + 2 * m)), ch = Math.min(p.height - cy, Math.round(y1 - y0 + 2 * m));
  const vf = `drawbox=x=${Math.round(x0 - 6)}:y=${Math.round(y0 - 6)}:w=${Math.round(x1 - x0 + 12)}:h=${Math.round(y1 - y0 + 12)}:color=red@0.9:t=3,crop=${cw}:${ch}:${cx}:${cy}`;
  spawnSync(FFMPEG, ["-v", "error", "-y", "-ss", String(f.t), "-i", ctx.video, "-frames:v", "1", "-vf", vf, file]);
  return fs.existsSync(file);
}

export function checkEdges(ctx) {
  const rules = edgeRules(ctx);
  const p = probe(ctx.video), k = p.width / AW;               // analysis px → video px
  const minLen = Math.ceil(rules.px / k);
  const D = Math.min(p.vDuration || p.duration, Number(ctx.args?.end ?? Infinity)), T0 = Number(ctx.args?.start ?? 0);

  const layerMode = Array.isArray(ctx.text?.layers), allowRe = new RegExp(rules.allow || "^$", "i");
  const verdict = layerMode ? "FAIL" : "WARN";   // without layer bounds a straight edge can't be tied to a cut layer, so it is a lead for a look, not a failure

  // Pass 1: candidate segments per sample, minus the allowed ones.
  const samples = [];
  for (let c = T0; c < D; c += CHUNK) {
    const { frames, w, h } = rawFrames(ctx.video, { fps: FPS, w: AW, gray: false, start: c, dur: Math.min(CHUNK, D - c) });
    frames.forEach((px, i) => {
      const t = c + i / FPS, segs = segments(px, w, h, rules.step, minLen);
      const allow = allowedBoxes(ctx, t);
      // With layer bounds the cut side itself is the evidence; without them, shape rules stand in for it.
      const keep = (layerMode ? segs : segs.filter((s) => !closed(s, segs, w, h))).map((s) => {
        const pos = (s.p + 1) * k, from = s.a * k, to = (s.b + 1) * k;   // the step sits between at+1 and at+2 of the 3 px span
        return { o: s.o, pos, from, to, ...(s.o === "v" ? { x: pos, y0: from, y1: to } : { y: pos, x0: from, x1: to }) };
      }).filter((s) => !allow.some((b) => inside(s, b)));
      if (layerMode) for (let j = keep.length - 1; j >= 0; j--) { const name = layerFor(ctx, t, keep[j], allowRe); if (name) keep[j].layer = name; else keep.splice(j, 1); }
      samples.push({ t, segs: keep });
    });
  }

  // Pass 2: a segment that holds its place across PERSIST samples is a finding; consecutive samples extend it.
  const same = (a, b) => a.o === b.o && Math.abs(a.pos - b.pos) <= 2 * k && Math.min(a.to, b.to) - Math.max(a.from, b.from) >= 0.5 * Math.min(a.to - a.from, b.to - b.from);
  let open = [];
  const found = [];
  const close = (list) => { for (const f of list) if (f.n >= PERSIST) found.push(f); };
  for (const s of samples) {
    const live = open.filter((o) => o.lastT >= s.t - 1.01 / FPS);   // only tracks seen in the previous sample can continue
    close(open.filter((o) => !live.includes(o)));
    open = live;
    for (const seg of s.segs) {
      const f = open.find((o) => o.lastT < s.t && same(o, seg));
      if (f) { f.lastT = s.t; f.n++; if (seg.to - seg.from > f.to - f.from) Object.assign(f, { from: seg.from, to: seg.to, pos: seg.pos, t: s.t }); }
      else open.push({ ...seg, t: s.t, firstT: s.t, lastT: s.t, n: 1 });
    }
  }
  close(open);
  found.sort((a, b) => a.firstT - b.firstT);

  // Pass 3: tracks close in time and place are one site (a strip's cut side and its flat bottom, or one edge broken up by the camera's sway).
  const sites = [];
  const box = (f) => (f.o === "v" ? [f.pos, f.from, f.pos, f.to] : [f.from, f.pos, f.to, f.pos]);
  for (const f of found) {
    const b = box(f);
    const s = sites.find((x) => f.firstT <= x.lastT + SITE_T && b[0] <= x.box[2] + SITE_PX && b[2] >= x.box[0] - SITE_PX && b[1] <= x.box[3] + SITE_PX && b[3] >= x.box[1] - SITE_PX);
    if (s) { s.tracks.push(f); s.lastT = Math.max(s.lastT, f.lastT); s.box = [Math.min(s.box[0], b[0]), Math.min(s.box[1], b[1]), Math.max(s.box[2], b[2]), Math.max(s.box[3], b[3])]; }
    else sites.push({ firstT: f.firstT, lastT: f.lastT, box: b, tracks: [f] });
  }

  // Crops and report: one item per site, the crop taken where its longest edge was seen.
  const dir = path.join(outDir(ctx), "edges");
  fs.rmSync(dir, { recursive: true, force: true });
  if (sites.length) fs.mkdirSync(dir, { recursive: true });
  const desc = (f) => (f.o === "v" ? `vertical x=${Math.round(f.pos)} y ${Math.round(f.from)}–${Math.round(f.to)}` : `horizontal y=${Math.round(f.pos)} x ${Math.round(f.from)}–${Math.round(f.to)}`);
  const items = sites.map((s, i) => {
    const best = s.tracks.reduce((x, y) => (y.to - y.from > x.to - x.from ? y : x));
    const file = path.join(dir, `edge-${String(i + 1).padStart(2, "0")}-${fmtT(best.t).replace(/:/g, "m")}.png`);
    const ok = cropStill(ctx, { ...best, region: s.box }, file);
    const edges = [...new Map(s.tracks.map((f) => [`${f.o}${Math.round(f.pos / 8)}`, f])).values()].sort((x, y) => (y.to - y.from) - (x.to - x.from)).slice(0, 3);
    const layer = [...new Set(s.tracks.map((f) => f.layer).filter(Boolean))].join(", ");
    return `${verdict} ${fmtT(s.firstT)}–${fmtT(s.lastT + 1 / FPS)} (scene ${sceneAt(ctx.spec, s.firstT)}): ${edges.map(desc).join("; ")}${layer ? `, layer ${layer}` : ""}${ok ? ` — ${path.relative(ctx.project || ".", file)}` : ""}`;
  });
  const src = layerMode ? "edges seen in the frame on a cut side of a build layer" : "frame analysis only (no layers[] in the map: run textmap.mjs for layer bounds); check each crop";
  return [result("edges", sites.length ? verdict : "PASS", `${sites.length} place(s) with a hard straight edge of ${rules.px}+ px (step ${rules.step}+) inside the frame, held ${PERSIST}+ samples at ${FPS}/s; ${src}`, items)];
}

export const id = "edges";
export const run = checkEdges;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkEdges(ctx));
}
