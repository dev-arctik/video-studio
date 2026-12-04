#!/usr/bin/env node
// studio/review/serve.mjs
// Review server for one project (WORKFLOW step 8): serves the review page, the project's drafts (with HTTP Range so long videos seek), its QA results, and saves scores and notes to the project's review/ folder.
// The page's lists come from the project on disk (GET /api/project), never from hardcoded lanes. Scores go to review/scores.json and are mirrored as readable review/notes.md.
// Usage: node studio/review/serve.mjs projects/<client>/<project> [port]   → http://localhost:4180/

import { createServer } from "node:http";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = resolve(fileURLToPath(new URL(".", import.meta.url)));
const STUDIO = resolve(HERE, "..");
const PROJECT = process.argv[2] ? resolve(process.argv[2]) : null;
const PORT = Number(process.argv[3] || 4180);
const HOST = "127.0.0.1";
const LOCAL_NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const TYPES = { ".html": "text/html; charset=utf-8", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".md": "text/plain; charset=utf-8", ".wav": "audio/wav", ".mp3": "audio/mpeg" };

if (!PROJECT || !existsSync(join(PROJECT, "drafts"))) {
  console.error("usage: node studio/review/serve.mjs projects/<client>/<YYYY-MM-DD-slug> [port]   (the folder must have drafts/)");
  process.exit(2);
}
const SCORES = join(PROJECT, "review", "scores.json");
const NOTES = join(PROJECT, "review", "notes.md");

// Only this machine may talk to the server: a Host check blocks DNS-rebinding pages, and an Origin check stops other sites from overwriting scores.
const isLocalHost = (h) => LOCAL_NAMES.has(String(h || "").replace(/:\d+$/, ""));
const isLocalOrigin = (o) => {
  if (!o) return true; // same-origin fetches from older browsers and curl send no Origin
  try { return LOCAL_NAMES.has(new URL(o).hostname); } catch { return false; }
};

const profiles = () => readdirSync(join(STUDIO, "profiles")).filter((f) => f.endsWith(".json")).map((f) => ({ name: f.slice(0, -5), ...JSON.parse(readFileSync(join(STUDIO, "profiles", f), "utf8")) }));
const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fallback; } };

// Latest QA round per draft from review/qa/<draft>-round<N>.json (written by studio/qa/run.mjs).
function qaRounds() {
  const dir = join(PROJECT, "review", "qa"), out = {};
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    const m = /^(.+)-round(\d+)\.json$/.exec(f);
    if (!m || (out[m[1]] && out[m[1]].round > Number(m[2]))) continue;
    const j = readJson(join(dir, f), null);
    if (j) out[m[1]] = { round: Number(m[2]), results: j.results.map((r) => ({ video: basename(r.video), status: r.status, checks: r.checks.map((c) => ({ id: c.id, status: c.status, summary: c.summary })) })) };
  }
  return out;
}

