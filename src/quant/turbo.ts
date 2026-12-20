/**
 * TurboQuant (simplified, following Zandieh et al., arXiv 2504.19874).
 *
 * The idea in three steps:
 *
 * 1. SPIN. Multiply every vector by one fixed random rotation Π. A rotation
 *    keeps lengths and angles, so search still works on the rotated vectors.
 *    But after a random rotation, every coordinate of a unit vector follows
 *    the SAME known bell-shaped distribution (≈ Normal with spread 1/√d),
 *    no matter what the data looked like.
 *
 * 2. SNAP. Because every coordinate has the same known distribution, one
 *    small precomputed codebook (2^b levels, the optimal "Lloyd-Max" levels
 *    for that bell curve) fits every coordinate. Store each rotated
 *    coordinate as a b-bit level number. No training on your data at all.
 *
 * 3. FIX (optional, "QJL"). Snapping leaves a small error r = x − x̃. Store its
 *    length γ (one float) and the SIGNS of a random Gaussian projection of it
 *    (1 bit per coordinate). This makes dot-product estimates unbiased:
 *        ⟨q, x⟩ ≈ ⟨q, x̃⟩ + (√(π/2) / d) · γ · ⟨S·q, sign(S·r)⟩
 *    With QJL on, a b-bit budget uses b−1 bits for snapping + 1 bit for signs.
 *
 * Simplifications vs. the paper: vectors are assumed unit length (ours are),
 * the codebook is computed numerically, and codes are kept one per byte in
 * memory for clarity while memory figures count them packed (b bits each).
 */
import { seededRandom } from './pq';
import { gaussian } from './speed';

export type TurboSettings = { bits: 1 | 2 | 3 | 4; qjl: boolean };
export const DEFAULT_TURBO: TurboSettings = { bits: 2, qjl: false };
export const TURBO_SEED = 2026;

export type TurboModel = {
  d: number;
  settings: TurboSettings;
  /** Bits used for snapping (bits − 1 when QJL takes one bit). */
  mseBits: number;
  /** d×d random rotation, row-major. */
  rotation: Float32Array;
  /** Sorted snap levels (2^mseBits of them). */
  codebook: Float32Array;
  /** d×d Gaussian matrix for QJL, or null when QJL is off. */
  S: Float32Array | null;
};

/** y = M·v for a d×d row-major matrix. */
export function matVec(M: Float32Array, v: ArrayLike<number>, d: number, out = new Float32Array(d)): Float32Array {
  for (let i = 0; i < d; i++) {
    let s = 0;
    const row = i * d;
    for (let j = 0; j < d; j++) s += M[row + j] * v[j];
    out[i] = s;
  }
  return out;
}

/** y = Mᵀ·v (undoes a rotation, since Π⁻¹ = Πᵀ). */
export function matTVec(M: Float32Array, v: ArrayLike<number>, d: number, out = new Float32Array(d)): Float32Array {
  out.fill(0);
  for (let i = 0; i < d; i++) {
    const vi = v[i];
    if (vi === 0) continue;
    const row = i * d;
    for (let j = 0; j < d; j++) out[j] += M[row + j] * vi;
  }
  return out;
}

/** d×d matrix of independent standard normal numbers. */
export function gaussianMatrix(d: number, seed: number): Float32Array {
  const g = gaussian(seededRandom(seed));
  const M = new Float32Array(d * d);
  for (let i = 0; i < M.length; i++) M[i] = g();
  return M;
}

/**
 * Random rotation: orthonormalize the rows of a Gaussian matrix (Gram–Schmidt,
 * the same result as taking Q from a QR decomposition, as in the paper).
 */
export function randomRotation(d: number, seed: number): Float32Array {
  const A = gaussianMatrix(d, seed);
  const Q = new Float64Array(d * d);
  for (let i = 0; i < d; i++) {
    for (let j = 0; j < d; j++) Q[i * d + j] = A[i * d + j];
    // Twice-run modified Gram–Schmidt for numerical stability.
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < i; k++) {
        let dotp = 0;
        for (let j = 0; j < d; j++) dotp += Q[i * d + j] * Q[k * d + j];
        for (let j = 0; j < d; j++) Q[i * d + j] -= dotp * Q[k * d + j];
      }
    }
    let len = 0;
    for (let j = 0; j < d; j++) len += Q[i * d + j] ** 2;
    len = Math.sqrt(len);
    for (let j = 0; j < d; j++) Q[i * d + j] /= len;
  }
  return Float32Array.from(Q);
}

