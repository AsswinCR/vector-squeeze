/**
 * Binary quantization.
 *
 * Keep only the sign of each number: positive → 1, zero or negative → 0.
 * 384 numbers become 384 bits = 48 bytes, which is 32× smaller.
 *
 * To compare two binary vectors, count how many bits differ (the Hamming
 * distance). Fewer differences means more similar.
 */

/** Pack signs into bits, first number in the highest bit of the first byte. */
export function quantizeBinary(v: ArrayLike<number>): Uint8Array {
  const bytes = new Uint8Array(Math.ceil(v.length / 8));
  for (let d = 0; d < v.length; d++) {
    if (v[d] > 0) bytes[d >> 3] |= 0x80 >> (d & 7);
  }
  return bytes;
}

/** Read bit d (0 or 1) back out of packed bytes. */
export function getBit(bytes: Uint8Array, d: number): 0 | 1 {
  return (bytes[d >> 3] >> (7 - (d & 7))) & 1 ? 1 : 0;
}

/**
 * Best guess at the original numbers: ±1/√dim.
 * A unit-length vector whose entries all have the same size has exactly this
 * size, so the restored vector also has length 1.
 */
export function dequantizeBinary(bytes: Uint8Array, dim: number): Float32Array {
  const mag = 1 / Math.sqrt(dim);
  const out = new Float32Array(dim);
  for (let d = 0; d < dim; d++) out[d] = getBit(bytes, d) ? mag : -mag;
  return out;
}

/** How many 1-bits are in each possible byte (0–255). */
const POPCOUNT = new Uint8Array(256);
for (let i = 0; i < 256; i++) POPCOUNT[i] = (i & 1) + POPCOUNT[i >> 1];

/** Number of differing bits between two packed vectors. */
export function hamming(a: Uint8Array, b: Uint8Array, aOff = 0, bOff = 0, len = a.length): number {
  let dist = 0;
  for (let i = 0; i < len; i++) dist += POPCOUNT[a[aOff + i] ^ b[bOff + i]];
  return dist;
}

/**
 * Score a binary query against many binary codes.
 * Returns 1 − 2·(differing bits / dim): 1 means identical, −1 means opposite,
 * so higher is better, like cosine similarity.
 */
export function scoreBinary(query: Uint8Array, codes: Uint8Array, count: number, dim: number): Float32Array {
  const bytes = query.length;
  const scores = new Float32Array(count);
  for (let n = 0; n < count; n++) {
    scores[n] = 1 - (2 * hamming(query, codes, 0, n * bytes, bytes)) / dim;
  }
  return scores;
}
