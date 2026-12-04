// studio/qa/fontinfo.mjs
// Minimal TrueType/OpenType reader for the glyph check: family names (name table) and the set of mapped code points (cmap formats 4 and 12).
// Dependency-free on purpose; it reads only what glyphs.mjs needs and ignores everything else in the font.

import fs from "node:fs";
import path from "node:path";

function tables(buf) {
  const n = buf.readUInt16BE(4), t = {};
  for (let i = 0; i < n; i++) {
    const o = 12 + 16 * i;
    t[buf.toString("latin1", o, o + 4)] = { off: buf.readUInt32BE(o + 8), len: buf.readUInt32BE(o + 12) };
  }
  return t;
}

// Family names from nameID 1 (family) and 16 (typographic family), Windows (UTF-16BE) and Mac (Roman) records.
function names(buf, t) {
  if (!t.name) return [];
  const base = t.name.off, count = buf.readUInt16BE(base + 2), strOff = base + buf.readUInt16BE(base + 4), out = new Set();
  for (let i = 0; i < count; i++) {
    const r = base + 6 + 12 * i, platform = buf.readUInt16BE(r), nameId = buf.readUInt16BE(r + 6);
    if (nameId !== 1 && nameId !== 16) continue;
    const len = buf.readUInt16BE(r + 8), off = strOff + buf.readUInt16BE(r + 10), raw = buf.subarray(off, off + len);
    if (platform === 3 || platform === 0) out.add(Buffer.from(raw).swap16().toString("utf16le"));
    else if (platform === 1) out.add(raw.toString("latin1"));
  }
  return [...out];
}

function cmap(buf, t) {
  const cps = new Set();
  if (!t.cmap) return cps;
  const base = t.cmap.off, n = buf.readUInt16BE(base + 2), subs = [];
  for (let i = 0; i < n; i++) {
    const r = base + 4 + 8 * i;
    subs.push({ p: buf.readUInt16BE(r), e: buf.readUInt16BE(r + 2), off: base + buf.readUInt32BE(r + 4) });
  }
  for (const s of subs) {
    const fmt = buf.readUInt16BE(s.off);
    if (fmt === 12) {
      const groups = buf.readUInt32BE(s.off + 12);
      for (let g = 0; g < groups; g++) {
        const o = s.off + 16 + 12 * g, a = buf.readUInt32BE(o), b = buf.readUInt32BE(o + 4), gid = buf.readUInt32BE(o + 8);
        for (let c = a; c <= b; c++) if (gid + (c - a) !== 0) cps.add(c);
      }
    } else if (fmt === 4) {
      const segX2 = buf.readUInt16BE(s.off + 6), ends = s.off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let i = 0; i < segX2 / 2; i++) {
        const end = buf.readUInt16BE(ends + 2 * i), start = buf.readUInt16BE(starts + 2 * i), delta = buf.readInt16BE(deltas + 2 * i), ro = buf.readUInt16BE(ranges + 2 * i);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let gid;
          if (ro === 0) gid = (c + delta) & 0xffff;
          else {
            const gi = ranges + 2 * i + ro + 2 * (c - start);
            gid = buf.readUInt16BE(gi);
            if (gid !== 0) gid = (gid + delta) & 0xffff;
          }
          if (gid !== 0) cps.add(c);
        }
      }
    }
  }
  return cps;
}

const cache = new Map();
export function readFont(file) {
  if (cache.has(file)) return cache.get(file);
  const buf = fs.readFileSync(file);
  const tag = buf.toString("latin1", 0, 4);
  if (tag === "ttcf" || tag === "wOFF" || tag === "wOF2") throw new Error(`${path.basename(file)}: ${tag} not supported, use a plain .ttf/.otf`);
  const t = tables(buf);
  const info = { file, families: names(buf, t), cps: cmap(buf, t) };
  cache.set(file, info);
  return info;
}

// Every .ttf/.otf under the given folders, searched recursively.
export function fontFiles(dirs) {
  const out = [];
  for (const d of dirs) {
    if (!d || !fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) out.push(...fontFiles([p]));
      else if (/\.(ttf|otf)$/i.test(f.name)) out.push(p);
    }
  }
  return out;
}
