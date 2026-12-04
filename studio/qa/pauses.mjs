#!/usr/bin/env node
// studio/qa/pauses.mjs
// No long pauses: gaps between spoken words (timings.json placed on the film clock by the spec's voice segments) and dead audio (momentary loudness under about −50 LUFS).
// Holds the spec marks as designed (scene holds[]) are excused for the length they declare and still listed; dead audio is excused only inside a marked silence (a hold or sound cue that says "silence", such as the hook cut).
// Usage: node studio/qa/pauses.mjs <video.mp4> [--profile name] [--pause-warn 2] [--pause-fail 4] [--dead-s 1] [--dead-lufs -50]

import fs from "node:fs";
import path from "node:path";
import { ffmpegLog, probe, result, cliContext, report, isMain, fmtT, sceneAt, projectRules, spokenWords, isMainCut } from "./lib.mjs";
import { outDir } from "./stills.mjs";

const DEFAULTS = { warn: 2, fail: 4, dead: 1, deadLufs: -50 };
const FLAGS = { warn: "pause-warn", fail: "pause-fail", dead: "dead-s", deadLufs: "dead-lufs" };
const SILENCE = /\bsilence\b/i;   // "silence on the hook cut" yes; "silent reading of the prayer" no (music plays under it)
const SLACK = 0.25;               // s: a designed window may start or end this far from where the edit put it
const CONTEXT = 5;                // words quoted either side of a gap

export const pauseRules = (ctx) => projectRules(ctx, "pauses", DEFAULTS, FLAGS);

// Total length of [a, b] covered by a list of windows (windows may overlap each other).
function covered(a, b, wins) {
  const cut = wins.map(([x, y]) => [Math.max(a, x), Math.min(b, y)]).filter(([x, y]) => y > x).sort((p, q) => p[0] - q[0]);
  let sum = 0, end = a;
  for (const [x, y] of cut) { if (y > end) { sum += y - Math.max(x, end); end = y; } }
  return sum;
}

// Designed holds from the spec, and the windows where silence itself is designed.
function designed(ctx) {
  const scenes = ctx.spec?.scenes || [];
  const holds = scenes.flatMap((s) => (s.holds || []).map((h) => ({ a: h.at, b: h.at + h.seconds, why: h.why || "", scene: s.id })));
  const silences = [
    ...holds.filter((h) => SILENCE.test(h.why)),
    ...scenes.flatMap((s) => (s.sound || []).filter((m) => SILENCE.test(m.what || "")).map((m) => ({ a: m.at, b: m.at + (m.seconds || 1), why: m.what, scene: s.id }))),
  ];
  return { holds, silences };
}

const pad = (list) => list.map((h) => [h.a - SLACK, h.b + SLACK]);

// "…last words ‖ next words…" around time t (or around [a, b]).
function around(words, a, b = a) {
  const before = words.filter((w) => w.end <= a + 1e-3).slice(-CONTEXT).map((w) => w.w).join(" ");
  const after = words.filter((w) => w.t >= b - 1e-3).slice(0, CONTEXT).map((w) => w.w).join(" ");
  return `"${before ? "…" + before : "(start)"}" ‖ "${after ? after + "…" : "(end)"}"`;
}

// Momentary loudness (400 ms window, every 100 ms) from ffmpeg's ebur128 log: [{ t, M }].
export function momentary(video) {
  const { log } = ffmpegLog(["-i", video, "-vn", "-af", "ebur128", "-f", "null", "-"]);
  const out = [];
  for (const m of log.matchAll(/t:\s*([\d.]+)\s+TARGET:.*?M:\s*(-?[\d.]+|-inf|nan)/g)) out.push({ t: Number(m[1]), M: m[2] === "-inf" || m[2] === "nan" ? -Infinity : Number(m[2]) });
  return out;
}

function voiceGaps(ctx, rules, words, D, holds) {
  const gaps = [];
  const pts = [{ end: 0 }, ...words, { t: D }];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1].end, b = pts[i].t, len = b - a;
    const hit = holds.filter((h) => h.b + SLACK > a && h.a - SLACK < b);
    if (len <= rules.warn && !hit.length) continue;
    const rest = len - covered(a, b, pad(hit));   // the part of the gap no designed hold accounts for
    const status = rest > rules.fail ? "FAIL" : rest > rules.warn ? "WARN" : "designed";
    if (status === "designed" && !hit.length) continue;
    gaps.push({ a, b, len, rest, status, hit, edge: i === 1 ? "before the first word" : i === pts.length - 1 ? "after the last word" : "" });
  }
  return gaps;
}

function deadAudio(ctx, rules, silences) {
  const M = momentary(ctx.video).filter((s) => s.t >= 0.4);   // the first windows are only partly filled
  const out = [];
  let start = null;
  M.forEach((s, i) => {
    const dead = s.M < rules.deadLufs;
    if (dead && start === null) start = s.t;
    if ((!dead || i === M.length - 1) && start !== null) {
      const endT = dead ? s.t : M[i - 1].t;
      const a = start - 0.4, b = endT;               // the audio those windows covered
      start = null;
      if (b - a <= rules.dead) return;
      const hit = silences.filter((h) => h.b + SLACK > a && h.a - SLACK < b);
      const rest = b - a - covered(a, b, pad(hit));
      out.push({ a, b, len: b - a, rest, hit, status: rest > rules.dead ? "FAIL" : "designed" });
    }
  });
  return out;
}

