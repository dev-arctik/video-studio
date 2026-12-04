// studio/voice/deepgram.mjs
// Shared Deepgram tool for the Script role: `speak` turns voice.md into one voiceover (Aura-2 on /v1/speak or Flux TTS on /v2/speak), `words` turns audio into word timings (Nova STT).
// Key comes from process.env.DEEPGRAM_API_KEY only; load it with `node --env-file=.env`, never by reading .env here.
// Every `speak` call costs money, so it prints the characters sent and refuses to overwrite an existing voice without --force.

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const API = 'https://api.deepgram.com/v1';
// Flux TTS voices (flux-<voice>-<lang>) live on /v2/speak; Aura voices on /v1/speak. Same JSON body and audio response.
const speakUrl = (model) => (model.startsWith('flux-') ? 'https://api.deepgram.com/v2/speak' : `${API}/speak`);
// Both reject requests over 2000 characters; keep a margin.
const CHUNK_LIMIT = 1900;
// Flux batch allows at most 8 inline pause markers (\{pause:1s\}) per request.
const MAX_PAUSES = 8;
const STT_MODEL = 'nova-3';

const USAGE = `Usage:
  node --env-file=.env studio/voice/deepgram.mjs speak <voice.md> <out.mp3> --model <voice, e.g. aura-2-thalia-en or flux-drew-en> [--speed 0.9] [--expressivity -1] [--force]
    --speed: Flux 0.5-1.5 (0.05 steps), Aura-2 0.7-1.5. --expressivity: Flux only, whole numbers -2 (calm) to 2 (animated), beta.
  node --env-file=.env studio/voice/deepgram.mjs words <audio> <out.json>`;

