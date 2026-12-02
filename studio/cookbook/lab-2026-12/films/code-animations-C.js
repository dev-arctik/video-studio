// src/films/C.js
// Brief C "The Coverings of the Soul": an explainer diagram that wraps a point of light in two rings, with a fixed
// two-column legend (Qur'an terms left in teal, Gita terms right in gold) joined to each layer by gold elbow leaders.
// @uses cinzel nunito noto
const TL = {
  dur: 15, light: 0.4,
  rows: [ // [left term, right term, subtitle, left at, right at, subtitle at]
    ['rūḥ', 'ātmā', 'the soul', 1.7, 2.1, 2.5],
    ['nafs', 'subtle body', 'mind, intelligence, false ego', 5.5, 5.9, 6.3],
    ['jasad', 'gross body', 'the physical body', 9.0, 9.4, 9.8],
  ],
  ring1: [4.5, 5.2], ring2: [8.0, 8.7], pulses: [11.6, 12.2, 12.8], close: 13.6, site: 14.2,
};
const CX = W / 2, CY = 655, R = [24, 172, 262];
const ROW_Y = [985, 1100, 1215];
// leader targets on each layer (angle in degrees, measured on the left; mirrored on the right) and elbow x offsets
const TARGET_DEG = [180, 200, 215], ELBOW_DX = [240, 360, 420];   // wide enough that every leader leaves its word with a visible run
function targetPt(i, side) {                            // side -1 = left, +1 = right
  const a = TARGET_DEG[i] * Math.PI / 180, dx = Math.cos(a) * R[i], dy = Math.sin(a) * R[i];   // cos(180+)<0 → left of centre
  return [CX + (side < 0 ? dx : -dx), CY + dy];
}

