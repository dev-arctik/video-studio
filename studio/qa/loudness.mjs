#!/usr/bin/env node
// studio/qa/loudness.mjs
// Sound checks against the profile: integrated loudness (EBU R128) and true peak, then sound present at every marked hit (and a real drop at marked silences).
// Marks come from --marks <json>, else the build's text map (`marks`, exact frame times), else the spec's scene `sound[].at` (the director's intent, main cut only).
// Usage: node studio/qa/loudness.mjs <video.mp4> [--profile name] [--marks marks.json]

import fs from "node:fs";
import path from "node:path";
import { ffmpegLog, probe, monoPcm, result, cliContext, report, isMain, fmtT, sceneAt, isMainCut } from "./lib.mjs";
import { onsets, levelDb } from "./onsets.mjs";

const LUFS_PASS = 1.0;     // ±1 LU of the target passes; platforms normalise, but a quiet master loses impact and a loud one gets turned down
const LUFS_WARN = 2.0;
const PRESENT_DB = -45;    // RMS in the 300 ms after a mark: below this there is effectively nothing playing
const SILENCE_DROP = 10;   // a marked silence should sit at least 10 dB under the 400 ms before it
const SYNC_S = 0.04;       // a hit more than 40 ms off its visual event reads as out of sync
const SYNC_WARN = 0.9;     // fraction of exact marks that must have an onset

export function measureLoudness(video) {
  const { log } = ffmpegLog(["-i", video, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const sum = log.slice(log.lastIndexOf("Summary:"));
  const num = (re) => { const m = re.exec(sum); return m ? Number(m[1]) : null; };
  return { I: num(/I:\s+(-?[\d.]+|-inf) LUFS/), LRA: num(/LRA:\s+(-?[\d.]+) LU/), TP: num(/True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS/) };
}

// [{ at, what, exact }] from the best available source.
function loadMarks(ctx) {
  // A mark may say exact:false (a swell or reversed whoosh has no attack to time), which keeps it to a presence check.
  const norm = (list, exact) => list.map((m) => (typeof m === "number" ? { at: m, what: "", exact } : { at: Number(m.at ?? m.t), what: m.what || "", exact: m.exact ?? exact }));
  if (ctx.args?.marks) return { from: path.basename(ctx.args.marks), marks: norm(JSON.parse(fs.readFileSync(ctx.args.marks, "utf8")), true) };
  if (ctx.text?.marks?.length) return { from: path.basename(ctx.text.path), marks: norm(ctx.text.marks, true) };
  if (isMainCut(ctx) && ctx.spec?.scenes) return { from: "spec sound[]", marks: norm(ctx.spec.scenes.flatMap((s) => s.sound || []), false) };
  return { from: null, marks: [] };
}

export function checkLoudness(ctx) {
  const { profile, video } = ctx;
  if (profile.loudness == null) return [result("loudness", "SKIP", "silent profile")];
  const p = probe(video);
  if (!p.audio) return [result("loudness", "FAIL", "no audio track")];

  const out = [];
  const L = measureLoudness(video), tgt = profile.loudness;
  const dI = L.I == null ? Infinity : L.I - tgt.lufs;
  out.push(result("loudness", Math.abs(dI) <= LUFS_PASS ? "PASS" : Math.abs(dI) <= LUFS_WARN ? "WARN" : "FAIL", `${L.I} LUFS integrated (target ${tgt.lufs} ±${LUFS_PASS}), LRA ${L.LRA} LU`));
  out.push(result("true-peak", L.TP != null && L.TP <= tgt.truePeak ? "PASS" : "FAIL", `${L.TP} dBTP (ceiling ${tgt.truePeak})`));

  const { from, marks } = loadMarks(ctx);
  if (!marks.length) { out.push(result("hits", "WARN", "no marks to check (pass --marks or ship a .text.json with marks)")); return out; }
  const { mono, sr } = monoPcm(video);
  const dur = mono.length / sr;
  const on = marks.some((m) => m.exact) ? onsets(mono, sr) : [];
  const items = [];
  let missing = 0, synced = 0, exact = 0, flat = 0;
  for (const m of marks.filter((x) => x.at <= dur + 1e-3)) {
    const where = `${fmtT(m.at)} (scene ${sceneAt(ctx.spec, m.at)})${m.what ? ` "${m.what.slice(0, 50)}"` : ""}`;
    if (/silen/i.test(m.what)) {
      // A marked silence: the moment after should drop well under the moment before.
      const drop = levelDb(mono, sr, m.at - 0.4, m.at) - levelDb(mono, sr, m.at + 0.02, m.at + 0.3);
      if (drop < SILENCE_DROP) { flat++; items.push(`WARN no silence at ${where}: only ${drop.toFixed(1)} dB quieter after the mark`); }
      continue;
    }
    const lv = levelDb(mono, sr, m.at - 0.05, m.at + 0.3);
    if (lv < PRESENT_DB) { missing++; items.push(`FAIL nothing playing at ${where}: ${lv.toFixed(1)} dBFS`); continue; }
    if (m.exact) {
      exact++;
      const near = on.reduce((b, o) => (Math.abs(o - m.at) < Math.abs(b - m.at) ? o : b), Infinity);
      if (Math.abs(near - m.at) <= SYNC_S) synced++;
      else items.push(`WARN no onset within ±${SYNC_S * 1000} ms of ${where}: nearest ${isFinite(near) ? `${((near - m.at) * 1000).toFixed(0)} ms` : "none"}`);
    }
  }
  const syncLow = exact && synced / exact < SYNC_WARN;
  const st = missing ? "FAIL" : flat || syncLow ? "WARN" : "PASS";
  const syncTxt = exact ? `, ${synced}/${exact} exact marks have an onset within ±${SYNC_S * 1000} ms` : " (spec marks are intent only, so sync is not judged)";
  out.push(result("hits", st, `${marks.length} marks from ${from}: ${missing} with nothing playing, ${flat} silences that do not drop${syncTxt}`, items));
  return out;
}

export const id = "loudness";
export const run = checkLoudness;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkLoudness(ctx));
}
