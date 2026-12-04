#!/usr/bin/env node
// studio/qa/format.mjs
// Container checks against the profile: resolution, frame rate, exact duration (±1 frame), audio present or absent, pixel format, and the loop seam for looping profiles.
// Usage: node studio/qa/format.mjs <video.mp4> [--profile name] [--duration seconds]

import path from "node:path";
import { probe, rawFrames, result, cliContext, report, isMain } from "./lib.mjs";

// Expected length: an explicit --duration wins, then the build's text map, then the spec runtime (only for the main cut, named <profile>.mp4).
function expectedDuration(ctx) {
  if (ctx.args?.duration) return { d: Number(ctx.args.duration), from: "--duration" };
  if (ctx.text?.duration) return { d: Number(ctx.text.duration), from: path.basename(ctx.text.path) };
  const main = path.basename(ctx.video, path.extname(ctx.video)) === ctx.profile.name;
  if (main && ctx.spec?.runtime?.seconds) return { d: Number(ctx.spec.runtime.seconds), from: "spec runtime" };
  return null;
}

// "≤ 3 min" or "≤ 60 s" in the profile's length guidance is a platform limit worth a warning.
function lengthLimit(profile) {
  const m = /≤\s*([\d.]+)\s*(min|s)\b/.exec(profile.length || "");
  return m ? Number(m[1]) * (m[2] === "min" ? 60 : 1) : null;
}

export function checkFormat(ctx) {
  const { video, profile } = ctx;
  const p = probe(video), out = [];

  const resOk = p.width === profile.width && p.height === profile.height;
  out.push(result("resolution", resOk ? "PASS" : "FAIL", `${p.width}×${p.height} (profile ${profile.width}×${profile.height})`));

  const fpsOk = Math.abs(p.fps - profile.fps) < 0.01;
  const vfr = Math.abs(p.fps - p.rFps) > 0.01;
  out.push(result("frame-rate", fpsOk ? (vfr ? "WARN" : "PASS") : "FAIL", `${p.fps.toFixed(3)} fps (profile ${profile.fps})`, vfr ? [`average ${p.fps.toFixed(3)} vs nominal ${p.rFps.toFixed(3)}: variable frame rate`] : []));

  const exp = expectedDuration(ctx);
  const frames = p.frames ?? Math.round(p.vDuration * p.fps);
  // Judged at the file's own frame rate, so a wrong fps is reported once (above) and not again as a wrong length.
  const fr = p.fps || profile.fps;
  if (exp) {
    const want = Math.round(exp.d * fr), off = frames - want;
    out.push(result("duration", Math.abs(off) <= 1 ? "PASS" : "FAIL", `${frames} frames = ${(frames / fr).toFixed(3)} s; expected ${want} frames = ${exp.d} s (${exp.from}), off by ${off} frame(s)`));
  } else {
    out.push(result("duration", "WARN", `${(frames / fr).toFixed(3)} s; no expected length (pass --duration or ship a .text.json)`));
  }
  const limit = lengthLimit(profile);
  if (limit && p.duration > limit) out.push(result("platform-length", "WARN", `${p.duration.toFixed(1)} s is over the profile's ${limit} s guidance (${profile.length})`));

  // Silent profiles (loudness null) must ship without an audio track; the rest must have one that runs the full length.
  if (profile.loudness == null) {
    out.push(result("audio-track", p.audio ? "FAIL" : "PASS", p.audio ? `has ${p.audio.codec} audio; this profile ships silent (strip it)` : "no audio track, as the profile wants"));
  } else if (!p.audio) {
    out.push(result("audio-track", "FAIL", "no audio track"));
  } else {
    const gap = Math.abs(p.audio.duration - p.vDuration); // AAC priming adds ~20–50 ms, so 0.1 s is the warning line
    out.push(result("audio-track", gap <= 0.1 ? "PASS" : gap <= 0.5 ? "WARN" : "FAIL", `${p.audio.codec} ${p.audio.rate} Hz ×${p.audio.channels}, ${p.audio.duration.toFixed(3)} s vs video ${p.vDuration.toFixed(3)} s`));
  }

  // Full-range ("pc", yuvj420p) files are shown with shifted blacks and whites by players that assume TV range, which also moves measured contrast.
  const full = p.range === "pc" || /^yuvj/.test(p.pixFmt || "");
  const fmtOk = p.pixFmt === "yuv420p" && p.vcodec === "h264" && !full;
  out.push(result("pixel-format", fmtOk ? "PASS" : "WARN", `${p.vcodec} ${p.pixFmt}, ${p.range} range (players expect h264 yuv420p, tv range)`));

  // Looping profiles: the last frame must lead back into the first (mean luma difference on a 160 px copy).
  if (/loop/i.test(`${profile.length} ${profile.notes}`)) {
    const { frames: fr } = rawFrames(video, { fps: null, w: 160 });
    const a = fr[0], b = fr[fr.length - 1];
    let d = 0;
    for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
    d /= a.length;
    out.push(result("loop-seam", d < 2 ? "PASS" : d < 6 ? "WARN" : "FAIL", `first vs last frame differ by ${d.toFixed(2)}/255 mean luma (PASS < 2)`));
  }
  return out;
}

export const id = "format";
export const run = checkFormat;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkFormat(ctx));
}