const TICKS = Array.from({ length: 72 }, (_, i) => i / 72 * Math.PI * 2);
function background(t) {
  g.fillStyle = C.sand; g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(CX, CY, 0, CX, CY, 700 * S);
  gr.addColorStop(0, 'rgba(246,196,83,0.16)'); gr.addColorStop(1, 'rgba(247,241,229,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // faint construction geometry (SKILL "detail density"): a slowly turning tick ring and crosshair hairlines
  g.save(); g.translate(CX, CY); g.rotate(t * 0.03); g.strokeStyle = rgba(C.gold, 0.35); g.lineWidth = 1.5 * S;
  for (const a of TICKS) { const r0 = 284 * S, r1 = (a * 72 / (Math.PI * 2)) % 6 < 0.5 ? 304 * S : 294 * S; g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke(); }
  g.restore();
  g.strokeStyle = rgba(C.gold, 0.18); g.lineWidth = 1 * S; g.setLineDash([6 * S, 10 * S]);
  g.beginPath(); g.moveTo(CX - 340 * S, CY); g.lineTo(CX + 340 * S, CY); g.moveTo(CX, CY - 340 * S); g.lineTo(CX, CY + 340 * S); g.stroke(); g.setLineDash([]);
}

const pulseAt = (t, i) => { const at = TL.pulses[2 - i]; return t >= at ? Math.exp(-(t - at) * 3.2) : 0; };   // outer (2) first, light (0) last

function diagram(t) {
  // outer ring: jasad / gross body (ink, thin)
  const r2 = eOutBack(prog(t, TL.ring2[0], TL.ring2[1]), 0.8);
  if (r2 > 0) {
    const p = pulseAt(t, 2), r = R[2] * S * r2;
    g.fillStyle = rgba(C.ink, 0.035); g.beginPath(); g.arc(CX, CY, r, 0, 7); g.fill();
    g.strokeStyle = rgba(C.ink, 0.8); g.lineWidth = (3 + 5 * p) * S; g.stroke();
    if (p > 0.01) { g.strokeStyle = rgba(C.ink, 0.4 * p); g.lineWidth = 2 * S; g.beginPath(); g.arc(CX, CY, r + (1 - p) * 120 * S, 0, 7); g.stroke(); }
  }
  // inner ring: nafs / subtle body (peacock, semi-transparent)
  const r1 = eOutBack(prog(t, TL.ring1[0], TL.ring1[1]), 0.8);
  if (r1 > 0) {
    const p = pulseAt(t, 1), r = R[1] * S * r1;
    g.fillStyle = rgba(C.peacock, 0.20 + 0.15 * p); g.beginPath(); g.arc(CX, CY, r, 0, 7); g.fill();
    g.strokeStyle = rgba(C.peacock, 0.75); g.lineWidth = (5 + 5 * p) * S; g.stroke();
    if (p > 0.01) { g.strokeStyle = rgba(C.peacock, 0.5 * p); g.lineWidth = 3 * S; g.beginPath(); g.arc(CX, CY, r + (1 - p) * 100 * S, 0, 7); g.stroke(); }
  }
  // the light (glow): pops in, breathes, flares on the last pulse
  const lk = pop(t, TL.light, 0.5);
  if (lk > 0) {
    const p = pulseAt(t, 0), br = 1 + 0.08 * Math.sin(t * 2.4);
    glowDot(CX, CY, (110 + 120 * p) * S * lk * br, C.glow, 0.9);
    g.fillStyle = '#FFF4D6'; g.beginPath(); g.arc(CX, CY, R[0] * S * lk * (1 + 0.3 * p), 0, 7); g.fill();
  }
}

function legend(t) {
  TL.rows.forEach(([lt, rt, sub, la, ra, sa], i) => {
    const y = ROW_Y[i];
    [[lt, la, -1, C.teal], [rt, ra, 1, C.gold]].forEach(([word, at, side, col]) => {
      const k = eOutCubic(prog(t, at, at + 0.4)); if (k <= 0) return;
      const ax = CX + side * 40 * S;
      g.globalAlpha = k;
      txt(word, ax + side * (1 - k) * 30 * S, y, { fam: 'noto', size: 48 * S, weight: 700, color: col, align: side < 0 ? 'right' : 'left' });
      g.globalAlpha = 1;
      // gold elbow leader: out from the word, along its own lane, up, then in to the layer
      g.font = fontStr('noto', 48 * S, 700); const w = g.measureText(word).width;
      const x0 = ax + side * (w + 16 * S), ex = CX + side * ELBOW_DX[i] * S, [tx, ty] = targetPt(i, side);
      const lk = eInOut(prog(t, at + 0.15, at + 0.95));
      if (lk > 0) {
        g.strokeStyle = rgba(C.gold, 0.9); g.lineWidth = 2.5 * S;
        partialPath([[x0, y], [ex, y], [ex, ty], [tx, ty]], lk);
        if (lk >= 1) { g.fillStyle = C.gold; g.beginPath(); g.arc(tx, ty, 6 * S, 0, 7); g.fill(); }
      }
    });
    const sk = eOutCubic(prog(t, sa, sa + 0.4));
    if (sk > 0) { g.globalAlpha = sk * 0.85; txt(sub, CX, y + 50 * S, { size: 36 * S, weight: 600, color: C.ink }); g.globalAlpha = 1; }
    // centre diamond marks the row
    const dk = pop(t, la, 0.4);
    if (dk > 0) { g.save(); g.translate(CX, y); g.rotate(Math.PI / 4); g.scale(dk, dk); g.fillStyle = C.gold; g.fillRect(-7 * S, -7 * S, 14 * S, 14 * S); g.restore(); }
  });
}

function titleAndClose(t) {
  const tk = 0.7 + 0.3 * eOutCubic(prog(t, 0, 0.6));               // readable at frame 0, settles in
  g.globalAlpha = tk; txt('THE COVERINGS OF THE SOUL', CX, 268 + (1 - tk) * 40 * S, { fam: 'cinzel', size: 50 * S, weight: 700, color: C.ink, ls: 3, maxW: 960 * S }); g.globalAlpha = 1;
  const ul = eOutCubic(prog(t, 0.1, 1.0));
  g.strokeStyle = C.gold; g.lineWidth = 3 * S; g.beginPath(); g.moveTo(CX - 200 * S * ul, 312); g.lineTo(CX + 200 * S * ul, 312); g.stroke();
  const ck = eOutCubic(prog(t, TL.close - 0.2, TL.close + 0.4));
  if (ck > 0) {
    g.strokeStyle = C.gold; g.lineWidth = 3 * S; g.beginPath(); g.moveTo(CX - 440 * S * ck, 1302); g.lineTo(CX + 440 * S * ck, 1302); g.stroke();
    g.globalAlpha = ck;
    txt('The vocabulary differs.', CX, 1350 + (1 - ck) * 20 * S, { size: 50 * S, weight: 800, color: C.teal });
    txt('The structure is the same.', CX, 1410 + (1 - ck) * 20 * S, { size: 50 * S, weight: 800, color: C.ink });
    g.globalAlpha = 1;
  }
  const sk = eOutCubic(prog(t, TL.site, TL.site + 0.4));
  if (sk > 0) { g.globalAlpha = sk; txt('islamvedas.com', CX, 1470, { size: 36 * S, weight: 700, color: C.gold, ls: 3 }); g.globalAlpha = 1; }
}

function draw(t) { background(t); diagram(t); legend(t); titleAndClose(t); }

function score(K) {
  K.drone(0, TL.dur, 38, 0.03, 0.6, 1.5);
  K.pad(1.3, 4.9, [50, 57, 62, 64, 69], 0.02, 1.0);                  // D sus2: the soul
  K.pad(4.4, 8.3, [47, 54, 59, 62, 66], 0.02);                       // Bm7: the subtle covering
  K.pad(7.9, 11.8, [43, 50, 55, 59, 66], 0.02);                      // G maj7: the gross covering
  K.pad(11.4, 13.8, [45, 52, 57, 59, 64], 0.02, 0.6, 0.5);           // A sus: the pulse, unresolved
  K.pad(13.5, TL.dur, [50, 57, 62, 66, 69, 74], 0.024, 0.3, 1.4);    // D major: the same structure
  K.pop(TL.light, 0.45, 880); K.bell(TL.light, hz(86), 0.08);
  TL.rows.forEach(([, , , la, ra, sa], i) => {
    K.tick(la, 0.3, 2800, -0.4); K.pluck(la, hz([74, 71, 69][i]), 0.16, -0.4);
    K.tick(ra, 0.3, 3400, 0.4); K.pluck(ra, hz([78, 76, 74][i]), 0.16, 0.4);
    K.tick(sa, 0.18, 4200);
  });
  K.drop(TL.ring1[1], 0.4, 480); K.drop(TL.ring2[1], 0.45, 360);    // each ring lands
  K.whoosh(TL.pulses[0], 0.4, 0.5, 0.3, 300, 2200);
  TL.pulses.forEach((at, i) => K.pluck(at, hz([57, 62, 69][i]), 0.3));   // outer → inner climbs toward the soul
  K.bell(TL.pulses[2], hz(81), 0.12);
  K.impact(TL.close, 0.85); K.tick(TL.close, 0.3, 1800);
  K.pop(TL.site, 0.35, 700);
}

boot({
  id: 'C', duration: TL.dur, draw, score,
  marks: [TL.light, ...TL.rows.flatMap(r => r.slice(3)), TL.ring1[1], TL.ring2[1], ...TL.pulses, TL.close, TL.site],
  shots: [{ id: 'title', start: 0, end: 1.5 }, { id: 'soul', start: 1.5, end: 4.5 }, { id: 'subtle', start: 4.5, end: 8.0 },
          { id: 'gross', start: 8.0, end: 11.5 }, { id: 'pulse', start: 11.5, end: 13.5 }, { id: 'close', start: 13.5, end: 15 }],
});
