#!/usr/bin/env node
// studio/qa/textmap.mjs
// Writes the text-box contract (<video>.text.json, see README.md) for a work on the default engine (window.__anim), with no change to the work.
// It wraps fillText/strokeText from outside, samples the timeline, groups draws into resting runs, and measures what is behind each box by re-rendering the frame with all text hidden.
// It also wraps drawImage to record, every LAYER_EVERY s, each image layer whose opaque pixels run right up to a side of its box (a cut side) while that side is inside the frame: the layer bounds edges.mjs checks crop edges against.
// Usage: node studio/qa/textmap.mjs <work.html> --profile youtube-long --out drafts/v01/youtube-long.text.json [--step 0.1]

import fs from "node:fs";
import path from "node:path";
import { parseArgs, loadProfile, isMain } from "./lib.mjs";
import { openWork } from "../engine/harness/lib.mjs";

const VISIBLE_ALPHA = 0.5;   // fading text is not meant to be read yet
const MAP_SCALE = 0.5;       // text shrunk by a zoom-out is part of a picture, not a label (same as the engine lint)
const REST_PX = 2, REST_FRAC = 0.04;
const BG_EVERY = 1.0;        // seconds between background measurements of one run
const LAYER_EVERY = 0.5;     // seconds between layer samples (edges.mjs samples frames at 2/s on the same clock)

