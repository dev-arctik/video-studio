// src/films/D.js
// Brief D "Logo reveal": gold jali geometry assembles, spins and contracts onto the roundel's rim, flashes into the
// Lattice Roundel logo (the one big impact at 5.0 s), holds with a light sweep, then the ISLAM · VEDAS wordmark.
// @uses cinzel nunito noto logo
const TL = {
  dur: 12, circle: [0.0, 1.1], edges: Array.from({ length: 8 }, (_, i) => +(0.4 + 0.25 * i).toFixed(2)), edgeDur: 0.45,
  octagon: [1.6, 2.6], rosette: [2.3, 3.3], spokes: [2.6, 3.4], ticks: [0.4, 1.15, 1.9, 2.65, 3.2],
  converge: [3.5, 5.0], flash: 5.0, settle: 0.8, sweep: [5.6, 7.4], lift: [8.3, 8.9], word: 8.6, tag: 9.4, site: 10.2,
};
const CX = W / 2, CY0 = 760, LOGO = 640 * S, RIM = 0.455 * LOGO, R0 = 400 * S;
let IMG;

// one construction figure in local units where the outer circle has radius 1
function figure(t, alpha, lw) {
  g.strokeStyle = rgba(C.gold, alpha); g.lineWidth = lw;
  const c = eInOut(prog(t, TL.circle[0], TL.circle[1]));
  if (c > 0) { g.beginPath(); g.arc(0, 0, 1, -Math.PI / 2, -Math.PI / 2 + c * Math.PI * 2); g.stroke(); }
  // 8-point star: two squares at radius 0.9, edges drawn one by one
  for (let i = 0; i < 8; i++) {
    const k = eInOut(prog(t, TL.edges[i], TL.edges[i] + TL.edgeDur)); if (k <= 0) continue;
    const sq = i % 2, j = i >> 1, a0 = sq * Math.PI / 4 + j * Math.PI / 2 + Math.PI / 4, a1 = a0 + Math.PI / 2, r = 0.9;
    const p0 = [Math.cos(a0) * r, Math.sin(a0) * r], p1 = [Math.cos(a1) * r, Math.sin(a1) * r];
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k)); g.stroke();
  }
  const o = eInOut(prog(t, TL.octagon[0], TL.octagon[1]));
  if (o > 0) { const pts = Array.from({ length: 9 }, (_, i) => { const a = i * Math.PI / 4 + Math.PI / 8; return [Math.cos(a) * 0.5, Math.sin(a) * 0.5]; }); partialPath(pts, o); }
  const ro = eInOut(prog(t, TL.rosette[0], TL.rosette[1]));
  if (ro > 0) for (let i = 0; i < 8; i++) {           // rosette: eight arcs through the centre, the jali petal motif
    const a = i * Math.PI / 4, cx = Math.cos(a) * 0.32, cy = Math.sin(a) * 0.32;
    g.beginPath(); g.arc(cx, cy, 0.32, a + Math.PI - Math.PI * 0.55 * ro, a + Math.PI + Math.PI * 0.55 * ro); g.stroke();
  }
  const sp = eInOut(prog(t, TL.spokes[0], TL.spokes[1]));
  if (sp > 0) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; g.beginPath(); g.moveTo(Math.cos(a) * 0.5, Math.sin(a) * 0.5); g.lineTo(Math.cos(a) * lerp(0.5, 0.97, sp), Math.sin(a) * lerp(0.5, 0.97, sp)); g.stroke(); }
}