export function checkPauses(ctx) {
  const rules = pauseRules(ctx);
  const out = [];
  const { holds, silences } = isMainCut(ctx) ? designed(ctx) : { holds: [], silences: [] };   // spec times mean nothing on a cut-down's own clock
  const words = isMainCut(ctx) ? spokenWords(ctx) : [];
  const D = ctx.text?.duration || probe(ctx.video).duration;
  const where = (g) => `${fmtT(g.a)}–${fmtT(g.b)} (scene ${sceneAt(ctx.spec, g.a)})`;
  const holdNote = (g) => g.hit.map((h) => `${h.why || "hold"} ${(h.b - h.a).toFixed(1)} s`).join(" + ");

  // Voice gaps
  let gaps = [];
  if (!isMainCut(ctx)) out.push(result("voice-gaps", "SKIP", "cut-down: runs on its own clock, so spec voice segments don't place its words"));
  else if (!words.length) out.push(result("voice-gaps", "WARN", "no script/timings.json words inside the spec's voice segments: nothing judged"));
  else {
    gaps = voiceGaps(ctx, rules, words, D, holds);
    const bad = gaps.filter((g) => g.status !== "designed"), ok = gaps.filter((g) => g.status === "designed");
    const line = (g) => g.status === "designed"
      ? `designed ${where(g)}: ${g.len.toFixed(1)} s (${holdNote(g)}) ${around(words, g.a, g.b)}`
      : `${g.status} ${where(g)}: ${g.len.toFixed(1)} s without a word${g.hit.length ? `, ${g.rest.toFixed(1)} s beyond the designed hold (${holdNote(g)})` : ""}${g.edge ? ` (${g.edge})` : ""} ${around(words, g.a, g.b)}`;
    const st = bad.some((g) => g.status === "FAIL") ? "FAIL" : bad.length ? "WARN" : "PASS";
    const longest = bad.length ? Math.max(...bad.map((g) => g.rest)) : 0;
    out.push(result("voice-gaps", st, `${bad.filter((g) => g.status === "FAIL").length} over ${rules.fail} s, ${bad.filter((g) => g.status === "WARN").length} over ${rules.warn} s (longest undesigned ${longest.toFixed(1)} s); ${ok.length} designed holds listed; ${words.length} words`, [...bad.map(line), ...ok.map(line)]));
  }

  // Dead audio
  let dead = [];
  if (ctx.profile.loudness == null) out.push(result("dead-audio", "SKIP", "silent profile"));
  else if (!probe(ctx.video).audio) out.push(result("dead-audio", "FAIL", "no audio track"));
  else {
    dead = deadAudio(ctx, rules, silences);
    const bad = dead.filter((d) => d.status === "FAIL");
    const line = (d) => d.status === "FAIL"
      ? `FAIL ${where(d)}: ${d.len.toFixed(1)} s under ${rules.deadLufs} LUFS momentary${d.hit.length ? ` (${d.rest.toFixed(1)} s beyond the marked silence)` : ""} ${around(words, d.a, d.b)}`
      : `designed ${where(d)}: ${d.len.toFixed(1)} s of marked silence (${holdNote(d)})`;
    out.push(result("dead-audio", bad.length ? "FAIL" : "PASS", `${bad.length} stretch(es) over ${rules.dead} s under ${rules.deadLufs} LUFS momentary; ${dead.length - bad.length} inside a marked silence`, [...bad.map(line), ...dead.filter((d) => d.status !== "FAIL").map(line)]));
  }

  // Full list beside the stills, so nothing is cut off in qa.md.
  if (ctx.project) {
    const dir = outDir(ctx), file = path.join(dir, "pauses.md");
    fs.mkdirSync(dir, { recursive: true });
    const row = (g) => `| ${fmtT(g.a)} | ${fmtT(g.b)} | ${sceneAt(ctx.spec, g.a)} | ${g.len.toFixed(1)} | ${g.status} | ${g.hit.length ? holdNote(g).replace(/\|/g, "/") : g.edge || ""} | ${words.length ? around(words, g.a, g.b).replace(/\|/g, "/") : ""} |`;
    const head = "| from | to | scene | s | status | designed as | words either side |\n|---|---|---|---|---|---|---|";
    fs.writeFileSync(file, [
      "<!--", `  ${path.relative(ctx.project, file)}`, `  Voice gaps and dead audio in ${path.basename(ctx.video)}, with the words either side, for Sound and Creator. Written by studio/qa/pauses.mjs.`, "-->", "",
      `# Pauses · ${path.basename(ctx.video)}`, "",
      `Rules (${ctx.profile.name}): a gap between spoken words WARNs over ${rules.warn} s and FAILs over ${rules.fail} s, counting only the part no designed hold in spec.json accounts for. Audio under ${rules.deadLufs} LUFS momentary for more than ${rules.dead} s FAILs unless a hold or sound cue marks it as silence.`, "",
      `## Voice gaps (${gaps.length})`, "", head, ...gaps.map(row), "",
      `## Dead audio (${dead.length})`, "", head, ...dead.map(row), "",
    ].join("\n"));
  }
  return out;
}

export const id = "pauses";
export const run = checkPauses;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkPauses(ctx));
}
