#!/usr/bin/env node
// studio/qa/run.mjs
// Runs every QA check on every video of a draft (or on the videos given) and writes the round's report: <project>/review/qa.md (newest round first) and review/qa/<draft>.json.
// Profiles come from file names (<profile>.mp4 or <name>.<profile>.mp4) unless --profile is given. Exit code 1 when anything FAILs.
// Usage: node studio/qa/run.mjs projects/<client>/<project>/drafts/v01 [--only format,frames] [--skip stills] [--no-write]
// Parallel: run groups with --only … --json part.json at the same time, then --merge a.json,b.json (same target) writes one round from all parts.

import fs from "node:fs";
import path from "node:path";
import { parseArgs, makeContext, ORDER, worst, isMain } from "./lib.mjs";
import * as format from "./format.mjs";
import * as frames from "./frames.mjs";
import * as edges from "./edges.mjs";
import * as beats from "./beats.mjs";
import * as loudness from "./loudness.mjs";
import * as pauses from "./pauses.mjs";
import * as safezone from "./safezone.mjs";
import * as contrast from "./contrast.mjs";
import * as quotes from "./quotes.mjs";
import * as glyphs from "./glyphs.mjs";
import * as stills from "./stills.mjs";

export const CHECKS = [format, frames, edges, beats, loudness, pauses, safezone, contrast, quotes, glyphs, stills];

function videosIn(target) {
  const st = fs.statSync(target);
  if (st.isFile()) return [target];
  return fs.readdirSync(target).filter((f) => /\.(mp4|mov|webm)$/i.test(f)).sort().map((f) => path.join(target, f));
}

const mdRow = (r) => `| ${r.id} | ${r.status === "PASS" ? "✅ PASS" : r.status === "FAIL" ? "🚫 FAIL" : r.status} | ${r.summary.replace(/\|/g, "/")} |`;

function section(draft, results, round) {
  const date = new Date().toISOString().slice(0, 16).replace("T", " ");
  let md = `## Round ${round} · ${draft} · ${date}\n\n`;
  for (const v of results) {
    md += `### ${path.basename(v.video)} · ${v.profile} · ${v.status}\n\n| check | status | evidence |\n|---|---|---|\n${v.checks.map(mdRow).join("\n")}\n\n`;
    const details = v.checks.filter((c) => c.items.length);
    for (const c of details) md += `**${c.id}**\n${c.items.slice(0, 25).map((i) => `- ${i}`).join("\n")}${c.items.length > 25 ? `\n- … ${c.items.length - 25} more in the JSON` : ""}\n\n`;
    if (v.error) md += `**error:** ${v.error}\n\n`;
  }
  md += "**Still for a person to judge:** taste and motion, sound by ear (voice clarity, mix balance, seams), whether stills read well on a phone, and anything listed as WARN above.\n\n";
  return md;
}

export function runAll(target, opts = {}) {
  const only = opts.only ? new Set(opts.only.split(",")) : null, skip = new Set((opts.skip || "").split(",").filter(Boolean));
  const checks = CHECKS.filter((c) => (!only || only.has(c.id)) && !skip.has(c.id));
  const results = [];
  for (const video of videosIn(target)) {
    let ctx;
    try { ctx = makeContext(video, { profile: opts.profile, spec: opts.spec, text: opts.text, args: opts }); } catch (e) {
      results.push({ video, profile: "?", status: "FAIL", checks: [], error: e.message });
      continue;
    }
    const out = [];
    for (const c of checks) {
      process.stderr.write(`${path.basename(video)}: ${c.id}…\n`);
      try { out.push(...c.run(ctx)); } catch (e) { out.push({ id: c.id, status: "FAIL", summary: `check crashed: ${e.message}`, items: [] }); }
    }
    results.push({ video, profile: ctx.profile.name, project: ctx.project, status: worst(...out.map((r) => r.status)), checks: out });
  }
  return results;
}

if (isMain(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2));
  const target = a._[0];
  if (!target || !fs.existsSync(target)) { console.error("usage: node studio/qa/run.mjs <drafts/vNN | video.mp4> [--profile name] [--only a,b] [--skip a,b] [--no-write]"); process.exit(2); }
  // --merge: combine part results (from --json runs) per video, in the order the parts are given; otherwise run the checks here.
  const results = a.merge ? Object.values(a.merge.split(",").flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8"))).reduce((acc, v) => {
    const r = (acc[v.video] ||= { ...v, checks: [] });
    r.checks.push(...v.checks); r.project ||= v.project; r.error ||= v.error;
    return acc;
  }, {})).map((v) => ({ ...v, status: worst(v.error ? "FAIL" : "SKIP", ...v.checks.map((c) => c.status)) })) : runAll(target, a);
  if (a.json) { fs.writeFileSync(a.json, JSON.stringify(results, null, 1)); a["no-write"] = true; }
  for (const v of results) {
    console.log(`\n${path.basename(v.video)} · ${v.profile} · ${v.status}`);
    for (const c of v.checks) console.log(`  ${c.status.padEnd(4)} ${c.id}: ${c.summary}`);
    if (v.error) console.log(`  error: ${v.error}`);
  }
  const project = results.find((r) => r.project)?.project;
  if (project && !a["no-write"]) {
    const draft = path.basename(path.resolve(fs.statSync(target).isFile() ? path.dirname(target) : target));
    const qaDir = path.join(project, "review", "qa"), mdPath = path.join(project, "review", "qa.md");
    fs.mkdirSync(qaDir, { recursive: true });
    const head = `<!--\n  review/qa.md\n  Automatic QA rounds for this project (WORKFLOW step 7), newest first. Written by studio/qa/run.mjs; stills and contact sheets are in review/qa/.\n-->\n\n# QA\n\n`;
    const old = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, "utf8").replace(/^[\s\S]*?# QA\n\n/, "") : "";
    const round = (old.match(new RegExp(`^## Round \\d+ · ${draft} ·`, "gm")) || []).length + 1;
    fs.writeFileSync(mdPath, head + section(draft, results, round) + old);
    fs.writeFileSync(path.join(qaDir, `${draft}-round${round}.json`), JSON.stringify({ draft, round, results }, null, 1));
    console.log(`\nwrote ${path.relative(process.cwd(), mdPath)} (round ${round} of ${draft})`);
  }
  const all = worst(...results.map((r) => r.status));
  console.log(`\nQA: ${all}  (${ORDER.map((s) => `${results.flatMap((r) => r.checks).filter((c) => c.status === s).length} ${s}`).join(", ")})`);
  process.exit(all === "FAIL" ? 1 : 0);
}