// Runs in the page before the work's scripts. Records every text draw and can suppress them all (window.__qa.hide) to see the background alone.
function instrument() {
  const Q = (window.__qa = { draws: [], offscreen: 0, hide: false, layersOn: false, layers: [], names: new WeakMap() });
  const P = CanvasRenderingContext2D.prototype;
  // Image layers: the screen box of every axis-aligned drawImage on the main canvas, and the sides of the drawn source whose edge pixels are opaque (a hard cut).
  const HARD = new WeakMap(), scratch = document.createElement("canvas"), sx2 = scratch.getContext("2d", { willReadFrequently: true });
  const hardSides = (im, sx, sy, sw, sh) => {
    const key = [sx, sy, sw, sh].map(Math.round).join(",");
    let per = HARD.get(im);
    if (!per) HARD.set(im, (per = {}));
    if (per[key] !== undefined) return per[key];
    const w = Math.max(1, Math.round(sw)), h = Math.max(1, Math.round(sh));
    scratch.width = w; scratch.height = h;
    sx2.clearRect(0, 0, w, h); sx2.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
    const d = sx2.getImageData(0, 0, w, h).data, A = (x, y) => d[4 * (y * w + x) + 3];
    // Longest run of opaque pixels along one side, as fractions [from, to] of that side; null when under 10% of it.
    const run = (n, at) => { let best = [0, 0], s0 = -1; for (let i = 0; i <= n; i++) { if (i < n && at(i) >= 250) { if (s0 < 0) s0 = i; } else if (s0 >= 0) { if (i - s0 > best[1] - best[0]) best = [s0, i]; s0 = -1; } } return best[1] - best[0] >= 0.1 * n ? [best[0] / n, best[1] / n] : null; };
    return (per[key] = { left: run(h, (i) => A(0, i)), right: run(h, (i) => A(w - 1, i)), top: run(w, (i) => A(i, 0)), bottom: run(w, (i) => A(i, h - 1)) });
  };
  const origDraw = P.drawImage;
  P.drawImage = function (im, ...a) {
    try {
      if (this.canvas !== window.__anim?.canvas) { if (!Q.names.has(this.canvas) && Q.names.has(im)) Q.names.set(this.canvas, Q.names.get(im)); }   // a tinted or cut copy keeps its source's name
      else if (Q.layersOn && !Q.hide) {
        const T = this.getTransform();
        if (Math.abs(T.b) < 1e-6 && Math.abs(T.c) < 1e-6 && im.width && im.height) {
          let [sx, sy, sw, sh] = [0, 0, im.width, im.height], dx, dy, dw, dh;
          if (a.length === 2) [dx, dy, dw, dh] = [a[0], a[1], sw, sh]; else if (a.length === 4) [dx, dy, dw, dh] = a; else [sx, sy, sw, sh, dx, dy, dw, dh] = a;
          const X0 = T.a * dx + T.e, X1 = T.a * (dx + dw) + T.e, Y0 = T.d * dy + T.f, Y1 = T.d * (dy + dh) + T.f;   // source left/top land at X0/Y0 (flipped when T.a or T.d < 0)
          const hs = hardSides(im, sx, sy, sw, sh), W = this.canvas.width, H = this.canvas.height, edges = [];
          const along = (f, a0, a1) => [a0 + f[0] * (a1 - a0), a0 + f[1] * (a1 - a0)].sort((p, q) => p - q);
          const add = (o, pos, f, a0, a1) => { if (!f) return; const [p0, p1] = along(f, a0, a1), lim = o === "v" ? H : W, c0 = Math.max(0, p0), c1 = Math.min(lim, p1); if (pos > 2 && pos < (o === "v" ? W : H) - 2 && c1 - c0 >= 20) edges.push([o, +pos.toFixed(1), +c0.toFixed(1), +c1.toFixed(1)]); };
          add("v", X0, hs.left, Y0, Y1); add("v", X1, hs.right, Y0, Y1); add("h", Y0, hs.top, X0, X1); add("h", Y1, hs.bottom, X0, X1);
          if (edges.length) Q.layers.push({ name: Q.names.get(im) || `${im.width}x${im.height}`, a: +this.globalAlpha.toFixed(2), box: [Math.min(X0, X1), Math.min(Y0, Y1), Math.max(X0, X1), Math.max(Y0, Y1)].map((v) => +v.toFixed(1)), edges });
        }
      }
    } catch (e) { /* instrumentation must never break the work */ }
    return origDraw.apply(this, arguments);
  };
  const alphaOf = (st) => {
    if (typeof st !== "string") return 1;
    const m = st.match(/rgba?\(([^)]*)\)/);
    if (!m) return 1;
    const p = m[1].split(/[\s,/]+/).filter(Boolean);
    return p.length >= 4 ? parseFloat(p[3]) : 1;
  };
  for (const name of ["fillText", "strokeText"]) {
    const orig = P[name];
    P[name] = function (str, x, y, maxWidth) {
      try {
        const s = String(str);
        if (s.trim()) {
          const m = this.measureText(s), T = this.getTransform();
          const sx = maxWidth !== undefined && maxWidth > 0 && m.width > maxWidth ? maxWidth / m.width : 1;
          const pts = [[x - m.actualBoundingBoxLeft * sx, y - m.actualBoundingBoxAscent], [x + m.actualBoundingBoxRight * sx, y - m.actualBoundingBoxAscent],
            [x - m.actualBoundingBoxLeft * sx, y + m.actualBoundingBoxDescent], [x + m.actualBoundingBoxRight * sx, y + m.actualBoundingBoxDescent]]
            .map(([px, py]) => [T.a * px + T.c * py + T.e, T.b * px + T.d * py + T.f]);
          const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
          const style = name === "fillText" ? this.fillStyle : this.strokeStyle;
          const fm = this.font.match(/(\d+(?:\.\d+)?)px/);
          Q.draws.push({
            s, cv: this.canvas, kind: name === "fillText" ? "fill" : "stroke", font: this.font,
            color: typeof style === "string" ? style : null, a: this.globalAlpha * alphaOf(style), k: Math.hypot(T.c, T.d),
            px: fm ? parseFloat(fm[1]) * Math.hypot(T.c, T.d) : null, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
          });
        }
      } catch (e) { /* instrumentation must never break the work */ }
      if (Q.hide) return undefined;
      return orig.apply(this, arguments);
    };
  }
}

