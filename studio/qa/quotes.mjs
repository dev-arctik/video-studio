#!/usr/bin/env node
// studio/qa/quotes.mjs
// On-screen quotes must match script/spec.json character for character, read from the build's text map (never OCR).
// Forward: every spec quote (original, transliteration, English, prayer lines) appears exactly during its scene. Reverse: no on-screen line is a near-copy of a quote (a typo, swapped quote mark, dropped diacritic).
// Usage: node studio/qa/quotes.mjs <video.mp4> [--profile name] [--spec script/spec.json] [--text video.text.json] [--anywhere]

import path from "node:path";
import { result, cliContext, report, isMain, fmtT, textMapProblem } from "./lib.mjs";

const PAD = 0.5;           // seconds around a scene where its text may still be on screen
const NEAR = 0.1;          // a line within 10% edits of a quote passage is a near-copy, not unrelated text
const MIN_LINE = 12;       // shorter lines (labels, numbers) are not judged as quote fragments

// Spec " / " marks a line break; on screen it is a new line, so both sides compare as one space.
const norm = (s) => String(s).replace(/\s+\/\s+/g, " ").replace(/\s+/g, " ").trim();
const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/g;

// Strings the spec puts on screen. strict = scripture, prayers and quotes (FAIL); loose = design copy (WARN), citations included.
export function specQuotes(spec) {
  const out = [];
  for (const sc of spec?.scenes || []) {
    for (const it of sc.screen || []) {
      const add = (text, field, strict) => text && out.push({ scene: sc.id, start: sc.start, end: sc.end, field, strict, text: norm(text) });
      if (it.citation) {
        add(it.original?.text, `${it.citation} original`, true);
        add(it.transliteration, `${it.citation} transliteration`, true);
        add(it.english, `${it.citation} English`, true);
        add(it.citation, "citation", false);
      } else if (it.prayer) {
        (it.lines || []).forEach((l, i) => add(l, `${it.prayer} line ${i + 1}`, true));
      } else add(it.text, "screen text", false);
    }
  }
  return out;
}

// What a viewer reads at time T: visible runs grouped into lines (top to bottom), words ordered by direction, pieces closer than a space glued together.
function screenAt(runs, T) {
  const vis = [];
  for (const r of runs) {
    if (!(r.start <= T && T < r.end)) continue;
    if (vis.some((v) => v.text === r.text && v.box.every((b, i) => Math.abs(b - r.box[i]) < 3))) continue; // fill + stroke of one string
    vis.push(r);
  }
  vis.sort((a, b) => a.box[1] - b.box[1]);
  const lines = [];
  for (const r of vis) {
    const cy = (r.box[1] + r.box[3]) / 2, h = r.box[3] - r.box[1];
    const line = lines.find((l) => Math.abs(l.cy - cy) < 0.5 * Math.max(h, l.h));
    if (line) line.runs.push(r); else lines.push({ cy, h, runs: [r] });
  }
  return lines.map((l) => {
    const rtl = (l.runs.map((r) => r.text).join("").match(RTL) || []).length > l.runs.map((r) => r.text).join("").length / 3;
    const rs = l.runs.sort((a, b) => (rtl ? b.box[2] - a.box[2] : a.box[0] - b.box[0]));
    let s = "";
    rs.forEach((r, i) => {
      if (i) {
        const p = rs[i - 1], gap = rtl ? p.box[0] - r.box[2] : r.box[0] - p.box[2];
        s += gap < 0.12 * (r.px || r.box[3] - r.box[1]) ? "" : " ";
      }
      s += r.text;
    });
    return norm(s);
  });
}

// Distinct screens (lists of lines) over a time window, sampled at every run start.
function screens(runs, a, b) {
  const times = [...new Set(runs.filter((r) => r.end > a && r.start < b).map((r) => Math.max(a, r.start)))].sort((x, y) => x - y);
  const out = [];
  for (const T of times) {
    const lines = screenAt(runs, T + 1e-3);
    const joined = lines.join(" ");
    if (joined && (!out.length || out[out.length - 1].joined !== joined)) out.push({ t: T, lines, joined });
  }
  return out;
}

// Best approximate occurrence of pattern p inside text t (Sellers): { d: edit distance, end: index in t after the match }.
function approx(p, t) {
  const m = p.length;
  let prev = new Uint32Array(m + 1).map((_, i) => i), cur = new Uint32Array(m + 1);
  let best = { d: m, end: 0 };
  for (let j = 1; j <= t.length; j++) {
    cur[0] = 0;
    for (let i = 1; i <= m; i++) cur[i] = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (p[i - 1] === t[j - 1] ? 0 : 1));
    if (cur[m] < best.d) best = { d: cur[m], end: j };
    [prev, cur] = [cur, prev];
  }
  return best;
}

