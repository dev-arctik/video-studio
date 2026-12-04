#!/usr/bin/env node
// studio/qa/safezone.mjs
// Every resting text box from the build's text map must sit inside the profile's safe zone (pixels from each edge), plus the end-screen corner rule when the profile asks for it.
// Usage: node studio/qa/safezone.mjs <video.mp4> [--profile name] [--text video.text.json]

import { result, cliContext, report, isMain, fmtT, sceneAt, textMapProblem } from "./lib.mjs";

export function checkSafeZone(ctx) {
  const bad = textMapProblem(ctx, "safe-zone");
  if (bad) return [bad];
  const { profile, text } = ctx, s = profile.safe, W = profile.width, H = profile.height;
  const zone = [s.sides, s.top, W - s.sides, H - s.bottom];
  const items = [], seen = new Set();
  for (const r of text.runs) {
    const over = Math.max(zone[0] - r.box[0], zone[1] - r.box[1], r.box[2] - zone[2], r.box[3] - zone[3]);
    if (over <= 0) continue;
    const key = `${r.text}|${r.box.join(",")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const side = ["left", "top", "right", "bottom"][[zone[0] - r.box[0], zone[1] - r.box[1], r.box[2] - zone[2], r.box[3] - zone[3]].indexOf(over)];
    items.push(`FAIL "${r.text.slice(0, 40)}" ${over.toFixed(0)} px past the ${side} line at ${fmtT(r.start)}–${fmtT(r.end)} (scene ${sceneAt(ctx.spec, r.start)})`);
  }
  const out = [result("safe-zone", items.length ? "FAIL" : "PASS", `${text.runs.length} text runs vs zone x ${zone[0]}–${zone[2]}, y ${zone[1]}–${zone[3]}: ${items.length} outside`, items)];

  // "Keep the bottom-right clear in the last N s" (youtube-long end screens).
  const m = /bottom-right clear in the last (\d+)\s*s/i.exec(profile.notes || "");
  if (m) {
    const from = (text.duration || 0) - Number(m[1]);
    const hits = text.runs.filter((r) => r.end > from && r.box[2] > W / 2 && r.box[3] > H / 2);
    out.push(result("end-screen-corner", hits.length ? "WARN" : "PASS", `text in the bottom-right quarter during the last ${m[1]} s: ${hits.length}`, hits.map((r) => `WARN "${r.text.slice(0, 40)}" at ${fmtT(Math.max(r.start, from))}`)));
  }
  return out;
}

export const id = "safezone";
export const run = checkSafeZone;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkSafeZone(ctx));
}
