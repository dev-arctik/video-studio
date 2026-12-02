// src/films/B.js
// Brief B "Who am I?": a slammed hook, five false identities struck out on a 1.1 s beat, a held breath,
// then the two-scripture answer and "You already are." The question stays parked at the top as the HUD.
// @uses cinzel nunito noto icon
const IDS = ['I am my body.', 'I am my job.', 'I am my nation.', 'I am my family.', 'I am my religion.'];
const TL = {
  dur: 12, slam: 0.30, rise: [1.15, 1.45],
  ids: IDS.map((_, i) => +(1.4 + 1.1 * i).toFixed(2)), strike: 0.5, out: 0.85,
  none: 7.05, a1: 8.1, a2: 9.0, answersOut: [10.1, 10.4], already: 10.6, icon: 11.2, site: 11.45,
};
const CX = W / 2, MID = 880;
let ICON;

const DOTS = (() => { const r = rngFor('B-dots'); return Array.from({ length: 46 }, () => ({ x: r(), y: r(), s: 1.5 + r() * 2.5, p: r() * 6.3, v: 0.003 + r() * 0.008 })); })();
function background(t) {
  g.fillStyle = C.ivory; g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(CX, MID, 0, CX, MID, H * 0.7);
  gr.addColorStop(0, 'rgba(246,196,83,0.10)'); gr.addColorStop(1, 'rgba(201,151,58,0.04)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (const d of DOTS) {                               // faint drifting gold specks: never a dead frame
    const y = ((d.y - d.v * t) % 1 + 1) % 1 * H;
    g.globalAlpha = 0.18 + 0.12 * Math.sin(t * 1.5 + d.p); g.fillStyle = C.gold; g.beginPath(); g.arc(d.x * W, y, d.s * S, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

function header(t) {
  // 0 → 0.30: slam from 125 % to 100 %; then rise to a small header at the top that stays for the whole film
  const slam = eOutQuint(prog(t, 0, TL.slam)), rise = eInOut(prog(t, TL.rise[0], TL.rise[1]));
  const sc = lerp(1.25, 1, slam) * lerp(1, 0.5, rise) * (1 + 0.012 * Math.sin(t * 2.2) * (1 - rise));
  const y = lerp(MID - 40 * S, 330, rise);
  g.save(); g.translate(CX, y); g.scale(sc, sc); g.globalAlpha = lerp(0.6, 1, slam);
  txt('WHO AM I?', 0, 0, { fam: 'cinzel', size: 150 * S, weight: 900, color: C.ink, maxW: 940 * S / Math.max(sc, 1) });
  const ul = eOutCubic(prog(t, TL.slam, TL.slam + 0.5));
  g.strokeStyle = C.gold; g.lineWidth = 6 * S; g.beginPath(); g.moveTo(-300 * S * ul, 110 * S); g.lineTo(300 * S * ul, 110 * S); g.stroke();
  g.restore(); g.globalAlpha = 1;
  const flash = t >= TL.slam ? Math.exp(-(t - TL.slam) * 6) : 0;   // gold bloom on the hit
  if (flash > 0.01) glowDot(CX, MID - 40 * S, 520 * S, C.glow, 0.5 * flash);
}

function identities(t) {
  TL.ids.forEach((at, i) => {
    if (t < at || t > at + 1.15) return;
    const inK = eOutCubic(prog(t, at, at + 0.22)), outK = eInCubic(prog(t, at + TL.out, at + 1.1));
    const dx = (1 - inK) * 140 * S - outK * 220 * S, a = inK * (1 - outK);
    g.globalAlpha = a;
    const size = txt(IDS[i], CX + dx, MID, { size: 96 * S, weight: 800, color: C.ink });
    g.font = fontStr('nunito', size, 800); const w = g.measureText(IDS[i]).width;
    const st = eOutCubic(prog(t, at + TL.strike, at + TL.strike + 0.18));    // gold strike-through
    if (st > 0) { g.strokeStyle = C.gold; g.lineWidth = 9 * S; g.beginPath(); g.moveTo(CX + dx - w / 2 - 14 * S, MID + 4 * S); g.lineTo(CX + dx - w / 2 - 14 * S + (w + 28 * S) * st, MID + 4 * S); g.stroke(); }
    g.globalAlpha = 1;
  });
  // five-dot counter under the line: one fills per identity, then they dissolve into the empty beat
  const fade = 1 - prog(t, 6.9, 7.4);
  if (t > TL.rise[0] && fade > 0) for (let i = 0; i < 5; i++) {
    const x = CX + (i - 2) * 46 * S, y = 1010, on = pop(t, TL.ids[i] + TL.strike, 0.3);
    g.globalAlpha = fade * prog(t, TL.rise[0], TL.rise[1]);
    g.strokeStyle = C.gold; g.lineWidth = 3 * S; g.beginPath(); g.arc(x, y, 10 * S, 0, 7); g.stroke();
    if (on > 0) { g.fillStyle = C.gold; g.beginPath(); g.arc(x, y, 10 * S * on, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1;
}

function emptyBeat(t) {
  const a = fadeIO(t, TL.none, 8.05, 0.35);
  if (a <= 0) return;
  g.globalAlpha = a; txt('None of these is the answer.', CX, MID, { fam: 'noto', size: 50 * S, weight: 400, color: C.ink });
  g.globalAlpha = 1;
  glowDot(CX, MID + 90 * S, (30 + 10 * Math.sin(t * 4)) * S, C.gold, 0.5 * a);
}

// the Gita answer uses a deeper gold (#A87A26) than brand gold so it reads on ivory
function answers(t) {
  const out = 1 - eInOut(prog(t, TL.answersOut[0], TL.answersOut[1]));
  [[TL.a1, '“You are the servant of Allah.”', '— the Qur’an', C.teal, 760, 'cinzel'],
   [TL.a2, '“You are the servant of Kṛṣṇa.”', '— the Gītā', '#A87A26', 1000, 'cinzel']].forEach(([at, q, who, col, y]) => {
    const k = eOutCubic(prog(t, at, at + 0.45)); if (k <= 0 || out <= 0) return;
    g.globalAlpha = k * out;
    txt(q, CX, y + (1 - k) * 30 * S, { size: 60 * S, weight: 800, color: col, maxW: 960 * S });
    txt(who, CX, y + 78 * S + (1 - k) * 30 * S, { fam: 'cinzel', size: 42 * S, weight: 700, color: col, ls: 2 });
    g.globalAlpha = 1;
  });
  // a gold hairline grows between the two answers once both are present
  const l = eOutCubic(prog(t, TL.a2, TL.a2 + 0.6)) * out;
  if (l > 0) { g.strokeStyle = rgba(C.gold, 0.8); g.lineWidth = 3 * S; g.beginPath(); g.moveTo(CX - 160 * S * l, 900); g.lineTo(CX + 160 * S * l, 900); g.stroke(); }
}

function close(t) {
  const k = eOutCubic(prog(t, TL.already - 0.15, TL.already + 0.4)); if (k <= 0) return;
  g.globalAlpha = k; txt('You already are.', CX, 800 + (1 - k) * 24 * S, { fam: 'cinzel', size: 84 * S, weight: 700, color: C.ink }); g.globalAlpha = 1;
  const ic = pop(t, TL.icon, 0.45);
  if (ic > 0) {
    const r = 105 * S * ic, y = 1010;
    glowDot(CX, y, r * 1.8, C.glow, 0.35);
    g.save(); g.beginPath(); g.arc(CX, y, r * 0.98, 0, 7); g.clip(); g.drawImage(ICON, CX - r, y - r, 2 * r, 2 * r); g.restore();
  }
  const sk = eOutCubic(prog(t, TL.site, TL.site + 0.4));
  if (sk > 0) { g.globalAlpha = sk; txt('islamvedas.com', CX, 1180 + (1 - sk) * 14 * S, { size: 42 * S, weight: 700, color: C.teal, ls: 3 }); g.globalAlpha = 1; }
}

function draw(t) { background(t); header(t); identities(t); emptyBeat(t); answers(t); close(t); }

function score(K) {
  K.whoosh(TL.slam, 0.5, 0.3, 0.2, 400, 3200);                          // the hook starts moving at frame 0
  K.impact(TL.slam, 1.0); K.tick(TL.slam, 0.3, 1600);
  K.pad(0.2, 7.0, [45, 52, 59, 60, 64], 0.02, 0.8, 0.7, 1400);          // A minor add9: unresolved, searching
  K.drone(0.0, 7.0, 33, 0.03, 0.4, 0.8);
  const notes = [69, 72, 74, 76, 79];
  TL.ids.forEach((at, i) => {
    K.thump(at, 0.45); K.tick(at, 0.25, 3600, 0.3);                     // every change on the beat
    K.drop(at + TL.strike, 0.3, hz(notes[i] - 12) * 2, -0.2);           // the strike-through falls
  });
  K.bell(TL.none, hz(81), 0.07, 0, 0.6, 2.5);                           // near silence
  K.pad(7.95, 10.6, [48, 55, 60, 64, 67], 0.022, 0.6, 0.6, 2000);       // C major: the answer
  K.pad(10.4, TL.dur, [53, 60, 64, 69, 72], 0.022, 0.4, 1.2, 2200);     // F maj7 to close
  [[TL.a1, 72], [TL.a2, 76]].forEach(([at, m]) => { K.pluck(at, hz(m), 0.3, -0.15); K.pluck(at + 0.12, hz(m + 7), 0.22, 0.15); K.impactSoft(at, 0.25); });
  [72, 76, 79, 84].forEach((m, i) => K.bell(TL.already + i * 0.03, hz(m), 0.1));
  K.pluck(TL.already, hz(60), 0.25);
  K.pop(TL.icon, 0.4, 660); K.tick(TL.site, 0.22, 3000);
}

boot({
  id: 'B', duration: TL.dur, draw, score,
  images: { icon: ASSETS.icon }, setup(im) { ICON = im.icon; },
  marks: [TL.slam, ...TL.ids, ...TL.ids.map(a => +(a + TL.strike).toFixed(2)), TL.none, TL.a1, TL.a2, TL.already, TL.icon, TL.site],
  shots: [{ id: 'hook', start: 0, end: 1.2 }, { id: 'identities', start: 1.2, end: 7.0 }, { id: 'empty', start: 7.0, end: 8.0 },
          { id: 'answer', start: 8.0, end: 10.5 }, { id: 'close', start: 10.5, end: 12 }],
});
