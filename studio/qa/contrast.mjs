#!/usr/bin/env node
// studio/qa/contrast.mjs
// Text contrast ≥ 4.5:1 (WCAG) against what is actually behind each resting text run, judged on its worst background pixel band.
// Primary source: the text map's `bg` samples (the same frame re-rendered with text hidden). Fallback for maps without `bg`: a ring of pixels just outside the box in the rendered video (approximate, so it can only WARN).
// Usage: node studio/qa/contrast.mjs <video.mp4> [--profile name] [--text video.text.json]

import { result, cliContext, report, isMain, fmtT, sceneAt, textMapProblem, hexToRgb, luminance, contrast, frameAt } from "./lib.mjs";

const MIN = 4.5;

// Text drawn with alpha < 1 shows as a blend over the background (canvas blends in sRGB).
const blend = (fg, bg, a) => fg.map((c, i) => a * c + (1 - a) * bg[i]);

// Worst ratio of a text colour over a set of background colours.
const worstRatio = (fg, a, bgs) => Math.min(...bgs.map((bg) => contrast(luminance(blend(fg, bg, a)), luminance(bg))));

// Ring of pixels 2–8 px outside the box, from the rendered frame; used only when the map has no background samples.
function ringColours(frame, box) {
  const { rgb, w, h } = frame, out = [];
  const [x0, y0, x1, y1] = box.map(Math.round);
  for (let y = Math.max(0, y0 - 8); y < Math.min(h, y1 + 8); y += 2) {
    for (let x = Math.max(0, x0 - 8); x < Math.min(w, x1 + 8); x += 2) {
      const inside = x >= x0 - 2 && x < x1 + 2 && y >= y0 - 2 && y < y1 + 2;
      if (!inside) { const i = 3 * (y * w + x); out.push([rgb[i], rgb[i + 1], rgb[i + 2]]); }
    }
  }
  out.sort((p, q) => luminance(p) - luminance(q));
  return [0.02, 0.5, 0.98].map((f) => out[Math.min(out.length - 1, Math.floor(f * out.length))]).filter(Boolean);
}

export function checkContrast(ctx) {
  const bad = textMapProblem(ctx, "contrast");
  if (bad) return [bad];
  const items = [];
  let fails = 0, warns = 0, judged = 0, lowest = Infinity;
  const frames = new Map();
  for (const r of ctx.text.runs.filter((x) => x.kind !== "stroke")) {
    const fg = hexToRgb(r.color);
    const where = `"${r.text.slice(0, 40)}" at ${fmtT(r.start)} (scene ${sceneAt(ctx.spec, r.start)})`;
    if (!fg) { warns++; items.push(`WARN ${where}: colour is a gradient or pattern (${r.color}), check by eye`); continue; }
    let ratio, at, approx = false;
    if (r.bg?.length) {
      // Each sample stores the 2nd/50th/98th luminance-percentile background pixel; the worst one decides.
      // Judge the text at rest: samples taken mid-fade (alpha under 90% of the run's resting alpha) are not what a viewer reads. Maps from before per-sample alpha fall back to the run's alpha.
      const rest = r.bg.filter((s) => s.a == null || s.a >= 0.9 * (r.alpha ?? 1));
      for (const s of rest.length ? rest : r.bg) {
        const v = worstRatio(fg, s.a ?? r.alpha ?? 1, s.p);
        if (ratio === undefined || v < ratio) { ratio = v; at = s.t; }
      }
    } else {
      approx = true;
      at = (r.start + r.end) / 2;
      const key = at.toFixed(2);
      if (!frames.has(key)) frames.set(key, frameAt(ctx.video, at));
      const ring = ringColours(frames.get(key), r.box);
      if (!ring.length) continue;
      ratio = worstRatio(fg, r.alpha ?? 1, ring);
    }
    judged++;
    lowest = Math.min(lowest, ratio);
    if (ratio < MIN) {
      const st = approx ? "WARN" : "FAIL";
      st === "FAIL" ? fails++ : warns++;
      items.push(`${st} ${ratio.toFixed(2)}:1 ${where}, worst at ${fmtT(at)}${approx ? " (approximate: ring outside the box)" : ""}`);
    }
  }
  items.sort((a, b) => (a[0] === "F" ? 0 : 1) - (b[0] === "F" ? 0 : 1));
  return [result("contrast", fails ? "FAIL" : warns ? "WARN" : "PASS", `${judged} runs judged, lowest ${isFinite(lowest) ? lowest.toFixed(2) : "-"}:1 (min ${MIN}:1), ${fails} below`, items)];
}

export const id = "contrast";
export const run = checkContrast;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkContrast(ctx));
}
