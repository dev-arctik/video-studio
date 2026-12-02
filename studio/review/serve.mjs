#!/usr/bin/env node
// judge/serve.mjs
// Tiny static server for the judge with HTTP Range support. Browsers stream and seek MP4s with Range requests;
// python's http.server ignores them, which made six synced videos drop out. Serves VideoTMP/ (the parent folder),
// and accepts PUT /judge/scores.json so judging scores are kept on disk, not only in one browser.
// Usage: node judge/serve.mjs [port]   → http://localhost:4180/judge/

import { createServer } from "node:http";
import { createReadStream, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PORT = Number(process.argv[2] || 4180);
const TYPES = { ".html": "text/html; charset=utf-8", ".mp4": "video/mp4", ".json": "application/json", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".md": "text/plain; charset=utf-8" };

const SCORES = join(ROOT, "judge", "scores.json");
const HOST = "127.0.0.1";
const LOCAL_NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Only this machine may talk to the server: a Host check blocks DNS-rebinding pages, and an Origin check stops other sites from overwriting scores.
const isLocalHost = (h) => LOCAL_NAMES.has(String(h || "").replace(/:\d+$/, ""));
const isLocalOrigin = (o) => {
  if (!o) return true; // same-origin fetches from older browsers and curl send no Origin
  try { return LOCAL_NAMES.has(new URL(o).hostname); } catch { return false; }
};

// The judge PUTs its scores here so they survive reloads, server restarts and browser changes.
function saveScores(req, res) {
  let body = "";
  req.on("data", (c) => {
    body += c;
    if (body.length > 1_000_000) req.destroy(); // scores are a few KB; refuse anything huge
  });
  req.on("end", () => {
    try {
      const data = JSON.parse(body);
      if (!data || typeof data.scores !== "object") throw new Error("missing scores");
      writeFileSync(SCORES, JSON.stringify(data, null, 2));
      res.writeHead(204).end();
    } catch (e) {
      res.writeHead(400).end(String(e.message));
    }
  });
}

createServer((req, res) => {
  if (!isLocalHost(req.headers.host)) return res.writeHead(403).end("local only");
  let path;
  try { path = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return res.writeHead(400).end("bad url"); } // a stray % must not crash the server
  if (req.method === "PUT" && path === "/judge/scores.json") {
    if (!isLocalOrigin(req.headers.origin)) return res.writeHead(403).end("cross-origin write refused");
    return saveScores(req, res);
  }
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(ROOT, path));
  // Never serve anything outside VideoTMP/ (blocks ../ traversal).
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return res.writeHead(403).end();

  let st;
  try { st = statSync(file); } catch { return res.writeHead(404).end("not found"); }
  if (!st.isFile()) return res.writeHead(404).end("not found");

  const headers = { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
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
}).listen(PORT, HOST, () => console.log(`judge: http://localhost:${PORT}/judge/  (serving ${ROOT}, this machine only)`));