// Show where two strings first differ, with the code point, so an invisible difference (’ vs ', NFD) is still readable.
function firstDiff(want, got) {
  const a = [...want], b = [...got];
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const cp = (c) => (c ? `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")} "${c}"` : "nothing");
  return `first difference at character ${i + 1}: spec ${cp(a[i])}, screen ${cp(b[i])} (…${a.slice(Math.max(0, i - 12), i).join("")}⟨here⟩)`;
}

export function checkQuotes(ctx) {
  const bad = textMapProblem(ctx, "quotes");
  if (bad) return [bad];
  if (!ctx.spec) return [result("quotes", "FAIL", "no spec.json found (pass --spec)")];
  const runs = ctx.text.runs;
  // Cut-downs (anything not named <profile>.mp4) run on their own clock, so they are judged without scene windows.
  const anywhere = ctx.args?.anywhere || path.basename(ctx.video, path.extname(ctx.video)) !== ctx.profile.name;
  const quotes = specQuotes(ctx.spec);
  const items = [];
  let fails = 0, warns = 0, found = 0, expected = 0;

  // Forward: each quote, exactly, inside its scene window (main cut only).
  if (!anywhere) {
    for (const q of quotes) {
      expected++;
      const sc = screens(runs, q.start - PAD, q.end + PAD);
      const texts = [...sc.map((s) => s.joined), ...sc.slice(1).map((s, i) => `${sc[i].joined} ${s.joined}`)];
      if (texts.some((t) => t.includes(q.text))) { found++; continue; }
      const where = `scene ${q.scene} (${fmtT(q.start)}–${fmtT(q.end)}), ${q.field}`;
      if (texts.some((t) => t.normalize("NFC").includes(q.text.normalize("NFC")))) {
        warns++; items.push(`WARN ${where}: same text but different Unicode normalisation (NFC vs NFD); copy it from spec.json`);
        continue;
      }
      let best = null;
      for (const t of texts) { const r = approx(q.text, t); if (!best || r.d < best.d) best = { ...r, t }; }
      const st = q.strict ? "FAIL" : "WARN";
      q.strict ? fails++ : warns++;
      if (best && best.d <= Math.max(3, 0.3 * q.text.length)) {
        const got = best.t.slice(Math.max(0, best.end - q.text.length), best.end);
        items.push(`${st} ${where}: on screen with ${best.d} edit(s); ${firstDiff(q.text, got)}`);
      } else items.push(`${st} ${where}: not on screen — "${q.text.slice(0, 60)}${q.text.length > 60 ? "…" : ""}"`);
    }
  }

  // Reverse: every on-screen line that nearly matches part of a strict quote must match it exactly.
  const strict = quotes.filter((q) => q.strict);
  const lines = new Map();
  for (const s of screens(runs, 0, Infinity)) for (const l of s.lines) if ([...l].length >= MIN_LINE && !lines.has(l)) lines.set(l, s.t);
  for (const [line, t] of lines) {
    const cands = anywhere ? strict : strict.filter((q) => t >= q.start - PAD && t <= q.end + PAD);
    if (!cands.length || cands.some((q) => q.text.includes(line))) continue;
    let best = null;
    for (const q of cands) { const r = approx(line, q.text); if (!best || r.d < best.d) best = { ...r, q }; }
    if (best && best.d > 0 && best.d <= Math.ceil(NEAR * line.length)) {
      fails++;
      const want = best.q.text.slice(Math.max(0, best.end - line.length), best.end);
      items.push(`FAIL ${fmtT(t)} line "${line.slice(0, 50)}" is a near-copy of ${best.q.field}; ${firstDiff(want, line)}`);
    }
  }

  const summary = anywhere
    ? `cut-down: ${lines.size} on-screen lines checked against ${strict.length} spec quotes for near-copies`
    : `${found}/${expected} spec strings on screen exactly; ${lines.size} on-screen lines checked for near-copies`;
  items.sort((a, b) => (a[0] === "F" ? 0 : 1) - (b[0] === "F" ? 0 : 1));
  return [result("quotes", fails ? "FAIL" : warns ? "WARN" : "PASS", summary, items)];
}

export const id = "quotes";
export const run = checkQuotes;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkQuotes(ctx));
}
