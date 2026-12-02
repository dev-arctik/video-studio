// src/films/E.js
// Brief E "The restless mind": 700 light streaks race through a turbulent wind field, the Gita verse surfaces over them,
// then a warped clock slows the swarm until it gathers into one still ring of light. Trajectories are precomputed at load.
// @uses cinzel nunito noto
// the verse exactly as in the brief, broken by hand into balanced lines (no orphan word)
const VERSE_LINES = ['“The mind is restless, turbulent,', 'obstinate and very strong…', 'more difficult than', 'controlling the wind.”'];
const TL = {
  dur: 15, topOut: [4.8, 5.3], verse: 5.0, verseStep: 0.3, cite: 7.0, slow: [8.5, 11.0], gather: [9.0, 11.6],
  settle: 10.0, formed: 11.6, verseOut: [11.0, 11.6], line: 12.0, site: 12.6, warm: [8.5, 13.0],
  whooshes: [1.2, 2.9, 4.3],
};
const CX = W / 2, RING = [CX, 1010], RING_R = 125 * S, N = 700, STEP = 1 / 60, STEPS = Math.ceil((TL.dur + 0.3) / STEP) + 2, TAU0 = 0.2;   // TAU0: sim starts 0.2 s early so frame 0 already has streaks

// ---------- precomputed motion (pure: depends only on the seeded RNG) ----------
const PX = new Float32Array(N * STEPS), PY = new Float32Array(N * STEPS);
const P = [];
(() => {
  const r = rngFor('E-wind');
  // stream function ψ = Σ A sin(kx·x + ky·y + ω·τ + φ); velocity = (∂ψ/∂y, −∂ψ/∂x) is divergence-free, so it swirls like wind
  const modes = Array.from({ length: 7 }, (_, i) => { const k = (0.003 + r() * 0.006) * (i < 3 ? 1 : 1.8), a = r() * Math.PI * 2;
    return { kx: Math.cos(a) * k, ky: Math.sin(a) * k, w: 0.6 + r() * 1.6, p: r() * 6.3, A: (700 + r() * 500) / (k * 1000) * 0.9 }; });
  const vel = (x, y, tau) => { let vx = 0, vy = 0; for (const m of modes) { const c = Math.cos(m.kx * x + m.ky * y + m.w * tau + m.p) * m.A; vx += c * m.ky * 1000; vy -= c * m.kx * 1000; } return [vx * 0.55 + 380, vy * 0.55 - 60]; };
  for (let i = 0; i < N; i++) {
    let x = r() * W, y = r() * H;
    for (let s = 0; s < STEPS; s++) { PX[i * STEPS + s] = x; PY[i * STEPS + s] = y; const [vx, vy] = vel(x, y, s * STEP); x += vx * STEP * S; y += vy * STEP * S; }
    const ang = r() * Math.PI * 2, rr = RING_R * (0.82 + 0.3 * Math.pow(r(), 2));
    P.push({ tx: Math.cos(ang) * rr, ty: Math.sin(ang) * rr, ang, rr, d: r() * 0.7, w: (1.6 + r() * 2.2) * S, c: r() < 0.7 ? 0 : r() < 0.6 ? 1 : 2, a: 0.45 + r() * 0.5 });
  }
})();
// warped clock: τ' = 1 until 8.5 s, easing to 0 by 11 s; tabulated once at 1 ms
const TAU = new Float32Array(Math.ceil(TL.dur * 1000) + 2);
for (let i = 1; i < TAU.length; i++) { const t = i / 1000; TAU[i] = TAU[i - 1] + 0.001 * (1 - eInOut(prog(t, TL.slow[0], TL.slow[1]))); }
const tauAt = t => { if (t < 0) return t + TAU0; const f = clamp(t, 0, TL.dur) * 1000, i = Math.floor(f), k = f - i; return TAU0 + lerp(TAU[i], TAU[Math.min(i + 1, TAU.length - 1)], k); };
function posAt(i, tau) {                               // interpolated, wrapped into the frame
  const f = Math.max(0, tau) / STEP, s = Math.min(Math.floor(f), STEPS - 2), k = f - s, o = i * STEPS + s;
  const x = lerp(PX[o], PX[o + 1], k), y = lerp(PY[o], PY[o + 1], k);
  return [((x % W) + W) % W, ((y % H) + H) % H];
}

