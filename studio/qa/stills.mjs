#!/usr/bin/env node
// studio/qa/stills.mjs
// Pulls full-size stills at the key moments (first and last frame, each scene's opening and middle, each marked hit) and tiles labelled thumbnails into one contact sheet for a person to look at.
// Cut-downs without spec scenes get evenly spaced stills. Output: <project>/review/qa/<draft>-<video>/ (or <video>-qa/ outside a project).
// Usage: node studio/qa/stills.mjs <video.mp4> [--profile name] [--max 48] [--out dir]

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { probe, result, cliContext, report, isMain, fmtT, sceneAt } from "./lib.mjs";

const FFMPEG = process.env.FFMPEG || "ffmpeg";
const LABEL_FONTS = [process.env.QA_FONT, "/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/Library/Fonts/Arial Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "C:/Windows/Fonts/arialbd.ttf"];

export function outDir(ctx) {
  if (ctx.args?.out) return ctx.args.out;
  const base = path.basename(ctx.video, path.extname(ctx.video));
  if (ctx.project) return path.join(ctx.project, "review", "qa", `${path.basename(path.dirname(path.resolve(ctx.video)))}-${base}`);
  return path.join(path.dirname(ctx.video), `${base}-qa`);
}

// Key moments, deduplicated to one per half second, capped evenly at max.
function moments(ctx, dur, max) {
  const fps = ctx.profile.fps, last = Math.max(0, dur - 1 / fps);
  const ts = [{ t: 0, why: "first frame" }, { t: last, why: "last frame" }];
  const main = path.basename(ctx.video, path.extname(ctx.video)) === ctx.profile.name;
  if (main && ctx.spec?.scenes) {
    for (const s of ctx.spec.scenes) {
      ts.push({ t: Math.min(s.end, s.start + 1), why: `scene ${s.id} opens` }, { t: (s.start + s.end) / 2, why: `scene ${s.id} middle` });
      for (const m of s.sound || []) ts.push({ t: m.at, why: `hit: ${m.what}` });
    }
  } else {
    for (let i = 1; i < max - 1; i++) ts.push({ t: (i * dur) / (max - 1), why: "even spacing" });
  }
  const sorted = ts.filter((x) => x.t >= 0 && x.t <= last).sort((a, b) => a.t - b.t);
  const uniq = [];
  for (const x of sorted) if (!uniq.length || x.t - uniq[uniq.length - 1].t >= 0.5) uniq.push(x); // half a second apart from the last kept still
  if (uniq.length <= max) return uniq;
  return Array.from({ length: max }, (_, i) => uniq[Math.round((i * (uniq.length - 1)) / (max - 1))]);
}

const ff = (args, cwd) => {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { cwd });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
};

export function makeStills(ctx) {
  const max = Number(ctx.args?.max || 48);
  const p = probe(ctx.video), dir = outDir(ctx);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^(still|thumb)-\d+.*\.(jpg|png)$/.test(f)) fs.rmSync(path.join(dir, f)); // a re-run replaces, never mixes, stills
  // Labels need ffmpeg's drawtext (libfreetype); without it the sheet is unlabelled and stills.md maps tile numbers to times.
  const hasDrawtext = spawnSync(FFMPEG, ["-hide_banner", "-filters"]).stdout.toString().includes(" drawtext ");
  const font = hasDrawtext ? LABEL_FONTS.find((f) => f && fs.existsSync(f)) : null;
  if (font) fs.copyFileSync(font, path.join(dir, ".label.ttf")); // relative path keeps drawtext free of drive letters and spaces
  // JPEG stills are full range: -pix_fmt yuvj420p converts tv-range video, which the encoder otherwise refuses.
  const video = path.resolve(ctx.video), list = moments(ctx, p.duration, max), lines = [];
  list.forEach((m, i) => {
    const n = String(i + 1).padStart(3, "0"), still = `still-${n}.jpg`;
    ff(["-ss", m.t.toFixed(3), "-i", video, "-frames:v", "1", "-pix_fmt", "yuvj420p", "-q:v", "2", still], dir);
    // A seek onto the very last frame can decode nothing; keep the last frame of the final 0.3 s instead.
    if (!fs.existsSync(path.join(dir, still))) ff(["-sseof", "-0.3", "-i", video, "-update", "1", "-pix_fmt", "yuvj420p", "-q:v", "2", still], dir);
    const label = `${n}  ${fmtT(m.t)}  ${sceneAt(ctx.spec, m.t)}`.replace(/:/g, "\\:");
    const draw = font ? `,drawtext=fontfile=.label.ttf:text='${label}':x=6:y=6:fontsize=16:fontcolor=yellow:box=1:boxcolor=black@0.65:boxborderw=4` : "";
    ff(["-i", still, "-vf", `scale=${p.width >= p.height ? 384 : 216}:-2${draw}`, `thumb-${n}.png`], dir);
    lines.push(`| ${n} | ${fmtT(m.t)} | ${sceneAt(ctx.spec, m.t)} | ${m.why.replace(/\|/g, "/")} |`);
  });
  const cols = p.width >= p.height ? 6 : 8, rows = Math.ceil(list.length / cols);
  ff(["-framerate", "1", "-i", "thumb-%03d.png", "-vf", `tile=${cols}x${rows}:padding=4:color=gray`, "-frames:v", "1", "contact.png"], dir);
  for (const f of fs.readdirSync(dir)) if (/^thumb-|^\.label\.ttf$/.test(f)) fs.rmSync(path.join(dir, f));
  fs.writeFileSync(path.join(dir, "stills.md"), `<!--\n  ${path.relative(ctx.project || ".", path.join(dir, "stills.md"))}\n  Index of the QA stills for ${path.basename(ctx.video)}: which moment each still-NNN.jpg shows. Written by studio/qa/stills.mjs.\n-->\n\n| # | time | scene | why |\n|---|---|---|---|\n${lines.join("\n")}\n`);
  const note = font ? "" : "; this ffmpeg has no drawtext, so tiles are unlabelled: read them left to right against stills.md";
  return [result("stills", "PASS", `${list.length} stills and contact.png in ${dir} (look at them: this check only makes them)${note}`)];
}

export const id = "stills";
export const run = makeStills;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, makeStills(ctx));
}
