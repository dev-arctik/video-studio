// src/lib.js
// Shared runtime inlined into every film by build.mjs: the __anim contract, brand tokens, pure easing/RNG helpers,
// font + image loading from embedded data URIs, text layout (shrink-to-fit, word-by-word), and a Web Audio score kit.
// Films (src/films/*.js) call boot({...}) once; nothing here reads the clock or Math.random, so seek(t) stays pure.
'use strict';

// ---------- canvas + format (the skill's contract: ?w=&h= from the URL) ----------
const Q = new URLSearchParams(location.search);
const W = +(Q.get('w') || 1080), H = +(Q.get('h') || 1920);
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
const g = cv.getContext('2d');
const S = Math.min(W, H) / 1080;                       // type/shape scale (films are laid out for 9:16)
// Instagram safe zone from briefs/_spec.md: no text in the top 220 px, bottom 420 px, or 60 px from the sides.
const SAFE = { top: 220 * H / 1920, bottom: H - 420 * H / 1920, x: 60 * S };

// ---------- brand (briefs/_spec.md) ----------
const C = {
  ivory: '#FBF6EC', sand: '#F7F1E5', midnight: '#0E2235', teal: '#0F4C5C', peacock: '#155866',
  gold: '#C9973A', glow: '#F6C453', ink: '#14202B',
};
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const mixHex = (h1, h2, k) => {                         // linear blend of two hex colours, k in 0..1
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  const ch = s => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

// ---------- pure helpers ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const eOutCubic = x => 1 - Math.pow(1 - x, 3);
const eInCubic = x => x * x * x;
const eInOut = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eOutQuint = x => 1 - Math.pow(1 - x, 5);
const eOutBack = (x, c1 = 1.2) => { if (x <= 0) return 0; const c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const pop = (t, at, d = 0.35) => (t < at ? 0 : eOutBack(prog(t, at, at + d)));   // exactly 0 before its start (SKILL defect list)
const fadeIO = (t, a, b, f = 0.4) => Math.min(prog(t, a, a + f), 1 - prog(t, b - f, b));
function rngFor(key) {                                  // seeded mulberry32 keyed by string; never Math.random
  let h = 1779033703 ^ key.length; for (let i = 0; i < key.length; i++) { h = Math.imul(h ^ key.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  let a = h >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------- fonts: only the four brand families, loaded from embedded files before frame 0 ----------
const FAM = { cinzel: '"Cinzel"', nunito: '"Nunito Sans"', noto: '"Noto Serif"' };
const fontStr = (fam, size, weight = 400) => `${fam === 'noto' ? 'italic ' : ''}${weight} ${size}px ${FAM[fam]}, "__nofallback__"`;
async function loadFonts() {
  const specs = [['Cinzel', ASSETS.cinzel, { weight: '400 900' }], ['Nunito Sans', ASSETS.nunito, { weight: '200 1000' }],
                 ['Noto Serif', ASSETS.noto, { weight: '100 900', style: 'italic' }]];
  for (const [name, src, desc] of specs) {
    if (!src) continue;
    const f = new FontFace(name, `url(${src})`, desc); await f.load(); document.fonts.add(f);
  }
  await document.fonts.ready;
}
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }

// ---------- text ----------
// One line of text, shrunk to fit maxW so it is never cut at the safe edge. Returns the size actually used.
function txt(str, x, y, o = {}) {
  const fam = o.fam || 'nunito', weight = o.weight || 600, maxW = o.maxW || (W - 2 * SAFE.x);
  let s = o.size || 48;
  g.letterSpacing = (o.ls || 0) + 'px';
  g.font = fontStr(fam, s, weight);
  while (g.measureText(str).width > maxW && s > 12) { s -= 2; g.font = fontStr(fam, s, weight); }
  g.fillStyle = o.color || C.ink; g.textAlign = o.align || 'center'; g.textBaseline = o.baseline || 'middle';
  const ga = g.globalAlpha; if (o.alpha !== undefined) g.globalAlpha = ga * o.alpha;
  if (g.globalAlpha > 0.001) g.fillText(str, x, y);
  g.globalAlpha = ga; g.letterSpacing = '0px';
  return s;
}
// Lay a sentence out as centred lines of words; each word keeps its own x,y so it can be revealed on its own.
function layoutWords(str, o, cx, top, maxW, lineH) {
  g.letterSpacing = '0px'; g.font = fontStr(o.fam || 'nunito', o.size, o.weight || 600);
  const words = str.split(' '), space = g.measureText(' ').width, lines = [[]];
  let lw = 0;
  for (const w of words) {
    const ww = g.measureText(w).width;
    if (lines[lines.length - 1].length && lw + space + ww > maxW) { lines.push([]); lw = 0; }
    const L = lines[lines.length - 1]; lw += (L.length ? space : 0) + ww; L.push({ w, ww });
  }
  const out = [];
  lines.forEach((L, li) => {
    const total = L.reduce((s, q) => s + q.ww, 0) + space * (L.length - 1);
    let x = cx - total / 2;
    for (const q of L) { out.push({ w: q.w, x, y: top + li * lineH, ww: q.ww }); x += q.ww + space; }
  });
  out.lines = lines.length; return out;
}

// ---------- shapes ----------
function glowDot(x, y, r, color, a = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(color, a)); gr.addColorStop(0.35, rgba(color, a * 0.35)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
// Draw a polyline up to fraction k of its length (for "line draws on" effects).
function partialPath(pts, k) {
  if (k <= 0) return; let tot = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); tot += d; }
  let left = tot * clamp(k); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length && left > 0; i++) {
    const f = Math.min(1, left / seg[i - 1]);
    g.lineTo(lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)); left -= seg[i - 1];
  }
  g.stroke();
}

// ---------- audio kit (OfflineAudioContext; everything scheduled from the film's TL numbers) ----------
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function scoreKit(duration, seedKey) {
  const SR = 48000, ctx = new OfflineAudioContext(2, Math.round(SR * duration), SR);
  const master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
  const r = rngFor(seedKey);
  // seeded reverb impulse: 2.8 s stereo exponential tail, gently darkened by a one-pole lowpass
  const irLen = Math.round(SR * 2.8), ir = ctx.createBuffer(2, irLen, SR);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < irLen; i++) { lp += 0.35 * ((r() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - i / irLen, 2.2) * Math.exp(-i / (SR * 0.9)); } }
  const verb = ctx.createConvolver(); verb.normalize = true; verb.buffer = ir;
  const verbIn = ctx.createGain(); verbIn.gain.value = 0.9; verbIn.connect(verb).connect(master);
  const noise = ctx.createBuffer(1, SR * 2, SR); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
  const bus = (gain, pan = 0, wet = 0.3) => {           // per-voice output: pan, dry to master, wet to the reverb
    const v = ctx.createGain(); v.gain.value = gain; const p = ctx.createStereoPanner(); p.pan.value = pan;
    v.connect(p); p.connect(master); if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; p.connect(w).connect(verbIn); }
    return v;
  };
  const osc = (type, f, at, end, dest, det = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(dest); o.start(at); o.stop(end); return o; };
  const env = (dest, at, peak, attack, decay) => {      // fast attack, exponential decay envelope gain node
    const v = ctx.createGain(); v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(peak, at + attack);
    v.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); v.connect(dest); return v;
  };
  const K = {
    ctx, SR,
    // soft bell: inharmonic partials, the "pearl" and citation sound
    bell(at, f, gain = 0.2, pan = 0, wet = 0.45, decay = 2.2) {
      const b = bus(gain, pan, wet);
      [[1, 1, 1], [2.0, 0.35, 0.6], [2.76, 0.22, 0.45], [5.4, 0.08, 0.25]].forEach(([m, a, dk]) => {
        const v = env(b, at, a, 0.004, decay * dk); osc('sine', f * m, at, at + decay * dk + 0.05, v);
      });
    },
    // plucked string (triangle + harmonics), crisp attack for marks
    pluck(at, f, gain = 0.2, pan = 0, wet = 0.3) {
      const b = bus(gain, pan, wet);
      [[1, 1, 1], [2, 0.35, 0.6], [3, 0.12, 0.4]].forEach(([m, a, dk]) => { const v = env(b, at, a, 0.004, 1.1 * dk); osc('triangle', f * m, at, at + 1.2 * dk, v); });
    },
    // sustained chord: detuned sine/triangle pairs through a lowpass, slow swell in and out
    pad(a, b, notes, gain = 0.03, attack = 1.2, release = 1.2, cutoff = 1800) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.connect(bus(1, 0, 0.5));
      notes.forEach((m, j) => [-6, 6].forEach(det => {
        const v = ctx.createGain(); const s = Math.max(0, a), e = Math.min(duration, b);
        v.gain.setValueAtTime(0, s); v.gain.linearRampToValueAtTime(gain, Math.min(e, s + attack));
        v.gain.setValueAtTime(gain, Math.max(s + attack, e - release)); v.gain.linearRampToValueAtTime(0, e);
        const p = ctx.createStereoPanner(); p.pan.value = det < 0 ? -0.35 : 0.35; v.connect(p).connect(lp);
        osc(j === 0 ? 'triangle' : 'sine', hz(m), s, e + 0.05, v, det);
      }));
    },
    // drone with a slow amplitude swell (tanpura-like bed without imitating one)
    drone(a, b, m, gain = 0.05, attack = 1.5, release = 1.5) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(bus(1, 0, 0.35));
      const v = ctx.createGain(); v.gain.setValueAtTime(0, a); v.gain.linearRampToValueAtTime(gain, a + attack);
      v.gain.setValueAtTime(gain, Math.max(a + attack, b - release)); v.gain.linearRampToValueAtTime(0, b); v.connect(lp);
      [[1, 1], [1.5, 0.45], [2, 0.5], [3, 0.12]].forEach(([mul, amp], i) => { const vv = ctx.createGain(); vv.gain.value = amp; vv.connect(v); osc(i ? 'sine' : 'sawtooth', hz(m) * mul, a, b + 0.05, vv, i % 2 ? 3 : -3); });
    },
    // whoosh: noise through a band-pass sweeping up then down, loudest exactly at `peak`
    whoosh(peak, gain = 0.5, pre = 0.45, post = 0.35, f0 = 300, f1 = 2600, pan = 0) {
      const s = ctx.createBufferSource(); s.buffer = noise; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
      const a = Math.max(0, peak - pre);
      bp.frequency.setValueAtTime(f0, a); bp.frequency.exponentialRampToValueAtTime(f1, peak); bp.frequency.exponentialRampToValueAtTime(f0 * 1.3, peak + post);
      const v = ctx.createGain(); v.gain.setValueAtTime(0, a); v.gain.linearRampToValueAtTime(gain, peak); v.gain.linearRampToValueAtTime(0, peak + post);
      s.connect(bp).connect(v).connect(bus(1, pan, 0.35)); s.start(a, (peak * 7.3) % 1); s.stop(peak + post + 0.05);
    },
    // continuous wind bed: noise, band-pass whose centre and level follow automation points [[t, gain, freq], ...]
    wind(points, pan = 0) {
      const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
      const v = ctx.createGain(); v.gain.setValueAtTime(0, 0);
      points.forEach(([t, gn, f]) => { v.gain.linearRampToValueAtTime(gn, t); bp.frequency.linearRampToValueAtTime(f, t); });
      s.connect(bp).connect(v).connect(bus(1, pan, 0.2)); s.start(0, pan > 0 ? 0.7 : 0); s.stop(duration);
    },
    // the one big moment: pitch-dropping sub thump + dark noise burst + long reverb
    impact(at, gain = 0.9) {
      const b = bus(gain, 0, 0.6);
      { const o = ctx.createOscillator(); o.frequency.setValueAtTime(110, at); o.frequency.exponentialRampToValueAtTime(36, at + 0.5);
        const v = env(b, at, 1, 0.006, 1.4); o.connect(v); o.start(at); o.stop(at + 1.5); }
      { const s = ctx.createBufferSource(); s.buffer = noise; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, at); lp.frequency.exponentialRampToValueAtTime(200, at + 0.6);
        const v = env(b, at, 0.5, 0.003, 0.8); s.connect(lp).connect(v); s.start(at, 0.3); s.stop(at + 0.9); }
    },
    impactSoft(at, gain = 0.5) {
      const b = bus(gain, 0, 0.6);
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(80, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.35);
      const v = env(b, at, 1, 0.01, 0.9); o.connect(v); o.start(at); o.stop(at + 1);
    },
    tick(at, gain = 0.25, f = 3200, pan = 0) {
      const b = bus(gain, pan, 0.15);
      const s = ctx.createBufferSource(); s.buffer = noise; const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = f; hp.Q.value = 3;
      const v = env(b, at, 1, 0.001, 0.035); s.connect(hp).connect(v); s.start(at, (at * 3.1) % 1); s.stop(at + 0.06);
      const v2 = env(b, at, 0.4, 0.001, 0.05); osc('sine', f * 0.62, at, at + 0.07, v2);
    },
    pop(at, gain = 0.3, f = 620, pan = 0) {
      const b = bus(gain, pan, 0.25); const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 1.6, at + 0.06);
      const v = env(b, at, 1, 0.002, 0.12); o.connect(v); o.start(at); o.stop(at + 0.15);
    },
    drop(at, gain = 0.3, f = 520, pan = 0) {
      const b = bus(gain, pan, 0.3); const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 0.42, at + 0.22);
      const v = env(b, at, 1, 0.003, 0.3); o.connect(v); o.start(at); o.stop(at + 0.35);
    },
    thump(at, gain = 0.4) {
      const b = bus(gain, 0, 0.1); const o = ctx.createOscillator();
      o.frequency.setValueAtTime(90, at); o.frequency.exponentialRampToValueAtTime(45, at + 0.15);
      const v = env(b, at, 1, 0.003, 0.25); o.connect(v); o.start(at); o.stop(at + 0.3);
    },
    // render, then set the level in code: peak-normalise to -3 dBFS (no compressor: it broke determinism in the SKILL's tests)
    async render() {
      const buf = await ctx.startRendering();
      let pk = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i])); }
      const k = pk > 0 ? Math.pow(10, -3 / 20) / pk : 1;
      for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; }
      return wavB64(buf);
    },
  };
  return K;
}
function wavB64(buf) {
  const ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate, bytes = 44 + len * ch * 2;
  const dv = new DataView(new ArrayBuffer(bytes)); let p = 0;
  const S4 = s => { for (const c of s) dv.setUint8(p++, c.charCodeAt(0)); }, U32 = v => { dv.setUint32(p, v, true); p += 4; }, U16 = v => { dv.setUint16(p, v, true); p += 2; };
  S4('RIFF'); U32(bytes - 8); S4('WAVE'); S4('fmt '); U32(16); U16(1); U16(ch); U32(sr); U32(sr * ch * 2); U16(ch * 2); U16(16); S4('data'); U32(len * ch * 2);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const s = clamp(data[c][i], -1, 1); dv.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7fff, true); p += 2; }
  const u8 = new Uint8Array(dv.buffer); let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(bin);
}