function key() {
  const k = process.env.DEEPGRAM_API_KEY;
  if (!k) fail('DEEPGRAM_API_KEY is not set. Run with: node --env-file=.env ...');
  return k;
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

// voice.md carries a file header comment and may carry headings for people; Deepgram must read only the spoken text.
function spokenText(md) {
  return md
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('#'))
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Each request restarts the voice's intonation, so seams go between paragraphs (blank lines in voice.md).
// Only a paragraph longer than the limit is split, at sentence ends, then commas, then spaces.
function chunk(text, limit = CHUNK_LIMIT) {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const pieces = paragraphs.flatMap((p) => (p.length <= limit ? [p] : packSentences(p, limit)));
  return pack(pieces, limit, '\n\n');
}

function packSentences(paragraph, limit) {
  const sentences = paragraph.split(/(?<=[.!?…])\s+/).flatMap((s) => (s.length <= limit ? [s] : splitLong(s, limit)));
  return pack(sentences, limit, ' ');
}

// Greedily fills each request up to the limit without breaking a piece.
function pack(pieces, limit, sep) {
  const chunks = [];
  let cur = '';
  for (const p of pieces) {
    const next = cur ? `${cur}${sep}${p}` : p;
    if (next.length > limit && cur) {
      chunks.push(cur);
      cur = p;
    } else {
      cur = next;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

function splitLong(sentence, limit) {
  const out = [];
  let cur = '';
  for (const part of sentence.split(/(?<=,)\s+|\s+/)) {
    const next = cur ? `${cur} ${part}` : part;
    if (next.length > limit && cur) {
      out.push(cur);
      cur = part;
    } else {
      cur = next;
    }
  }
  if (cur) out.push(cur);
  return out;
}

async function speak(input, out, model, force, opts = {}) {
  if (!input || !out || !model) fail(USAGE);
  if (opts.expressivity !== undefined && !model.startsWith('flux-')) fail('--expressivity is a Flux TTS option; Aura-2 does not support it.');
  // One voice per video: refuse to silently pay for a second take.
  if (!force && (await exists(out))) fail(`${out} already exists. The voice is made once; pass --force only if the requester asked for a new take.`);

  const text = spokenText(await readFile(input, 'utf8'));
  if (!text) fail(`${input} has no spoken text.`);
  const parts = chunk(text);
  const tooManyPauses = parts.findIndex((p) => (p.match(/\\\{pause:/g) ?? []).length > MAX_PAUSES);
  if (tooManyPauses >= 0) fail(`part ${tooManyPauses + 1} has more than ${MAX_PAUSES} pause markers; Deepgram would reject it.`);
  const total = parts.reduce((n, p) => n + p.length, 0);
  const query = new URLSearchParams({ model, encoding: 'mp3' });
  if (opts.speed !== undefined) query.set('speed', opts.speed);
  if (opts.expressivity !== undefined) query.set('expressivity', opts.expressivity);
  console.log(`speak: ${total} characters in ${parts.length} request(s), ${query}`);

  // Parts are kept beside the output so a failed run re-sends only the missing parts, never the ones already paid for.
  const dir = `${out}.parts`;
  await mkdir(dir, { recursive: true });
  let billed = 0;
  {
    const files = [];
    for (const [i, part] of parts.entries()) {
      const file = join(dir, `part-${String(i).padStart(3, '0')}.mp3`);
      const meta = `${file}.json`;
      const want = JSON.stringify({ query: String(query), text: part });
      if ((await exists(file)) && (await exists(meta)) && (await readFile(meta, 'utf8')) === want) {
        files.push(file);
        console.log(`  part ${i + 1}/${parts.length}: reused from ${dir} (no charge)`);
        continue;
      }
      const res = await fetch(`${speakUrl(model)}?${query}`, {
        method: 'POST',
        headers: { Authorization: `Token ${key()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: part }),
      });
      if (!res.ok) fail(`speak part ${i + 1}/${parts.length} failed: ${res.status} ${await res.text()}\nParts already made are kept in ${dir}; re-run the same command to send only the missing ones.`);
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
      await writeFile(meta, want);
      files.push(file);
      // Deepgram's own count is what is billed (inline IPA and pause markers are not), so report it alongside what was sent.
      const charged = Number(res.headers.get('dg-char-count') ?? part.length);
      billed += charged;
      const warn = res.headers.get('dg-warnings');
      console.log(`  part ${i + 1}/${parts.length}: ${part.length} characters sent, ${charged} billed${warn ? `, warnings: ${warn}` : ''}`);
    }

    if (files.length === 1) {
      await writeFile(out, await readFile(files[0]));
    } else {
      // Same codec and settings in every part, so ffmpeg can join them without re-encoding.
      const list = join(dir, 'list.txt');
      await writeFile(list, files.map((f) => `file '${resolve(f)}'`).join('\n'));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', out]);
    }
    console.log(`wrote ${out} (${billed} characters billed this run; parts kept in ${dir})`);
  }
}

const AUDIO_TYPES = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.flac': 'audio/flac' };

async function words(input, out) {
  if (!input || !out) fail(USAGE);
  const audio = await readFile(input);
  const type = AUDIO_TYPES[extname(input).toLowerCase()] ?? 'application/octet-stream';
  const url = `${API}/listen?model=${STT_MODEL}&smart_format=true&punctuate=true`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Token ${key()}`, 'Content-Type': type },
    body: audio,
  });
  if (!res.ok) fail(`words failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  const alt = data.results?.channels?.[0]?.alternatives?.[0];
  if (!alt) fail('words: Deepgram returned no transcript.');

  // `punctuated` keeps the smart-formatted spelling for comparing against voice.md; `word` is the bare token.
  const result = {
    source: input,
    model: STT_MODEL,
    duration: data.metadata?.duration ?? null,
    text: alt.transcript,
    words: alt.words.map((w) => ({
      word: w.word,
      punctuated: w.punctuated_word ?? w.word,
      start: w.start,
      end: w.end,
      confidence: w.confidence,
    })),
  };
  await writeFile(out, JSON.stringify(result, null, 2) + '\n');
  console.log(`words: ${result.words.length} words over ${result.duration ?? '?'} s of audio billed; wrote ${out}`);
}

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

const [cmd, a, b, ...rest] = process.argv.slice(2);
const modelIdx = rest.indexOf('--model');
const model = modelIdx >= 0 ? rest[modelIdx + 1] : undefined;
const force = rest.includes('--force');
const flag = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);

if (cmd === 'speak') await speak(a, b, model, force, { speed: flag('--speed'), expressivity: flag('--expressivity') });
else if (cmd === 'words') await words(a, b);
else fail(USAGE);
