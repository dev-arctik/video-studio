// studio/voice/deepgram.mjs
// Shared Deepgram tool for the Script role: `speak` turns voice.md into one voiceover (Aura TTS), `words` turns audio into word timings (Nova STT).
// Key comes from process.env.DEEPGRAM_API_KEY only; load it with `node --env-file=.env`, never by reading .env here.
// Every `speak` call costs money, so it prints the characters sent and refuses to overwrite an existing voice without --force.

import { readFile, writeFile, mkdtemp, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { execFileSync } from 'node:child_process';

const API = 'https://api.deepgram.com/v1';
// Aura-2 rejects requests over 2000 characters with a 413; keep a margin.
const CHUNK_LIMIT = 1900;
const STT_MODEL = 'nova-3';

const USAGE = `Usage:
  node --env-file=.env studio/voice/deepgram.mjs speak <voice.md> <out.mp3> --model <aura voice, e.g. aura-2-thalia-en> [--force]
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

// Split on sentence ends so no voice part is cut mid-sentence; a single overlong sentence falls back to commas, then spaces.
function chunk(text, limit = CHUNK_LIMIT) {
  const sentences = text.split(/(?<=[.!?…])\s+/);
  const pieces = sentences.flatMap((s) => (s.length <= limit ? [s] : splitLong(s, limit)));
  const chunks = [];
  let cur = '';
  for (const p of pieces) {
    const next = cur ? `${cur} ${p}` : p;
    if (next.length > limit) {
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

async function speak(input, out, model, force) {
  if (!input || !out || !model) fail(USAGE);
  // One voice per video: refuse to silently pay for a second take.
  if (!force && (await exists(out))) fail(`${out} already exists. The voice is made once; pass --force only if the requester asked for a new take.`);

  const text = spokenText(await readFile(input, 'utf8'));
  if (!text) fail(`${input} has no spoken text.`);
  const parts = chunk(text);
  const total = parts.reduce((n, p) => n + p.length, 0);
  console.log(`speak: ${total} characters in ${parts.length} request(s), model ${model}`);

  const dir = await mkdtemp(join(tmpdir(), 'dg-speak-'));
  try {
    const files = [];
    for (const [i, part] of parts.entries()) {
      const url = `${API}/speak?model=${encodeURIComponent(model)}&encoding=mp3`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Token ${key()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: part }),
      });
      if (!res.ok) fail(`speak part ${i + 1}/${parts.length} failed: ${res.status} ${await res.text()}`);
      const file = join(dir, `part-${String(i).padStart(3, '0')}.mp3`);
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
      files.push(file);
      console.log(`  part ${i + 1}/${parts.length}: ${part.length} characters sent`);
    }

    if (files.length === 1) {
      await writeFile(out, await readFile(files[0]));
    } else {
      // Same codec and settings in every part, so ffmpeg can join them without re-encoding.
      const list = join(dir, 'list.txt');
      await writeFile(list, files.map((f) => `file '${f}'`).join('\n'));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', out]);
    }
    console.log(`wrote ${out} (${total} characters billed)`);
  } finally {
    await rm(dir, { recursive: true, force: true });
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

if (cmd === 'speak') await speak(a, b, model, force);
else if (cmd === 'words') await words(a, b);
else fail(USAGE);