// ---------- contract ----------
// film: { duration, draw(t), score(kit), marks, shots, images: {key: dataURI}, setup(imgs) }
function boot(film) {
  const FPS = 30, D = film.duration;
  function seek(t) {
    t = clamp(t, 0, D - 1e-6);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.filter = 'none'; g.shadowBlur = 0; g.letterSpacing = '0px'; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
    film.draw(t);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  async function renderAudio() { const K = scoreKit(D, 'score-' + film.id); film.score(K); return K.render(); }
  window.__anim = { duration: D, fps: FPS, width: W, height: H, canvas: cv, ready: false, seek, renderAudio,
    marks: film.marks, shots: film.shots, format: { '1080x1920': '9x16', '1920x1080': '16x9' }[`${W}x${H}`] || `${W}x${H}` };
  (async () => {
    await loadFonts();
    const imgs = {}; for (const [k, src] of Object.entries(film.images || {})) imgs[k] = await loadImg(src);
    if (film.setup) film.setup(imgs);
    seek(0); window.__anim.ready = true;
  })();
  // interactive preview in a normal browser: space plays
  let playing = false, t0 = 0;
  addEventListener('keydown', e => { if (e.code === 'Space') { playing = !playing; t0 = performance.now(); requestAnimationFrame(function loop(n) { if (!playing) return; seek(((n - t0) / 1000) % D); requestAnimationFrame(loop); }); } });
}
