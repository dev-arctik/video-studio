#!/usr/bin/env node
// studio/sound/master.mjs
// Loudness master for every video: use --keep-audio to bring a render's own composed score to -14 LUFS / -1.5 dBTP.
// The cue-list SFX mode (--cues) still works but is retired: bolted-on effects scored ~1.5/5 in the Dec 2026 lab.
// It reads the CC0 SFX library from ./sfx and, in cue mode only, an optional music bed from ./music.
// Usage: node studio/sound/master.mjs <raw.mp4> <out.mp4> --keep-audio [--no-music]

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SFX_DIR = join(HERE, "sfx");
const MUSIC_DIR = join(HERE, "music"); // optional; only used by the retired cue mode
const LIB = JSON.parse(readFileSync(join(SFX_DIR, "library.json"), "utf8"));

// Levels per role, relative to the one big impact (0 dB). Mirrors the coldframe sound-design table so every lane is mixed the same way.
const ROLE_DB = {
  impact: 0, "impact-soft": -4, whoosh: -4, open: -6, close: -6, drop: -6, pop: -5, confirm: -3,
  select: -8, tick: -12, "click-soft": -10, "click-firm": -7, key: -12, "key-enter": -9, "toggle-on": -8, "toggle-off": -8, error: -6,
};
const MUSIC_DB = -16; // bed sits well under the effects before mastering
const TARGET = { I: -14, TP: -1.5, LRA: 11 };

const args = process.argv.slice(2);
const [rawPath, outPath] = args;
const flag = (n) => args.includes(n);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
if (!rawPath || !outPath) {
  console.error("usage: mix.mjs <raw.mp4> <out.mp4> [--cues cues.json] [--keep-audio] [--no-music]");
  process.exit(1);
}

const ff = (a) => execFileSync("ffmpeg", ["-hide_banner", "-v", "error", "-y", ...a], { stdio: ["ignore", "pipe", "pipe"] }).toString();
const probeDuration = (p) => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p]).toString());
const hasAudio = (p) => execFileSync("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", p]).toString().trim().length > 0;

const duration = probeDuration(rawPath);
const inputs = ["-i", rawPath];
const chains = [];
const mixLabels = [];
let n = 1;

// 1) Existing audio from the lane (only when the lane made its own score)
if (flag("--keep-audio") && hasAudio(rawPath)) mixLabels.push("[0:a]");

// 2) SFX from cues. Variants rotate so repeated roles never sound identical (coldframe rule).
const rotation = {};
const cuesPath = opt("--cues");
const cues = cuesPath ? JSON.parse(readFileSync(cuesPath, "utf8")).cues ?? [] : [];
for (const cue of cues) {
  const role = LIB.roles[cue.role];
  if (!role) throw new Error(`unknown SFX role "${cue.role}" — see shared/audio/sfx/library.json`);
  const i = (rotation[cue.role] = (rotation[cue.role] ?? -1) + 1);
  const v = role.variants[i % role.variants.length];
  // Start early by peakMs so the loudest point lands exactly on the cue (whoosh peak on the fastest frame).
  const startMs = Math.max(0, Math.round(cue.at * 1000 - (v.peakMs ?? 0)));
  const db = (ROLE_DB[cue.role] ?? -6) + (cue.gainDb ?? 0);
  inputs.push("-i", join(SFX_DIR, v.file));
  chains.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${db}dB,adelay=${startMs}:all=1[s${n}]`);
  mixLabels.push(`[s${n}]`);
  n++;
}

// 3) Music bed: first audio file in shared/audio/music, looped/trimmed to the video, faded in and out.
const bed = flag("--no-music") || !existsSync(MUSIC_DIR) ? null : readdirSync(MUSIC_DIR).find((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f));
if (bed) {
  inputs.push("-stream_loop", "-1", "-i", join(MUSIC_DIR, bed));
  const fadeOut = Math.max(0, duration - 1.2).toFixed(2);
  chains.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${duration.toFixed(2)},volume=${MUSIC_DB}dB,afade=t=in:d=0.6,afade=t=out:st=${fadeOut}:d=1.2[m]`);
  mixLabels.push("[m]");
}

if (mixLabels.length === 0) {
  ff(["-i", rawPath, "-c:v", "copy", "-an", outPath]);
  console.log(`mix: ${outPath} (silent — no cues, no music, no lane audio)`);
  process.exit(0);
}

// A silent full-length track keeps the mix exactly as long as the video even if the last cue ends early.
chains.push(`anullsrc=r=48000:cl=stereo,atrim=0:${duration.toFixed(3)}[base]`);
const mixGraph = `${chains.join(";")};[base]${mixLabels.join("")}amix=inputs=${mixLabels.length + 1}:normalize=0:duration=first[mix]`;

// Two-pass loudnorm: measure first, then apply linearly so short SFX-heavy clips don't pump.
const ln = `loudnorm=I=${TARGET.I}:TP=${TARGET.TP}:LRA=${TARGET.LRA}`;
const measure = spawnSync("ffmpeg", ["-hide_banner", "-y", ...inputs, "-filter_complex", `${mixGraph};[mix]${ln}:print_format=json[o]`, "-map", "[o]", "-f", "null", "-"], { encoding: "utf8" });
const json = measure.stderr.slice(measure.stderr.lastIndexOf("{"), measure.stderr.lastIndexOf("}") + 1);
if (measure.status !== 0 || !json) throw new Error(`loudness measure failed:\n${measure.stderr.slice(-2000)}`);
const m = JSON.parse(json);
// Static gain to the target, then a peak limiter. loudnorm's linear mode refuses to add gain when one sharp impact
// would pass the ceiling, which left SFX-only mixes at -16 to -20 LUFS — quieter than lanes with their own score,
// so they'd sound weaker in the judge. Oversampled limiting keeps true peak near -1.5 dBTP.
const gainDb = TARGET.I - parseFloat(m.input_i);
const ceiling = Math.pow(10, (TARGET.TP - 0.5) / 20);
const second = `volume=${gainDb.toFixed(2)}dB,aresample=192000,alimiter=limit=${ceiling.toFixed(3)}:attack=1:release=60:level=disabled,aresample=48000`;

ff([...inputs, "-filter_complex", `${mixGraph};[mix]${second}[o]`, "-map", "0:v", "-map", "[o]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", outPath]);
console.log(`mix: ${outPath} — ${cues.length} cues${bed ? `, music "${bed}"` : ", no music bed"}${flag("--keep-audio") ? ", lane audio kept" : ""}; input ${m.input_i} LUFS → ${TARGET.I}`);