// Seek to t and return the visible text draws on the main canvas.
async function drawsAt(page, t) {
  return page.evaluate((t) => {
    const Q = window.__qa, cv = __anim.canvas;
    Q.draws.length = 0;
    Q.hide = false;
    __anim.seek(t);
    Q.offscreen += Q.draws.filter((d) => d.cv !== cv).length;
    return Q.draws.filter((d) => d.cv === cv).map(({ cv: _, ...d }) => d);
  }, t);
}

// Seek to t with layer capture on and return the image layers that show a cut side inside the frame. Names come from the work's image table (KIMG on the default engine) when it has one.
async function layersAt(page, t) {
  return page.evaluate((t) => {
    const Q = window.__qa;
    try { if (typeof KIMG !== "undefined") for (const [k, v] of Object.entries(KIMG)) if (v && !Q.names.has(v)) Q.names.set(v, k); } catch (e) { /* the work may not have one */ }
    Q.layers = []; Q.draws.length = 0; Q.layersOn = true; Q.hide = false;
    __anim.seek(t);
    Q.layersOn = false;
    // kind: "card" when text is drawn inside the layer's box in the same frame (a card, label or plate carrying words); otherwise "image" (a strip, a landscape piece).
    const cv = __anim.canvas, text = Q.draws.filter((d) => d.cv === cv && d.a > 0.05).map((d) => d.box);
    return Q.layers.filter((l) => l.a > 0.05).map((l) => ({ ...l, kind: text.some((b) => b[0] >= l.box[0] - 2 && b[1] >= l.box[1] - 2 && b[2] <= l.box[2] + 2 && b[3] <= l.box[3] + 2) ? "card" : "image" }));
  }, t);
}

// Re-render t with text hidden; for each box return the RGB of the pixels at the 2nd, 50th and 98th luminance percentile.
async function backgroundAt(page, t, boxes) {
  return page.evaluate((t, boxes) => {
    const Q = window.__qa, cv = __anim.canvas;
    Q.hide = true;
    __anim.seek(t);
    Q.hide = false;
    if (!Q.scratch) { Q.scratch = document.createElement("canvas"); Q.sx = Q.scratch.getContext("2d", { willReadFrequently: true }); }
    Q.scratch.width = cv.width; Q.scratch.height = cv.height;
    Q.sx.drawImage(cv, 0, 0);
    const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return boxes.map((b) => {
      const x0 = Math.max(0, Math.floor(b[0])), y0 = Math.max(0, Math.floor(b[1]));
      const x1 = Math.min(cv.width, Math.ceil(b[2])), y1 = Math.min(cv.height, Math.ceil(b[3]));
      if (x1 <= x0 || y1 <= y0) return null;
      const d = Q.sx.getImageData(x0, y0, x1 - x0, y1 - y0).data, px = [];
      for (let i = 0; i < d.length; i += 4) px.push([0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]), d[i], d[i + 1], d[i + 2]]);
      px.sort((p, q) => p[0] - q[0]);
      return [0.02, 0.5, 0.98].map((f) => px[Math.min(px.length - 1, Math.floor(f * px.length))].slice(1));
    });
  }, t, boxes);
}

const area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const sameSpot = (p, q) => {
  const tol = Math.max(REST_PX, REST_FRAC * (q[3] - q[1]));
  return p.every((v, i) => Math.abs(v - q[i]) <= tol);
};
const r1 = (v) => Math.round(v * 10) / 10;

