#!/usr/bin/env node
// studio/qa/glyphs.mjs
// Every character of every on-screen text run must exist in the font files the run asks for (no fallback boxes or silent system-font swaps), and those fonts must be loaded from files.
// Fonts are found in studio/brands/*/fonts and the project's build/ and assets/ folders, matched by the family names inside each file; a text map `fonts` entry ({family: file}) overrides.
// Usage: node studio/qa/glyphs.mjs <video.mp4> [--profile name] [--text video.text.json]

import fs from "node:fs";
import path from "node:path";
import { result, cliContext, report, isMain, fmtT, textMapProblem, STUDIO } from "./lib.mjs";
import { readFont, fontFiles } from "./fontinfo.mjs";

const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif", "math", "emoji"]);

// "italic 600 48px/1.2 "Noto Serif", serif" → ["Noto Serif", "serif"]
export function families(font) {
  const m = /\d+(?:\.\d+)?px(?:\/\S+)?\s+(.+)$/.exec(font || "");
  return m ? m[1].split(",").map((f) => f.trim().replace(/^["']|["']$/g, "")).filter(Boolean) : [];
}

// family (lower case) → font info, from every font file the project can use.
function fontIndex(ctx) {
  const dirs = [path.join(STUDIO, "brands")];
  if (ctx.project) dirs.push(path.join(ctx.project, "build"), path.join(ctx.project, "assets"));
  const idx = new Map();
  for (const f of fontFiles(dirs)) {
    try { for (const fam of readFont(f).families) if (!idx.has(fam.toLowerCase())) idx.set(fam.toLowerCase(), readFont(f)); } catch { /* unreadable font files are reported by whoever uses them */ }
  }
  for (const [fam, file] of Object.entries(ctx.text?.fonts || {})) {
    const p = path.isAbsolute(file) ? file : [ctx.project, STUDIO].filter(Boolean).map((b) => path.join(b, file)).find((x) => fs.existsSync(x));
    if (p) idx.set(fam.toLowerCase(), readFont(p));
  }
  return idx;
}

const cpName = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")} "${c}"`;

export function checkGlyphs(ctx) {
  const bad = textMapProblem(ctx, "glyphs");
  if (bad) return [bad];
  const idx = fontIndex(ctx);
  const faces = ctx.text.fontFaces ? new Map(ctx.text.fontFaces.map((f) => [f.family.toLowerCase(), f.status])) : null;
  const items = [], done = new Set();
  let fails = 0, warns = 0, chars = 0;

  for (const r of ctx.text.runs) {
    const key = `${r.font}|${r.text}`;
    if (done.has(key)) continue;
    done.add(key);
    const fams = families(r.font).filter((f) => !GENERIC.has(f.toLowerCase()));
    const where = `"${r.text.slice(0, 30)}" (${r.font}) at ${fmtT(r.start)}`;
    const usable = fams.map((f) => ({ f, info: idx.get(f.toLowerCase()) })).filter((x) => x.info);
    if (!usable.length) { warns++; items.push(`WARN ${where}: none of ${JSON.stringify(fams)} is a brand or project font file, so glyphs cannot be checked`); continue; }
    for (const { f } of usable) {
      const st = faces?.get(f.toLowerCase());
      if (faces && st !== "loaded") { fails++; items.push(`FAIL ${where}: font "${f}" is ${st ? `"${st}"` : "not registered"} in the page; it must load from its file before the first frame`); }
    }
    const missing = new Set();
    for (const c of r.text) {
      if (/[\s\p{Cf}\p{Cc}]/u.test(c)) continue; // spaces, joiners and controls have no glyph of their own
      chars++;
      if (!usable.some(({ info }) => info.cps.has(c.codePointAt(0)))) missing.add(c);
    }
    if (missing.size) { fails++; items.push(`FAIL ${where}: no glyph in ${usable.map((u) => u.f).join(" / ")} for ${[...missing].map(cpName).join(", ")}`); }
  }
  items.sort((a, b) => (a[0] === "F" ? 0 : 1) - (b[0] === "F" ? 0 : 1));
  return [result("glyphs", fails ? "FAIL" : warns ? "WARN" : "PASS", `${done.size} distinct strings, ${chars} characters checked against ${new Set([...idx.values()].map((i) => path.basename(i.file))).size} font files`, items)];
}

export const id = "glyphs";
export const run = checkGlyphs;

if (isMain(import.meta.url)) {
  const ctx = cliContext(process.argv.slice(2));
  report(ctx.video, ctx.profile.name, checkGlyphs(ctx));
}
