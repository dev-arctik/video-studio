// studio/qa/lib.mjs
// Shared plumbing for every QA check: arguments, profiles, spec, ffprobe/ffmpeg helpers, frame grabs, colour maths and the result shape.
// A check returns { id, status: PASS|WARN|FAIL|SKIP, summary, items[] }; run.mjs collects them into review/qa.md.
// No npm dependencies: only node and ffmpeg/ffprobe on PATH (FFMPEG / FFPROBE env vars override).

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const STUDIO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const FFPROBE = process.env.FFPROBE || "ffprobe";

// ---------- arguments ----------
export function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith("--")) {
      const n = argv[i + 1];
      if (n === undefined || n.startsWith("--")) a[k.slice(2)] = true;
      else { a[k.slice(2)] = n; i++; }
    } else a._.push(k);
  }
  return a;
}

// True when the module is the script node was started with (lets each check be both a CLI and an import).
export const isMain = (metaUrl) => process.argv[1] && metaUrl === pathToFileURL(path.resolve(process.argv[1])).href;

// ---------- profiles, spec, project ----------
export function loadProfile(name) {
  const file = path.join(STUDIO, "profiles", `${name}.json`);
  if (!fs.existsSync(file)) throw new Error(`no profile ${name} (looked for ${file})`);
  return { name, ...JSON.parse(fs.readFileSync(file, "utf8")) };
}

// Profile from the file name: drafts are named <profile>.mp4 or <anything>.<profile>.mp4 (see studio/qa/README.md).
export function profileFromName(video) {
  const names = fs.readdirSync(path.join(STUDIO, "profiles")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
  const base = path.basename(video, path.extname(video));
  return names.find((n) => base === n || base.endsWith("." + n)) || null;
}

// The project folder is the nearest parent holding script/spec.json.
export function findProject(from) {
  let d = path.resolve(from);
  while (d !== path.dirname(d)) {
    if (fs.existsSync(path.join(d, "script", "spec.json"))) return d;
    d = path.dirname(d);
  }
  return null;
}

export function loadSpec(specPath) {
  return specPath && fs.existsSync(specPath) ? JSON.parse(fs.readFileSync(specPath, "utf8")) : null;
}

// Companion file written by the build next to each video (the text-box contract): <video>.text.json.
export const textMapPath = (video) => video.replace(/\.[^.]+$/, ".text.json");
export function loadTextMap(video, explicit) {
  const p = explicit || textMapPath(video);
  return fs.existsSync(p) ? { path: p, ...JSON.parse(fs.readFileSync(p, "utf8")) } : null;
}

// Text checks need the build's text map for this exact render; returns a FAIL result when it is missing or stale, else null.
export function textMapProblem(ctx, id) {
  if (!ctx.text) return result(id, "FAIL", `no text map: the build must write ${path.basename(textMapPath(ctx.video))} beside the video (studio/qa/README.md)`);
  const t = ctx.text;
  if (t.width !== ctx.profile.width || t.height !== ctx.profile.height) return result(id, "FAIL", `text map is ${t.width}×${t.height}, video profile is ${ctx.profile.width}×${ctx.profile.height}: it belongs to another render`);
  return null;
}

// ---------- ffmpeg ----------
function run(bin, args, opts = {}) {
  const r = spawnSync(bin, args, { maxBuffer: 1 << 30, ...opts });
  if (r.error) throw new Error(`${bin} not runnable: ${r.error.message}`);
  return r;
}

export function probe(video) {
  const r = run(FFPROBE, ["-v", "error", "-show_streams", "-show_format", "-of", "json", video]);
  if (r.status !== 0) throw new Error(`ffprobe failed on ${video}: ${r.stderr}`);
  const j = JSON.parse(r.stdout.toString());
  const v = j.streams.find((s) => s.codec_type === "video");
  const a = j.streams.find((s) => s.codec_type === "audio");
  const rate = (s) => { const [n, d] = String(s || "0/1").split("/").map(Number); return d ? n / d : 0; };
  return {
    width: v?.width, height: v?.height, fps: rate(v?.avg_frame_rate), rFps: rate(v?.r_frame_rate),
    frames: v?.nb_frames ? Number(v.nb_frames) : null, vDuration: Number(v?.duration ?? j.format.duration),
    duration: Number(j.format.duration), vcodec: v?.codec_name, pixFmt: v?.pix_fmt, range: v?.color_range || "unknown",
    audio: a ? { codec: a.codec_name, rate: Number(a.sample_rate), channels: a.channels, duration: Number(a.duration ?? j.format.duration) } : null,
  };
}

// ffmpeg with stderr returned as text (filters such as ebur128 report there).
export function ffmpegLog(args) {
  const r = run(FFMPEG, ["-hide_banner", "-nostats", ...args]);
  return { status: r.status, log: r.stderr.toString(), out: r.stdout };
}

// Raw frames as RGB24 or GRAY buffers, scaled to width w (height keeps the ratio, even). fps=null keeps every frame.
export function rawFrames(video, { fps = 4, w = 160, gray = true, start = null, dur = null } = {}) {
  const p = probe(video);
  const h = Math.max(2, Math.round((w * p.height) / p.width / 2) * 2);
  const vf = [fps ? `fps=${fps}` : null, `scale=${w}:${h}:flags=area`, `format=${gray ? "gray" : "rgb24"}`].filter(Boolean).join(",");
  const args = ["-v", "error", ...(start != null ? ["-ss", String(start)] : []), "-i", video, ...(dur != null ? ["-t", String(dur)] : []), "-an", "-vf", vf, "-f", "rawvideo", "-"];
  const r = run(FFMPEG, args);
  if (r.status !== 0) throw new Error(`frame decode failed: ${r.stderr}`);
  const size = w * h * (gray ? 1 : 3), n = Math.floor(r.stdout.length / size), frames = [];
  for (let i = 0; i < n; i++) frames.push(r.stdout.subarray(i * size, (i + 1) * size));
  return { frames, w, h, fps };
}

// One full-size RGB frame at time t (accurate seek: -ss after -i is slow on long files, so seek before and trim exactly).
export function frameAt(video, t) {
  const p = probe(video);
  const r = run(FFMPEG, ["-v", "error", "-ss", String(Math.max(0, t)), "-i", video, "-frames:v", "1", "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  if (r.status !== 0 || r.stdout.length < p.width * p.height * 3) throw new Error(`no frame at ${t}s`);
  return { rgb: r.stdout, w: p.width, h: p.height };
}

// Mono float32 PCM of the whole audio track.
export function monoPcm(video, sr = 48000) {
  const r = run(FFMPEG, ["-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", String(sr), "-f", "f32le", "-"]);
  if (r.status !== 0) throw new Error(`audio decode failed: ${r.stderr}`);
  const b = r.stdout;
  return { mono: new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)), sr };
}

// ---------- colour (WCAG 2.x) ----------
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  const r = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(String(hex));
  return r ? [1, 2, 3].map((i) => Number(r[i])) : null;
}
const chan = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]) => 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
export const contrast = (la, lb) => (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);