let VL;                                                // verse layout (lines of words)
const COLORS = ['#FFF4D6', C.glow, '#9ED8E0'];

function draw(t) {
  const warm = eInOut(prog(t, TL.warm[0], TL.warm[1]));
  g.fillStyle = mixHex(C.midnight, '#0E3F4C', warm); g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(RING[0], RING[1], 0, RING[0], RING[1], 900 * S);
  gr.addColorStop(0, rgba(C.peacock, 0.15 + 0.35 * warm)); gr.addColorStop(1, 'rgba(14,34,53,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);

  // particles: chaos → slow → ring
  const tau1 = tauAt(t), tau0 = tauAt(t - 0.045), spin = 0.06 * Math.max(0, t - TL.gather[0]);
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (let c = 0; c < 3; c++) for (const band of [0, 1]) {
    g.strokeStyle = rgba(COLORS[c] === C.glow ? C.glow : (c ? '#9ED8E0' : '#FFF4D6'), band ? 0.85 : 0.5);
    g.beginPath();
    for (let i = 0; i < N; i++) {
      const p = P[i]; if (p.c !== c || (p.a > 0.7) !== !!band) continue;
      const b = eInOut(prog(t, TL.gather[0] + p.d, TL.gather[1] + p.d * 0.6));
      let [x1, y1] = posAt(i, tau1), [x0, y0] = posAt(i, tau0);
      if (Math.abs(x1 - x0) > W / 2 || Math.abs(y1 - y0) > H / 2) { x0 = x1; y0 = y1; }   // wrapped this frame: no streak across the screen
      const ang = p.ang + spin, tx = RING[0] + Math.cos(ang) * p.rr, ty = RING[1] + Math.sin(ang) * p.rr;
      x1 = lerp(x1, tx, b); y1 = lerp(y1, ty, b); x0 = lerp(x0, tx, b); y0 = lerp(y0, ty, b);
      g.moveTo(x0, y0); g.lineTo(x1 + 0.01, y1);
    }
    g.lineWidth = (band ? 3.2 : 2.2) * S; g.stroke();
  }
  // the lamp: a glow that grows as the ring forms, then breathes
  const formed = eOutCubic(prog(t, TL.gather[1] - 1.2, TL.formed + 0.4)), br = 1 + 0.12 * Math.sin((t - TL.formed) * 2.2);
  if (formed > 0) { glowDot(RING[0], RING[1], 330 * S * formed * br, C.glow, 0.55 * formed); glowDot(RING[0], RING[1], 120 * S * formed, '#FFF4D6', 0.5 * formed * br); }
  g.globalCompositeOperation = 'source-over';

  // top line
  const ta = 1 - prog(t, TL.topOut[0], TL.topOut[1]);
  if (ta > 0) { const sg = g.createLinearGradient(0, 220, 0, 380); sg.addColorStop(0, rgba(C.midnight, 0)); sg.addColorStop(0.5, rgba(C.midnight, 0.7 * ta)); sg.addColorStop(1, rgba(C.midnight, 0)); g.fillStyle = sg; g.fillRect(0, 220, W, 160);
    g.globalAlpha = ta * 0.9; txt('the mind is restless…', CX, 300, { size: 48 * S, weight: 600, color: C.ivory, ls: 1 }); g.globalAlpha = 1; }

  // verse over a soft scrim
  const vOut = 1 - prog(t, TL.verseOut[0], TL.verseOut[1]);
  const sa = prog(t, TL.verse - 0.3, TL.verse + 0.5) * vOut * (1 - 0.75 * warm);   // scrim thins as the ground warms, so it never reads as a dark blotch
  if (sa > 0) {
    const sg = g.createRadialGradient(CX, 600, 0, CX, 600, 560 * S); sg.addColorStop(0, rgba(C.midnight, 0.82 * sa)); sg.addColorStop(0.7, rgba(C.midnight, 0.6 * sa)); sg.addColorStop(1, rgba(C.midnight, 0));
    g.save(); g.translate(CX, 600); g.scale(1, 0.75); g.translate(-CX, -600); g.fillStyle = sg; g.fillRect(0, 0, W, H); g.restore();
    let li = -1, lastY = null;
    VL.forEach(q => { if (q.y !== lastY) { li++; lastY = q.y; }
      const k = eOutCubic(prog(t, TL.verse + li * TL.verseStep, TL.verse + li * TL.verseStep + 0.7)) * vOut; if (k <= 0) return;
      g.globalAlpha = k; txt(q.w, q.x, q.y + (1 - k) * 14 * S, { fam: 'noto', size: 58 * S, weight: 500, color: C.ivory, align: 'left', maxW: 2000 }); });
    g.globalAlpha = 1;
    const ck = eOutCubic(prog(t, TL.cite, TL.cite + 0.5)) * vOut;
    if (ck > 0) { g.globalAlpha = ck; txt('Bhagavad-gītā 6.34', CX, 820, { fam: 'cinzel', size: 42 * S, weight: 700, color: C.gold, ls: 2 }); g.globalAlpha = 1; }
  }

  // stillness line
  const lk = eOutCubic(prog(t, TL.line - 0.2, TL.line + 0.6));
  if (lk > 0) { g.globalAlpha = lk; txt('Remembrance steadies the mind.', CX, 1290 + (1 - lk) * 18 * S, { fam: 'cinzel', size: 58 * S, weight: 700, color: C.ivory, maxW: 960 * S }); g.globalAlpha = 1; }
  const sk = eOutCubic(prog(t, TL.site, TL.site + 0.5));
  if (sk > 0) { g.globalAlpha = sk; txt('islamvedas.com', CX, 1375, { size: 40 * S, weight: 700, color: C.glow, ls: 4 }); g.globalAlpha = 1; }
}

function score(K) {
  K.wind([[0.05, 0.16, 700], [2, 0.2, 1200], [4, 0.17, 900], [6, 0.1, 1000], [8.5, 0.09, 700], [10.4, 0.03, 300], [11, 0, 250]], -0.5);
  K.wind([[0.05, 0.13, 1500], [2.5, 0.18, 900], [5, 0.12, 1300], [8.5, 0.08, 800], [10.4, 0.02, 300], [11, 0, 250]], 0.5);
  TL.whooshes.forEach((at, i) => K.whoosh(at, 0.45, 0.5, 0.4, 250, 3000, [-0.6, 0.6, 0][i]));
  K.drone(0, 10.5, 38, 0.035, 0.2, 1.5);
  K.pad(0, 9.0, [38, 45, 50, 53, 56], 0.016, 0.3, 1.5, 900);             // dark, unresolved
  K.bell(TL.verse, hz(74), 0.3, 0, 0.5, 3); K.pluck(TL.verse, hz(62), 0.4); K.tick(TL.verse, 0.3, 2600);
  K.tick(TL.cite, 0.4, 3000); K.pluck(TL.cite, hz(69), 0.4);
  K.drop(TL.settle, 0.6, 440); K.tick(TL.settle, 0.25, 2200);                                             // particles begin to settle
  K.pad(10.2, TL.dur, [50, 57, 62, 66, 69], 0.024, 1.4, 1.6, 2000);       // warm D major
  K.drone(10.0, TL.dur, 38, 0.03, 1.5, 1.5);
  K.impactSoft(TL.formed, 0.7); [74, 78, 81, 86].forEach((m, i) => K.bell(TL.formed + i * 0.025, hz(m), 0.1, (i - 1.5) * 0.2, 0.6, 3));
  K.pluck(TL.line, hz(69), 0.3); K.pluck(TL.line + 0.14, hz(74), 0.26);   // confirm
  K.tick(TL.site, 0.22, 3400);
}

boot({
  id: 'E', duration: TL.dur, draw, score,
  setup() { const top = 600 - (VERSE_LINES.length - 1) * 80 * S / 2; VL = VERSE_LINES.flatMap((l, i) => layoutWords(l, { fam: 'noto', size: 58 * S, weight: 500 }, CX, top + i * 80 * S, 2000, 80 * S)); },
  marks: [TL.verse, TL.cite, TL.settle, TL.formed, TL.line, TL.site],
  shots: [{ id: 'chaos', start: 0, end: 5 }, { id: 'verse', start: 5, end: 8.5 }, { id: 'gather', start: 8.5, end: 12 }, { id: 'still', start: 12, end: 15 }],
});