export async function buildTextMap(html, profile, { step = 0.1, videoName = null } = {}) {
  const { browser, page, meta } = await openWork(html, `${profile.width}x${profile.height}`, instrument);
  try {
    const fps = await page.evaluate(() => __anim.fps || 30);
    const D = meta.duration;
    const times = [];
    for (let i = 0; i * step < D - 1e-9; i++) times.push(+(i * step).toFixed(4));
    const W = profile.width, H = profile.height;
    const runs = [], open = [], layers = [];

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const draws = (await drawsAt(page, t)).filter((d) => d.a >= VISIBLE_ALPHA && d.k >= MAP_SCALE && area(d.box) >= 1 && d.box[2] > 0 && d.box[3] > 0 && d.box[0] < W && d.box[1] < H);
      const still = [];
      for (const d of draws) {
        const key = `${d.kind}|${d.s}|${d.font}|${d.color}`;
        const r = open.find((o) => o.key === key && !still.includes(o) && sameSpot(o.last, d.box));
        if (r) {
          r.end = t + step; r.n++; r.last = d.box; r.a = Math.max(r.a, d.a); r.cur = d.a; // a = resting (highest) alpha, cur = this sample's
          r.box = [Math.min(r.box[0], d.box[0]), Math.min(r.box[1], d.box[1]), Math.max(r.box[2], d.box[2]), Math.max(r.box[3], d.box[3])];
          still.push(r);
        } else {
          const nr = { key, text: d.s, kind: d.kind, font: d.font, color: d.color, px: d.px, a: d.a, cur: d.a, start: t, end: t + step, n: 1, last: d.box, box: d.box.slice(), bg: [], bgAt: -Infinity };
          runs.push(nr); still.push(nr);
        }
      }
      open.length = 0;
      open.push(...still);
      // Background under resting fill runs, once they are confirmed (2+ samples) and then every BG_EVERY seconds.
      const need = still.filter((r) => r.kind === "fill" && r.n >= 2 && t - r.bgAt >= BG_EVERY - 1e-9);
      if (need.length) {
        const bgs = await backgroundAt(page, t, need.map((r) => r.last));
        need.forEach((r, i) => { if (bgs[i]) r.bg.push({ t, a: +r.cur.toFixed(3), p: bgs[i] }); r.bgAt = t; });
      }
      if (ti % Math.round(LAYER_EVERY / step) === 0) for (const l of await layersAt(page, t)) layers.push({ t, ...l });
      if (ti % Math.round(10 / step) === 0) process.stderr.write(`\rtextmap ${t.toFixed(0)}/${D.toFixed(0)} s`);
    }
    process.stderr.write("\n");

    const offscreen = await page.evaluate(() => window.__qa.offscreen);
    const fontFaces = await page.evaluate(() => [...document.fonts].map((f) => ({ family: f.family.replace(/^["']|["']$/g, ""), status: f.status })));
    return {
      _about: "Text-box contract for QA (studio/qa/README.md): every resting on-screen text run with its box, font, colour and what is behind it.",
      video: videoName, width: W, height: H, fps, duration: D, step,
      marks: meta.marks || [],
      fontFaces, offscreenTextDraws: offscreen,
      runs: runs.filter((r) => r.n >= 2).map((r) => ({
        text: r.text, kind: r.kind, start: +r.start.toFixed(3), end: +Math.min(D, r.end).toFixed(3), box: r.box.map(r1),
        font: r.font, px: r.px && r1(r.px), color: r.color, alpha: +r.a.toFixed(3), bg: r.bg,
      })),
      layers,
    };
  } finally {
    await browser.close();
  }
}

if (isMain(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2));
  if (!a._[0] || !a.profile || !a.out) { console.error("usage: node studio/qa/textmap.mjs <work.html> --profile <name> --out <video>.text.json [--step 0.1]"); process.exit(2); }
  const map = await buildTextMap(a._[0], loadProfile(a.profile), { step: Number(a.step || 0.1), videoName: path.basename(a.out).replace(/\.text\.json$/, ".mp4") });
  fs.mkdirSync(path.dirname(path.resolve(a.out)), { recursive: true });
  fs.writeFileSync(a.out, JSON.stringify(map, null, 1));
  console.log(`wrote ${a.out}: ${map.runs.length} text runs, ${map.layers.length} layer samples with a cut side in frame, ${map.marks.length} marks${map.offscreenTextDraws ? `, ${map.offscreenTextDraws} offscreen text draws (not mapped)` : ""}`);
}