// What the page shows: every video in drafts/<vNN>/, grouped by its name across drafts so versions sit side by side.
function manifest() {
  const profs = profiles();
  const qa = qaRounds();
  const drafts = readdirSync(join(PROJECT, "drafts"), { withFileTypes: true }).filter((d) => d.isDirectory() && /^v\d+/.test(d.name)).map((d) => d.name).sort();
  const videos = [];
  for (const d of drafts) {
    for (const f of readdirSync(join(PROJECT, "drafts", d)).filter((x) => /\.(mp4|mov|webm)$/i.test(x)).sort()) {
      const base = f.replace(/\.[^.]+$/, "");
      const p = profs.find((x) => base === x.name || base.endsWith("." + x.name));
      const qaRes = qa[d]?.results.find((r) => r.video === f);
      const sheet = `review/qa/${d}-${base}/contact.png`;
      videos.push({
        draft: d, file: f, name: base, src: `/p/drafts/${d}/${encodeURIComponent(f)}`,
        profile: p?.name || null, width: p?.width || 1920, height: p?.height || 1080,
        qa: qaRes ? { round: qa[d].round, status: qaRes.status, checks: qaRes.checks } : null,
        sheet: existsSync(join(PROJECT, sheet)) ? `/p/${sheet}` : null,
      });
    }
  }
  const brief = existsSync(join(PROJECT, "brief.md")) ? (/^#\s+(.+)$/m.exec(readFileSync(join(PROJECT, "brief.md"), "utf8")) || [])[1] : null;
  return { project: basename(PROJECT), title: brief || basename(PROJECT), drafts, videos, hasQa: existsSync(join(PROJECT, "review", "qa.md")) };
}

// review/notes.md mirrors scores.json so a person (or the Orchestrator) can read the review without the page.
function writeNotes(data) {
  const s = data.scores || {};
  const fmt = (v) => (v == null ? "–" : v);
  const rows = Object.entries(s).sort(([a], [b]) => a.localeCompare(b));
  const md = [
    "<!--", "  review/notes.md", "  Review notes and scores for this project (WORKFLOW step 8), mirrored from review/scores.json by studio/review/serve.mjs on every save.", "  Edit them in the review page; hand edits here are overwritten.", "-->", "",
    `# Review notes · ${basename(PROJECT)}`, "", `Saved ${data.savedAt || new Date().toISOString()}.`, "",
    "| draft / video | look | motion | sound | overall | approved |", "|---|---|---|---|---|---|",
    ...rows.map(([k, v]) => `| ${k} | ${fmt(v.look)} | ${fmt(v.motion)} | ${fmt(v.sound)} | ${fmt(v.overall)} | ${v.approved ? "✅ yes" : "no"} |`), "",
    ...rows.filter(([, v]) => v.note && v.note.trim()).flatMap(([k, v]) => [`## ${k}`, "", v.note.trim(), ""]),
  ].join("\n");
  writeFileSync(NOTES, md);
}

function saveScores(req, res) {
  let body = "";
  req.on("data", (c) => {
    body += c;
    if (body.length > 1_000_000) req.destroy(); // scores are a few KB; refuse anything huge
  });
  req.on("end", () => {
    try {
      const data = JSON.parse(body);
      if (!data || typeof data.scores !== "object" || Array.isArray(data.scores)) throw new Error("missing scores");
      writeFileSync(SCORES, JSON.stringify(data, null, 2));
      writeNotes(data);
      res.writeHead(204).end();
    } catch (e) {
      res.writeHead(400).end(String(e.message));
    }
  });
}

// Static file with Range support; root must contain the file (blocks ../ traversal).
function sendFile(req, res, root, rel) {
  const file = normalize(join(root, rel));
  if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
  if (/(^|[\\/])\.env/.test(rel)) return res.writeHead(403).end(); // never serve secrets, even from inside the project
  let st;
  try { st = statSync(file); } catch { return res.writeHead(404).end("not found"); }
  if (!st.isFile()) return res.writeHead(404).end("not found");
  const headers = { "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
  if (m) {
    const start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
    if (start >= st.size || start > end) return res.writeHead(416, { "Content-Range": `bytes */${st.size}` }).end();
    res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": end - start + 1 });
    if (req.method === "HEAD") return res.end();
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, "Content-Length": st.size });
  if (req.method === "HEAD") return res.end();
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  if (!isLocalHost(req.headers.host)) return res.writeHead(403).end("local only");
  let path;
  try { path = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return res.writeHead(400).end("bad url"); } // a stray % must not crash the server
  if (path.includes("\0")) return res.writeHead(400).end("bad url");

  if (path === "/api/scores") {
    if (req.method === "PUT") {
      if (!isLocalOrigin(req.headers.origin)) return res.writeHead(403).end("cross-origin write refused");
      return saveScores(req, res);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();
    if (!existsSync(SCORES)) return res.writeHead(404).end("no scores yet");
    return sendFile(req, res, join(PROJECT, "review"), "scores.json");
  }
  if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();
  if (path === "/api/project") {
    try {
      const body = JSON.stringify(manifest());
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(req.method === "HEAD" ? undefined : body);
    } catch (e) { return res.writeHead(500).end(String(e.message)); }
  }
  if (path.startsWith("/p/")) {
    // Only what a review needs from the project: drafts and review output.
    const rel = path.slice(3);
    if (!/^(drafts|review)\//.test(rel)) return res.writeHead(403).end();
    return sendFile(req, res, PROJECT, rel);
  }
  if (path === "/" || path === "/index.html") return sendFile(req, res, HERE, "index.html");
  return res.writeHead(404).end("not found");
}).listen(PORT, HOST, () => console.log(`review: http://localhost:${PORT}/  (project ${basename(PROJECT)}, this machine only)`));