/**
 * The bell curve a rotated coordinate follows: the density of one coordinate
 * of a random point on the unit sphere in d dimensions, ∝ (1 − x²)^((d−3)/2).
 */
export function coordinateDensity(x: number, d: number): number {
  return Math.abs(x) >= 1 ? 0 : Math.pow(1 - x * x, (d - 3) / 2);
}

const codebookCache = new Map<string, Float32Array>();

/**
 * Optimal snap levels for that bell curve (Lloyd-Max = 1-D k-means on the
 * known distribution). Depends only on d and the number of bits: never on data.
 */
export function lloydMaxCodebook(d: number, bits: number): Float32Array {
  const key = `${d}:${bits}`;
  const hit = codebookCache.get(key);
  if (hit) return hit;
  const K = 1 << bits;
  if (bits === 0) return new Float32Array([0]);

  // Sample the density finely on a grid.
  const range = Math.min(1, 9 / Math.sqrt(d));
  const G = 20001;
  const xs = new Float64Array(G);
  const ws = new Float64Array(G);
  for (let i = 0; i < G; i++) {
    xs[i] = -range + (2 * range * i) / (G - 1);
    ws[i] = coordinateDensity(xs[i], d);
  }
  // Start from evenly spaced levels within ±2 spreads, then iterate.
  const sigma = 1 / Math.sqrt(d);
  const c = Float64Array.from({ length: K }, (_, k) => -2 * sigma + (4 * sigma * (k + 0.5)) / K);
  const sum = new Float64Array(K);
  const mass = new Float64Array(K);
  for (let it = 0; it < 300; it++) {
    sum.fill(0);
    mass.fill(0);
    let k = 0;
    for (let i = 0; i < G; i++) {
      while (k < K - 1 && xs[i] > (c[k] + c[k + 1]) / 2) k++;
      sum[k] += xs[i] * ws[i];
      mass[k] += ws[i];
    }
    for (let j = 0; j < K; j++) if (mass[j] > 0) c[j] = sum[j] / mass[j];
  }
  // The bell curve is symmetric, so the levels are too: remove grid rounding.
  for (let j = 0; j < K / 2; j++) {
    const m = (c[K - 1 - j] - c[j]) / 2;
    c[j] = -m;
    c[K - 1 - j] = m;
  }
  const out = Float32Array.from(c);
  codebookCache.set(key, out);
  return out;
}

/** Index of the nearest level (levels are sorted, so compare to midpoints). */
export function nearestLevel(x: number, cb: Float32Array): number {
  let k = 0;
  while (k < cb.length - 1 && x > (cb[k] + cb[k + 1]) / 2) k++;
  return k;
}

/** Everything needed to encode and score, built from a seed: no data needed. */
export function makeTurboModel(d: number, settings: TurboSettings, seed = TURBO_SEED): TurboModel {
  const mseBits = settings.qjl ? settings.bits - 1 : settings.bits;
  return {
    d,
    settings,
    mseBits,
    rotation: randomRotation(d, seed),
    codebook: lloydMaxCodebook(d, mseBits),
    S: settings.qjl ? gaussianMatrix(d, seed + 1) : null,
  };
}

export type TurboCode = {
  /** Level number of each rotated coordinate (one per byte here; b bits when packed). */
  codes: Uint8Array;
  /** QJL sign bits of S·r, packed (first coordinate in the highest bit), or null. */
  signs: Uint8Array | null;
  /** Length of the leftover error r (QJL only). */
  gamma: number;
  /** The rotated vector before snapping (kept only for the visual explanation). */
  rotated: Float32Array;
};

