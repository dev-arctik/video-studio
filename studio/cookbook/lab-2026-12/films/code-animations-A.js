// src/films/A.js
// Brief A "In need": a gold line draws, becomes the divider, then the thread that strings both verses like pearls,
// and finally the underline of "Two scriptures. One thread." One persistent object, never cut (SKILL second reference).
// @uses cinzel nunito
const QURAN = 'O mankind, you are those in need of Allah, while Allah is the Free of need, the Praiseworthy.';
const GITA = 'Everything rests upon Me, as pearls are strung on a thread.';
const TL = {
  dur: 15, lineDraw: [0.05, 1.3], divider: [1.3, 1.9],
  qPanel: 1.6, qWords: [1.75, 0.17], qCite: 5.3,
  gPanel: 6.05, gWords: [6.25, 0.27], gCite: 9.6,
  dim: [10.4, 10.9], thread: [10.55, 12.0], pearls: [], connect: 12.0,
  morph: [12.35, 12.95], close: 13.0, site: 13.7,
};
const CX = W / 2, DIV_Y = 880;
const QP = { y0: 340, y1: 850 }, GP = { y0: 910, y1: 1420 };
let QW, GWd;                                            // word layouts, built once fonts are loaded
const VS = 62 * S, VL = 84 * S;                         // verse type size and line height

// the thread: a gentle S-curve through both panels; pearls sit on it
const threadPt = u => [CX + 300 * Math.sin(u * Math.PI * 2.0 + 0.3) * Math.sin(u * Math.PI), lerp(360, 1400, u)];
const PEARL_U = [0.10, 0.25, 0.36, 0.55, 0.68, 0.82];   // chosen so no pearl sits on a citation line
PEARL_U.forEach(u => TL.pearls.push(+(lerp(TL.thread[0], TL.thread[1], u)).toFixed(3)));
const lineEnd = u => [lerp(180, 900, u), 990];          // where the thread lies once it becomes the underline

const MOTES = (() => { const r = rngFor('A-motes'); return Array.from({ length: 70 }, () => ({ x: r(), y: r(), s: 1 + r() * 2.2, v: 0.004 + r() * 0.012, a: 0.06 + r() * 0.18, p: r() * 6.3 })); })();

