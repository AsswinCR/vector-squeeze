/**
 * Scalar INT8 quantization.
 *
 * Idea: each of the 384 dimensions has a typical range (say −0.15 … 0.12).
 * Cut that range into 256 evenly spaced levels and store which level a value
 * is nearest to: one byte (0–255) instead of four.
 *
 *   code     = round((value − min) / step)      step = (max − min) / 255
 *   restored = min + code × step
 */

export type Int8Params = {
  /** Smallest value seen in each dimension (calibration). */
  min: Float32Array;
  /** Size of one level in each dimension. */
  step: Float32Array;
};

/**
 * Learn the min and max of every dimension from a set of vectors.
 * `vectors` holds `count` vectors of length `dim` back to back.
 */
export function fitInt8(vectors: Float32Array, count: number, dim: number): Int8Params {
  const min = new Float32Array(dim).fill(Infinity);
  const max = new Float32Array(dim).fill(-Infinity);
  for (let n = 0; n < count; n++) {
    for (let d = 0; d < dim; d++) {
      const x = vectors[n * dim + d];
      if (x < min[d]) min[d] = x;
      if (x > max[d]) max[d] = x;
    }
  }
  const step = new Float32Array(dim);
  for (let d = 0; d < dim; d++) step[d] = (max[d] - min[d]) / 255;
  return { min, step };
}

/** Squeeze one vector into 1 byte per number. Values outside the range are clamped. */
export function quantizeInt8(v: ArrayLike<number>, p: Int8Params): Uint8Array {
  const codes = new Uint8Array(v.length);
  for (let d = 0; d < v.length; d++) {
    const level = p.step[d] > 0 ? Math.round((v[d] - p.min[d]) / p.step[d]) : 0;
    codes[d] = Math.max(0, Math.min(255, level));
  }
  return codes;
}

/** Turn bytes back into (approximate) numbers. */
export function dequantizeInt8(codes: Uint8Array, p: Int8Params): Float32Array {
  const out = new Float32Array(codes.length);
  for (let d = 0; d < codes.length; d++) out[d] = p.min[d] + codes[d] * p.step[d];
  return out;
}

/**
 * Score a float query against many INT8 codes without decoding them.
 *
 *   q · restored = Σ q[d]·min[d]  +  Σ (q[d]·step[d]) · code[d]
 *
 * The first sum is the same for every vector, so it is computed once.
 */
export function scoreInt8(query: ArrayLike<number>, codes: Uint8Array, count: number, p: Int8Params): Float32Array {
  const dim = query.length;
  let base = 0;
  const w = new Float32Array(dim);
  for (let d = 0; d < dim; d++) {
    base += query[d] * p.min[d];
    w[d] = query[d] * p.step[d];
  }
  const scores = new Float32Array(count);
  for (let n = 0; n < count; n++) {
    let s = base;
    const off = n * dim;
    for (let d = 0; d < dim; d++) s += w[d] * codes[off + d];
    scores[n] = s;
  }
  return scores;
}