/** Squeeze one unit vector. */
export function encodeTurbo(x: ArrayLike<number>, m: TurboModel): TurboCode {
  const { d } = m;
  const rotated = matVec(m.rotation, x, d);
  const codes = new Uint8Array(d);
  for (let j = 0; j < d; j++) codes[j] = nearestLevel(rotated[j], m.codebook);
  if (!m.S) return { codes, signs: null, gamma: 0, rotated };

  // Residual in the original space: r = x − Πᵀ·snapped
  const snapped = new Float32Array(d);
  for (let j = 0; j < d; j++) snapped[j] = m.codebook[codes[j]];
  const back = matTVec(m.rotation, snapped, d);
  const r = new Float32Array(d);
  let g2 = 0;
  for (let j = 0; j < d; j++) {
    r[j] = x[j] - back[j];
    g2 += r[j] * r[j];
  }
  const proj = matVec(m.S, r, d);
  const signs = new Uint8Array(Math.ceil(d / 8));
  for (let j = 0; j < d; j++) if (proj[j] > 0) signs[j >> 3] |= 0x80 >> (j & 7);
  return { codes, signs, gamma: Math.sqrt(g2), rotated };
}

/** Rebuild an approximate vector from its code. */
export function decodeTurbo(code: Pick<TurboCode, 'codes' | 'signs' | 'gamma'>, m: TurboModel): Float32Array {
  const { d } = m;
  const snapped = new Float32Array(d);
  for (let j = 0; j < d; j++) snapped[j] = m.codebook[code.codes[j]];
  const out = matTVec(m.rotation, snapped, d);
  if (m.S && code.signs) {
    // x̃_qjl = (√(π/2)/d) · γ · Sᵀ · z, with z = ±1 signs
    const z = new Float32Array(d);
    for (let j = 0; j < d; j++) z[j] = (code.signs[j >> 3] >> (7 - (j & 7))) & 1 ? 1 : -1;
    const corr = matTVec(m.S, z, d);
    const scale = (Math.sqrt(Math.PI / 2) / d) * code.gamma;
    for (let j = 0; j < d; j++) out[j] += scale * corr[j];
  }
  return out;
}

export type TurboStore = { count: number; codes: Uint8Array; signs: Uint8Array | null; gammas: Float32Array | null };

/** Encode many vectors (back to back in `vectors`). */
export function encodeTurboAll(vectors: Float32Array, count: number, m: TurboModel): TurboStore {
  const { d } = m;
  const codes = new Uint8Array(count * d);
  const sb = Math.ceil(d / 8);
  const signs = m.S ? new Uint8Array(count * sb) : null;
  const gammas = m.S ? new Float32Array(count) : null;
  for (let n = 0; n < count; n++) {
    const c = encodeTurbo(vectors.subarray(n * d, (n + 1) * d), m);
    codes.set(c.codes, n * d);
    if (signs && c.signs) signs.set(c.signs, n * sb);
    if (gammas) gammas[n] = c.gamma;
  }
  return { count, codes, signs, gammas };
}

/**
 * Score a float query against every stored vector without decoding:
 *   ⟨q, Πᵀ·snapped⟩ = ⟨Π·q, snapped⟩   → rotate the query once, then 1 lookup + multiply per coordinate
 *   QJL term: ⟨S·q, z⟩ via a 48×256 table of partial sums, then 48 lookups per vector
 */
export function scoreTurbo(q: ArrayLike<number>, store: TurboStore, m: TurboModel): Float32Array {
  const { d, codebook } = m;
  const qr = matVec(m.rotation, q, d);
  const scores = new Float32Array(store.count);
  for (let n = 0; n < store.count; n++) {
    let s = 0;
    const off = n * d;
    for (let j = 0; j < d; j++) s += qr[j] * codebook[store.codes[off + j]];
    scores[n] = s;
  }
  if (m.S && store.signs && store.gammas) {
    const sq = matVec(m.S, q, d);
    const nb = Math.ceil(d / 8);
    const table = new Float32Array(nb * 256);
    for (let b = 0; b < nb; b++) {
      for (let v = 0; v < 256; v++) {
        let t = 0;
        for (let bit = 0; bit < 8; bit++) t += (v >> (7 - bit)) & 1 ? sq[b * 8 + bit] : -sq[b * 8 + bit];
        table[b * 256 + v] = t;
      }
    }
    const c = Math.sqrt(Math.PI / 2) / d;
    for (let n = 0; n < store.count; n++) {
      let t = 0;
      const off = n * nb;
      for (let b = 0; b < nb; b++) t += table[b * 256 + store.signs[off + b]];
      scores[n] += c * store.gammas[n] * t;
    }
  }
  return scores;
}