function background(t) {
  g.fillStyle = C.midnight; g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(CX, DIV_Y, 0, CX, DIV_Y, H * 0.75);
  gr.addColorStop(0, 'rgba(21,88,102,0.35)'); gr.addColorStop(1, 'rgba(14,34,53,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (const m of MOTES) {                              // slow rising gold dust keeps every frame alive
    const y = ((m.y - m.v * t) % 1 + 1) % 1 * H, x = m.x * W + 14 * Math.sin(t * 0.6 + m.p);
    g.globalAlpha = m.a * (0.7 + 0.3 * Math.sin(t * 1.3 + m.p)); g.fillStyle = C.glow; g.beginPath(); g.arc(x, y, m.s * S, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

function panel(y0, y1, color, k, a) {                   // tinted rounded panel that opens from its centre line
  if (k <= 0) return; const cy = (y0 + y1) / 2, h = (y1 - y0) * eOutCubic(k);
  const gr = g.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  gr.addColorStop(0, rgba(color, 0.30 * a)); gr.addColorStop(1, rgba(color, 0.12 * a));
  g.fillStyle = gr; g.beginPath(); g.roundRect(SAFE.x, cy - h / 2, W - 2 * SAFE.x, h, 28 * S); g.fill();
  g.strokeStyle = rgba(color, 0.55 * a); g.lineWidth = 2 * S; g.stroke();
}

function words(layout, start, step, t, color, a) {
  layout.forEach((q, i) => {
    const k = eOutCubic(prog(t, start + i * step, start + i * step + 0.45)); if (k <= 0) return;
    g.globalAlpha = a * k; txt(q.w, q.x, q.y + (1 - k) * 18 * S, { size: VS, weight: 600, color, align: 'left', maxW: 2000 });
  });
  g.globalAlpha = 1;
}

function draw(t) {
  background(t);
  const textA = 1 - 0.45 * eInOut(prog(t, TL.dim[0], TL.dim[1])) - 0.55 * eInOut(prog(t, TL.morph[0], TL.morph[1]));   // verses leave fully for the closing line

  // top label: readable from frame 0, fades as the closing line takes over
  g.globalAlpha = (0.75 + 0.25 * prog(t, 0, 0.4)) * (1 - 0.6 * prog(t, TL.morph[0], TL.morph[1]));
  txt('THE QUR’AN · THE GĪTĀ', CX, 280, { fam: 'cinzel', size: 40 * S, weight: 700, color: C.gold, ls: 6 });
  g.globalAlpha = 1;

  // the gold line: draws down the centre, then folds into the horizontal divider
  const dl = eInOut(prog(t, TL.lineDraw[0], TL.lineDraw[1])), fold = eInOut(prog(t, TL.divider[0], TL.divider[1]));
  if (fold < 1) {
    const top = lerp(330, DIV_Y, fold), bot = lerp(330, 1440, dl) * (1 - fold) + DIV_Y * fold;
    g.strokeStyle = C.gold; g.lineWidth = 3 * S; g.beginPath(); g.moveTo(CX, top); g.lineTo(CX, Math.max(top, bot)); g.stroke();
    if (dl < 1) glowDot(CX, bot, 60 * S, C.glow, 0.9);
  }
  if (fold > 0) {
    const half = 330 * S * fold * (1 - eInOut(prog(t, TL.thread[0], TL.thread[0] + 0.5)));
    g.strokeStyle = rgba(C.gold, 0.85); g.lineWidth = 2 * S; g.beginPath(); g.moveTo(CX - half, DIV_Y); g.lineTo(CX + half, DIV_Y); g.stroke();
    glowDot(CX, DIV_Y, 26 * S, C.glow, 0.8 * fold);
  }

  // Qur'an half (teal)
  panel(QP.y0, QP.y1, C.teal, prog(t, TL.qPanel - 0.1, TL.qPanel + 0.45), textA);
  words(QW, TL.qWords[0], TL.qWords[1], t, C.ivory, textA);
  { const k = pop(t, TL.qCite); if (k > 0) { g.globalAlpha = textA; txt('Qur’an 35:15', CX, 790, { fam: 'cinzel', size: 40 * S * k, weight: 700, color: C.gold, ls: 2 }); g.globalAlpha = 1; } }

  // Gita half (gold)
  panel(GP.y0, GP.y1, C.gold, prog(t, TL.gPanel - 0.1, TL.gPanel + 0.45), textA);
  words(GWd, TL.gWords[0], TL.gWords[1], t, C.ivory, textA);
  { const k = pop(t, TL.gCite); if (k > 0) { g.globalAlpha = textA; txt('Bhagavad-gītā 7.7', CX, 1340, { fam: 'cinzel', size: 40 * S * k, weight: 700, color: C.gold, ls: 2 }); g.globalAlpha = 1; } }

  // the thread through both halves, with pearls; then it lies down as the underline of the closing line
  const th = eInOut(prog(t, TL.thread[0], TL.thread[1])), mo = eInOut(prog(t, TL.morph[0], TL.morph[1]));
  if (th > 0) {
    const N = 120, pts = []; for (let i = 0; i <= N; i++) { const u = i / N, a = threadPt(u), b = lineEnd(u); pts.push([lerp(a[0], b[0], mo), lerp(a[1], b[1], mo)]); }
    const shimmer = 0.85 + 0.15 * Math.sin(t * 3);
    g.strokeStyle = rgba(C.glow, 0.25 * shimmer); g.lineWidth = 10 * S; partialPath(pts, th);
    g.strokeStyle = C.gold; g.lineWidth = 3 * S; partialPath(pts, th);
    const conn = Math.exp(-Math.max(0, t - TL.connect) * 2.5) * (t >= TL.connect ? 1 : 0);
    PEARL_U.forEach((u, i) => {
      const k = pop(t, TL.pearls[i], 0.4); if (k <= 0) return;
      const a = threadPt(u), b = lineEnd(u), x = lerp(a[0], b[0], mo), y = lerp(a[1], b[1], mo);
      glowDot(x, y, (40 + 40 * conn) * S, C.glow, 0.6);
      g.fillStyle = C.ivory; g.beginPath(); g.arc(x, y, 11 * S * k, 0, 7); g.fill();
      g.strokeStyle = C.gold; g.lineWidth = 2 * S; g.stroke();
    });
    if (th < 1) { const hp = pts[Math.round(th * N)]; glowDot(hp[0], hp[1], 50 * S, C.glow, 0.9); }
  }

  // closing line + site
  const k1 = eOutCubic(prog(t, TL.close - 0.05, TL.close + 0.45));   // starts once the verses have gone, so nothing ghosts under it
  if (k1 > 0) {
    const sc = 1 + 0.08 * (1 - k1);
    g.save(); g.translate(CX, 870); g.scale(sc, sc); g.globalAlpha = k1;
    txt('Two scriptures.', 0, -50 * S, { fam: 'cinzel', size: 72 * S, weight: 700, color: C.ivory });
    txt('One thread.', 0, 45 * S, { fam: 'cinzel', size: 72 * S, weight: 700, color: C.glow });
    g.restore(); g.globalAlpha = 1;
  }
  const k2 = eOutCubic(prog(t, TL.site, TL.site + 0.5));
  if (k2 > 0) { g.globalAlpha = k2; txt('islamvedas.com', CX, 1075 + (1 - k2) * 16 * S, { size: 40 * S, weight: 700, color: C.gold, ls: 3 }); g.globalAlpha = 1; }
}

function score(K) {
  K.drone(0, TL.dur, 38, 0.035, 1.0, 1.5);                              // D2 bed for the whole film
  K.pad(0.0, 6.4, [50, 57, 62, 64, 69], 0.022, 1.0);                     // D add9
  K.pad(6.0, 10.7, [47, 54, 62, 64, 66], 0.022);                         // Bm add11
  K.pad(10.4, 13.2, [43, 50, 57, 62, 66], 0.022);                        // G maj9
  K.pad(12.9, TL.dur, [50, 57, 62, 66, 69, 74], 0.024, 0.4, 1.6);        // home: D major
  K.bell(TL.lineDraw[0], hz(74), 0.16, 0, 0.5);                          // line starts
  K.pluck(TL.lineDraw[1], hz(62), 0.35); K.tick(TL.lineDraw[1], 0.2, 2400);                                  // line lands, folds into the divider
  K.whoosh(TL.qPanel, 0.35, 0.45, 0.4, 300, 2400, -0.3);                 // verse blocks enter
  K.whoosh(TL.gPanel, 0.35, 0.45, 0.4, 260, 2000, 0.3);
  const penta = [62, 64, 66, 69, 71, 74, 76, 78, 81];                    // D major pentatonic, one soft note per word
  QW.forEach((_, i) => K.bell(TL.qWords[0] + i * TL.qWords[1], hz(penta[(i * 3) % 9] + 12), 0.05, -0.35, 0.5, 1.2));
  GWd.forEach((_, i) => K.bell(TL.gWords[0] + i * TL.gWords[1], hz(penta[(i * 2) % 9]), 0.06, 0.35, 0.5, 1.4));
  K.tick(TL.qCite, 0.3, 3000, -0.2); K.bell(TL.qCite, hz(81), 0.12);    // citations
  K.tick(TL.gCite, 0.3, 2600, 0.2); K.bell(TL.gCite, hz(78), 0.12);
  TL.pearls.forEach((at, i) => { const n = [69, 71, 74, 76, 78, 81][i]; K.pluck(at, hz(n), 0.22, i % 2 ? 0.25 : -0.25); K.bell(at, hz(n + 12), 0.1); });   // a crisp pluck per pearl
  K.impactSoft(TL.connect, 0.6); K.bell(TL.connect, hz(86), 0.1);        // thread connects both halves
  K.whoosh(TL.close - 0.12, 0.22, 0.6, 0.12);                           // whoosh into the line, peak just before it lands
  K.impact(TL.close, 0.85); K.tick(TL.close, 0.35, 1800); K.bell(TL.close, hz(74), 0.18); K.bell(TL.close, hz(78), 0.12); K.bell(TL.close, hz(81), 0.1);
  K.pop(TL.site, 0.4, 700); K.tick(TL.site, 0.2, 3500);
}

boot({
  id: 'A', duration: TL.dur, draw, score,
  setup() {
    // centre each verse block vertically in the space above its citation
    const lay = (str, mid) => { const L = layoutWords(str, { size: VS, weight: 600 }, CX, 0, 900 * S, VL); const top = mid - (L.lines - 1) * VL / 2; L.forEach(q => q.y += top); return L; };
    QW = lay(QURAN, 555); GWd = lay(GITA, 1110);
  },
  marks: [TL.lineDraw[0], TL.lineDraw[1], TL.qCite, TL.gCite, ...TL.pearls, TL.connect, TL.close, TL.site],
  shots: [{ id: 'intro', start: 0, end: 1.5 }, { id: 'quran', start: 1.5, end: 6.0 }, { id: 'gita', start: 6.0, end: 10.5 },
          { id: 'thread', start: 10.5, end: 12.5 }, { id: 'close', start: 12.5, end: 15 }],
});
