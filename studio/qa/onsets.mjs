// studio/qa/onsets.mjs
// Onset detector (log band-energy flux, 1024-sample Hann frames, 5 ms hop) and short-window level, used by loudness.mjs for the marked-hit checks.
// Adapted from the engine lint (studio/engine/harness/lint.mjs): banded so it still finds hits under a voice or music bed.

const N = 1024, HOP_S = 0.005, RATIO = 2, K = 8;

// In-place radix-2 FFT (n a power of two).
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len / 2;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h, vr = re[b] * cr - im[b] * ci, vi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

// Onset times in seconds. Flux is taken over ~48 log-spaced bands, not single bins: a per-bin flux (the engine lint's) drowns under a voice or noise bed,
// because every bin's random wobble adds up to a high constant floor; band energies average that wobble out while a hit still lifts many bands at once.
// Each frame is compared with the frame LAG hops back so a hit's attack registers fully. A peak counts if it is the largest within ±15 ms and RATIO× the mean flux around it.
const LAG = 2, BANDS = 48, F_LO = 60, F_HI = 16000;
export function onsets(mono, sr) {
  const hop = Math.round(sr * HOP_S), nf = Math.max(0, Math.floor((mono.length - N) / hop));
  const win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const re = new Float64Array(N), im = new Float64Array(N);
  // bin ranges of each band
  const edges = Array.from({ length: BANDS + 1 }, (_, b) => Math.max(1, Math.round((F_LO * (Math.min(F_HI, sr / 2) / F_LO) ** (b / BANDS) * N) / sr)));
  const hist = Array.from({ length: LAG }, () => new Float64Array(BANDS)), flux = new Float64Array(nf);
  for (let i = 0; i < nf; i++) {
    for (let k = 0; k < N; k++) { re[k] = mono[i * hop + k] * win[k]; im[k] = 0; }
    fft(re, im);
    const cur = new Float64Array(BANDS), old = hist[i % LAG];
    let sum = 0;
    for (let b = 0; b < BANDS; b++) {
      let e = 0;
      for (let k = edges[b]; k < Math.max(edges[b] + 1, edges[b + 1]); k++) e += re[k] * re[k] + im[k] * im[k];
      cur[b] = Math.log10(e + 1e-6);
      if (i >= LAG) { const d = cur[b] - old[b]; if (d > 0) sum += d; }
    }
    hist[i % LAG] = cur;
    flux[i] = sum;
  }
  const out = [];
  for (let i = 1; i < nf; i++) {
    let peak = true;
    for (let k = Math.max(0, i - 3); k <= Math.min(nf - 1, i + 3); k++) if (flux[k] > flux[i]) { peak = false; break; }
    if (!peak) continue;
    // Robust local threshold: median + K × MAD of the surrounding 300 ms, so the peak itself and other hits do not raise the bar.
    const loc = Array.from(flux.subarray(Math.max(0, i - 40), Math.min(nf, i + 20))).sort((a, b) => a - b);
    const med = loc[loc.length >> 1], mad = loc.map((v) => Math.abs(v - med)).sort((a, b) => a - b)[loc.length >> 1];
    if (flux[i] >= med + K * mad && flux[i] >= RATIO * med && flux[i] > 1) out.push((i * hop + N / 2) / sr);
  }
  return out;
}

// RMS level in dBFS over [a, b] seconds.
export function levelDb(mono, sr, a, b) {
  const i0 = Math.max(0, Math.floor(a * sr)), i1 = Math.min(mono.length, Math.ceil(b * sr));
  if (i1 <= i0) return -Infinity;
  let s = 0;
  for (let i = i0; i < i1; i++) s += mono[i] * mono[i];
  return 10 * Math.log10(s / (i1 - i0) + 1e-20);
}