// ---------- results ----------
export const ORDER = ["FAIL", "WARN", "PASS", "SKIP"];
export const worst = (...s) => s.reduce((a, b) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b), "SKIP");
export const result = (id, status, summary, items = []) => ({ id, status, summary, items });
export const fmtT = (t) => {
  const m = Math.floor(t / 60), s = t - 60 * m;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
};

// Scene id at time t, so evidence lines say where in the film they are.
export function sceneAt(spec, t) {
  const s = spec?.scenes?.find((x) => t >= x.start && t < x.end);
  return s ? s.id : "-";
}

// Print one check's result as a CLI would and set the exit code (1 on FAIL).
export function report(video, profile, results, maxItems = 8) {
  const list = Array.isArray(results) ? results : [results];
  console.log(`\n${path.basename(video)} · ${profile}`);
  for (const r of list) {
    console.log(`  ${r.status.padEnd(4)} ${r.id}: ${r.summary}`);
    for (const it of r.items.slice(0, maxItems)) console.log(`       ${it}`);
    if (r.items.length > maxItems) console.log(`       … ${r.items.length - maxItems} more`);
  }
  if (list.some((r) => r.status === "FAIL")) process.exitCode = 1;
}

// Everything a check needs about one video: its profile, project, spec and text map.
export function makeContext(video, { profile = null, spec = null, text = null, args = {} } = {}) {
  const profileName = profile || profileFromName(video);
  if (!profileName) throw new Error(`${video}: no --profile given and none in the file name`);
  const project = findProject(path.dirname(path.resolve(video)));
  const specPath = spec || (project && path.join(project, "script", "spec.json"));
  return { args, video, profile: loadProfile(profileName), project, spec: loadSpec(specPath), text: loadTextMap(video, text) };
}

// Common CLI context for a single check.
export function cliContext(argv) {
  const a = parseArgs(argv);
  const video = a._[0];
  if (!video || !fs.existsSync(video)) { console.error("usage: node <check>.mjs <video.mp4> [--profile name] [--spec script/spec.json] [--text x.text.json]"); process.exit(2); }
  try { return makeContext(video, { profile: a.profile, spec: a.spec, text: a.text, args: a }); } catch (e) { console.error(e.message); process.exit(2); }
}

// ---------- shared by beats and pauses ----------
// The main cut is <profile>.mp4 and runs on the spec's clock; cut-downs (<name>.<profile>.mp4) run on their own.
export const isMainCut = (ctx) => path.basename(ctx.video, path.extname(ctx.video)) === ctx.profile.name;

// Thresholds: the check's defaults, then profile[key], then the project's review/qa-config.json {key: {<profile>: {...}}}, then CLI flags ({rule: "flag-name"}).
export function projectRules(ctx, key, defaults, flags = {}) {
  let r = { ...defaults, ...(ctx.profile[key] || {}) };
  const cfg = ctx.project && path.join(ctx.project, "review", "qa-config.json");
  if (cfg && fs.existsSync(cfg)) r = { ...r, ...(JSON.parse(fs.readFileSync(cfg, "utf8"))[key]?.[ctx.profile.name] || {}) };
  for (const [rule, flag] of Object.entries(flags)) if (ctx.args?.[flag] != null) r[rule] = Number(ctx.args[flag]);
  return r;
}

// Spoken words on the film clock: script/timings.json words placed by the spec's voice segments (film_at + (t − voice_from)). Words outside every segment are cut from the film and dropped.
export function spokenWords(ctx) {
  const tPath = ctx.project && path.join(ctx.project, "script", "timings.json");
  if (!tPath || !fs.existsSync(tPath) || !ctx.spec?.scenes) return [];
  const segs = ctx.spec.scenes.flatMap((s) => s.voice || []);
  const out = [];
  for (const w of JSON.parse(fs.readFileSync(tPath, "utf8")).words || []) {
    const seg = segs.find((g) => w.start >= g.voice_from - 1e-3 && w.start < g.voice_to);
    if (seg) out.push({ t: seg.film_at + (w.start - seg.voice_from), end: seg.film_at + (Math.min(w.end, seg.voice_to) - seg.voice_from), w: w.punctuated || w.word });
  }
  return out.sort((a, b) => a.t - b.t);
}