// faint tiled lattice of small 8-point stars, slowly turning: present from frame 0 to the last frame
const TILE = 180 * S;
function lattice(t, a) {
  g.save(); g.translate(CX, CY0); g.rotate(t * 0.02); g.strokeStyle = rgba(C.gold, a); g.lineWidth = 1.5 * S;
  for (let iy = -7; iy <= 7; iy++) for (let ix = -4; ix <= 4; ix++) {
    const x = ix * TILE + (iy % 2 ? TILE / 2 : 0), y = iy * TILE * 0.866;
    for (const rot of [0, Math.PI / 4]) { g.beginPath(); for (let k = 0; k < 4; k++) { const an = rot + k * Math.PI / 2 + Math.PI / 4; const px = x + Math.cos(an) * 40 * S, py = y + Math.sin(an) * 40 * S; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.stroke(); }
  }
  g.restore();
}

function draw(t) {
  g.fillStyle = C.midnight; g.fillRect(0, 0, W, H);
  const lift = eInOut(prog(t, TL.lift[0], TL.lift[1])), CY = lerp(CY0, 690, lift), ls = lerp(1, 0.86, lift);
  const vg = g.createRadialGradient(CX, CY, 0, CX, CY, 900 * S);
  vg.addColorStop(0, 'rgba(21,88,102,0.45)'); vg.addColorStop(1, 'rgba(14,34,53,0)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  lattice(t, 0.07);

  // construction geometry: draws, then spins faster and contracts onto the rim; after the flash a faint ghost remains
  const cv = prog(t, TL.converge[0], TL.converge[1]), spin = 0.15 * t + 5.5 * Math.pow(cv, 3), sc = lerp(R0, RIM, eInCubic(cv));
  const geoA = t < TL.flash ? 0.9 : 0.12;
  g.save(); g.translate(CX, CY); g.rotate(spin); g.scale(t < TL.flash ? sc : RIM * 1.35 * ls, t < TL.flash ? sc : RIM * 1.35 * ls);
  if (t < TL.flash) { g.globalCompositeOperation = 'lighter'; figure(t, 0.25 * (1 + cv), 9 * S / sc); g.globalCompositeOperation = 'source-over'; }
  figure(t, geoA, 2.6 * S / (t < TL.flash ? sc : RIM * 1.35));
  g.restore();
  if (t < TL.circle[1]) { const a = -Math.PI / 2 + eInOut(prog(t, 0, 1.1)) * Math.PI * 2; glowDot(CX + Math.cos(a) * R0, CY + Math.sin(a) * R0, 70 * S, C.glow, 0.9); }
  if (t < TL.flash && cv > 0) glowDot(CX, CY, (200 + 500 * Math.pow(cv, 3)) * S, C.glow, 0.5 * Math.pow(cv, 2));

  // the logo: in place of the geometry, 0.9 → 1.0 with a soft settle
  if (t >= TL.flash) {
    const k = prog(t, TL.flash, TL.flash + TL.settle), s = lerp(0.9, 1, eOutBack(k, 0.9)) * ls, size = LOGO * s;
    const breathe = 1 + 0.04 * Math.sin((t - TL.flash) * 1.8);
    glowDot(CX, CY, 520 * S * s * breathe, C.glow, 0.28);
    g.globalAlpha = eOutCubic(prog(t, TL.flash, TL.flash + 0.12));
    g.drawImage(IMG, CX - size / 2, CY - size / 2, size, size);
    // light sweep: a soft diagonal band crossing the roundel, clipped to its circle
    const sw = prog(t, TL.sweep[0], TL.sweep[1]);
    if (sw > 0 && sw < 1) {
      g.save(); g.beginPath(); g.arc(CX, CY, 0.43 * size, 0, 7); g.clip();   // just inside the gold rim so the sweep never spills past it g.globalCompositeOperation = 'lighter';
      const bx = CX + lerp(-1.4, 1.4, eInOut(sw)) * size / 2, gr = g.createLinearGradient(bx - 160 * S, CY - 160 * S, bx + 160 * S, CY + 160 * S);
      gr.addColorStop(0, 'rgba(246,196,83,0)'); gr.addColorStop(0.5, 'rgba(255,240,200,0.42)'); gr.addColorStop(1, 'rgba(246,196,83,0)');
      g.fillStyle = gr; g.fillRect(CX - size, CY - size, size * 2, size * 2); g.restore();
    }
    g.globalAlpha = 1;
    const fl = Math.exp(-(t - TL.flash) * 5);          // the flash
    g.globalCompositeOperation = 'lighter'; glowDot(CX, CY, 1100 * S, C.glow, 0.9 * fl);
    g.fillStyle = rgba(C.glow, 0.35 * fl); g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  }

  // wordmark, tagline, site
  const wk = eOutCubic(prog(t, TL.word, TL.word + 0.8));
  if (wk > 0) { g.globalAlpha = wk; txt('ISLAM · VEDAS', CX, 1090 + (1 - wk) * 20 * S, { fam: 'cinzel', size: 76 * S, weight: 700, color: C.ivory, ls: lerp(40, 16, wk) }); g.globalAlpha = 1; }
  const gk = eOutCubic(prog(t, TL.word + 0.3, TL.word + 1.0));
  if (gk > 0) { g.strokeStyle = C.gold; g.lineWidth = 2.5 * S; g.beginPath(); g.moveTo(CX - 250 * S * gk, 1150); g.lineTo(CX + 250 * S * gk, 1150); g.stroke(); }
  const tk = eOutCubic(prog(t, TL.tag, TL.tag + 0.6));
  if (tk > 0) { g.globalAlpha = tk; txt('The Qur’an and the Gītā, side by side', CX, 1210 + (1 - tk) * 16 * S, { fam: 'noto', size: 44 * S, weight: 400, color: C.sand }); g.globalAlpha = 1; }
  const sk = eOutCubic(prog(t, TL.site, TL.site + 0.5));
  if (sk > 0) { g.globalAlpha = sk; txt('islamvedas.com', CX, 1290, { size: 40 * S, weight: 700, color: C.glow, ls: 4 }); g.globalAlpha = 1; }
}

function score(K) {
  K.drone(0, TL.dur, 38, 0.035, 0.3, 1.5);
  K.pad(0, 5.1, [50, 57, 62, 64], 0.018, 0.5, 0.2, 1200);                 // D sus2, dark and still
  TL.ticks.forEach((at, i) => { K.tick(at, 0.28, 3000 + 300 * i, i % 2 ? 0.3 : -0.3); K.bell(at, hz([74, 76, 78, 81, 83][i]), 0.05); });
  // the build: 1.5 s noise sweep plus a rising sine, both peaking at the flash
  K.whoosh(TL.flash - 0.05, 0.5, 1.45, 0.06, 200, 4200);   // peak just before the hit so the impact transient reads
  { const o = K.ctx.createOscillator(), v = K.ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(hz(50), TL.converge[0]); o.frequency.exponentialRampToValueAtTime(hz(74), TL.flash);
    v.gain.setValueAtTime(0, TL.converge[0]); v.gain.linearRampToValueAtTime(0.08, TL.flash - 0.08); v.gain.linearRampToValueAtTime(0, TL.flash - 0.01);
    o.connect(v).connect(K.ctx.destination); o.start(TL.converge[0]); o.stop(TL.flash + 0.1); }
  K.impact(TL.flash, 1.0); K.tick(TL.flash, 0.4, 1500);                   // the moment (loudest)
  [62, 66, 69, 74, 76].forEach((m, i) => K.bell(TL.flash + i * 0.02, hz(m + 12), 0.1, (i - 2) * 0.2, 0.6, 3));
  K.pad(4.95, TL.dur, [50, 57, 62, 64, 66, 69], 0.024, 0.2, 1.5, 2400);   // D major add9, open and warm
  K.whoosh(TL.sweep[0] + 0.9, 0.12, 0.9, 0.9, 1500, 5000);               // airy shimmer under the light sweep
  K.pop(TL.word, 0.35, 620); K.pluck(TL.word, hz(74), 0.18);
  K.pluck(TL.tag, hz(78), 0.22); K.tick(TL.site, 0.22, 3400);
}

boot({
  id: 'D', duration: TL.dur, draw, score,
  images: { logo: ASSETS.logo }, setup(im) { IMG = im.logo; },
  marks: [...TL.ticks, TL.flash, TL.word, TL.tag, TL.site],
  shots: [{ id: 'assemble', start: 0, end: 3.5 }, { id: 'converge', start: 3.5, end: 5.0 }, { id: 'reveal', start: 5.0, end: 8.5 }, { id: 'wordmark', start: 8.5, end: 12 }],
});
