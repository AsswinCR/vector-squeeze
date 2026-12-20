/**
 * Product quantization (PQ).
 *
 * 1. Cut every vector into M pieces (here 48 pieces of 8 numbers).
 * 2. For each piece position, learn K = 256 typical "patterns" with k-means.
 *    The set of patterns is the *codebook*.
 * 3. Store each piece as the ID (0–255) of its nearest pattern: one byte.
 *
 * 384 numbers → 48 IDs = 48 bytes. The codebook (48 × 256 × 8 floats) must be
 * stored once, too, and that cost is included in every memory figure.
 */

export type PQCodebook = {
  /** Number of pieces per vector. */
  M: number;
  /** Patterns per piece. */
  K: number;
  /** Numbers per piece (dim / M). */
  dsub: number;
  /** Pattern k of piece m starts at ((m·K + k)·dsub). */
  centroids: Float32Array;
};

/** Small seeded random generator (mulberry32), so training is repeatable. */
export function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Squared distance between a piece of `a` and a piece of `b`. */
function sqDist(a: ArrayLike<number>, aOff: number, b: ArrayLike<number>, bOff: number, len: number) {
  let s = 0;
  for (let i = 0; i < len; i++) {
    const d = a[aOff + i] - b[bOff + i];
    s += d * d;
  }
  return s;
}

/** Index of the pattern in piece m's codebook that is closest to v's piece m. */
export function nearestCentroid(v: ArrayLike<number>, vOff: number, cb: PQCodebook, m: number): number {
  let best = 0;
  let bestD = Infinity;
  for (let k = 0; k < cb.K; k++) {
    const d = sqDist(v, vOff, cb.centroids, (m * cb.K + k) * cb.dsub, cb.dsub);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return best;
}

/**
 * Learn a codebook with k-means, separately for each of the M piece positions.
 *
 * k-means in plain words: start with K random pieces as patterns. Repeat:
 * (a) give every piece to its nearest pattern, (b) move each pattern to the
 * average of the pieces it was given.
 */
export function trainPQ(
  vectors: Float32Array,
  count: number,
  dim: number,
  { M = 48, K = 256, iterations = 12, seed = 7 } = {},
): PQCodebook {
  if (dim % M !== 0) throw new Error(`dim ${dim} is not divisible by M ${M}`);
  const k = Math.min(K, count);
  const dsub = dim / M;
  const cb: PQCodebook = { M, K: k, dsub, centroids: new Float32Array(M * k * dsub) };
  const rand = seededRandom(seed);
  const assign = new Int32Array(count);
  const sums = new Float64Array(k * dsub);
  const sizes = new Int32Array(k);

  for (let m = 0; m < M; m++) {
    const off = m * dsub;
    // Start: K distinct random vectors' pieces (partial Fisher–Yates shuffle).
    const order = Array.from({ length: count }, (_, i) => i);
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(rand() * (count - i));
      [order[i], order[j]] = [order[j], order[i]];
      cb.centroids.set(vectors.subarray(order[i] * dim + off, order[i] * dim + off + dsub), (m * k + i) * dsub);
    }

    for (let it = 0; it < iterations; it++) {
      // (a) assign each piece to its nearest pattern.
      // This is the hot loop (count × K × dsub per piece position), so it is
      // written out by hand over typed arrays instead of calling helpers.
      const C = cb.centroids;
      const cBase = m * k * dsub;
      for (let n = 0; n < count; n++) {
        const vOff = n * dim + off;
        let best = 0;
        let bestD = Infinity;
        for (let c = 0; c < k; c++) {
          const cOff = cBase + c * dsub;
          let d = 0;
          for (let i = 0; i < dsub; i++) {
            const diff = vectors[vOff + i] - C[cOff + i];
            d += diff * diff;
          }
          if (d < bestD) {
            bestD = d;
            best = c;
          }
        }
        assign[n] = best;
      }
      // (b) move each pattern to the mean of its pieces
      sums.fill(0);
      sizes.fill(0);
      for (let n = 0; n < count; n++) {
        const c = assign[n];
        sizes[c]++;
        for (let i = 0; i < dsub; i++) sums[c * dsub + i] += vectors[n * dim + off + i];
      }
      for (let c = 0; c < k; c++) {
        const dst = (m * k + c) * dsub;
        if (sizes[c] === 0) {
          // Empty pattern: restart it on a random piece so it can be useful.
          const r = Math.floor(rand() * count);
          cb.centroids.set(vectors.subarray(r * dim + off, r * dim + off + dsub), dst);
        } else {
          for (let i = 0; i < dsub; i++) cb.centroids[dst + i] = sums[c * dsub + i] / sizes[c];
        }
      }
    }
  }
  return cb;
}

/** Turn one vector into M pattern IDs (one byte each). */
export function encodePQ(v: ArrayLike<number>, cb: PQCodebook): Uint8Array {
  const codes = new Uint8Array(cb.M);
  for (let m = 0; m < cb.M; m++) codes[m] = nearestCentroid(v, m * cb.dsub, cb, m);
  return codes;
}

/** Rebuild an approximate vector by gluing the chosen patterns together. */
export function decodePQ(codes: Uint8Array, cb: PQCodebook): Float32Array {
  const out = new Float32Array(cb.M * cb.dsub);
  for (let m = 0; m < cb.M; m++) {
    const src = (m * cb.K + codes[m]) * cb.dsub;
    out.set(cb.centroids.subarray(src, src + cb.dsub), m * cb.dsub);
  }
  return out;
}

/**
 * Score a float query against many PQ codes ("asymmetric distance").
 *
 * First build a small table: for every piece m and pattern k, the dot product
 * of the query's piece with that pattern (48 × 256 numbers). Then a vector's
 * score is just 48 table lookups added up: no decoding needed.
 */
export function scorePQ(query: ArrayLike<number>, codes: Uint8Array, count: number, cb: PQCodebook): Float32Array {
  const { M, K, dsub, centroids } = cb;
  const table = new Float32Array(M * K);
  for (let m = 0; m < M; m++) {
    for (let k = 0; k < K; k++) {
      let s = 0;
      const c = (m * K + k) * dsub;
      for (let i = 0; i < dsub; i++) s += query[m * dsub + i] * centroids[c + i];
      table[m * K + k] = s;
    }
  }
  const scores = new Float32Array(count);
  for (let n = 0; n < count; n++) {
    let s = 0;
    for (let m = 0; m < M; m++) s += table[m * K + codes[n * M + m]];
    scores[n] = s;
  }
  return scores;
}
