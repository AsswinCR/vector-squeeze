import { describe, expect, it } from 'vitest';
import { dequantizeInt8, fitInt8, quantizeInt8, scoreInt8 } from './int8';
import { dequantizeBinary, getBit, hamming, quantizeBinary, scoreBinary } from './binary';
import { decodePQ, encodePQ, nearestCentroid, scorePQ, seededRandom, trainPQ } from './pq';
import { bytesPerVector, formatBytes, sharedBytes, totalBytes } from './memory';
import { dot } from '../lib/vec';

/** Random unit vectors, repeatable. */
function randomUnitVectors(count: number, dim: number, seed = 1) {
  const r = seededRandom(seed);
  const out = new Float32Array(count * dim);
  for (let n = 0; n < count; n++) {
    let len = 0;
    for (let d = 0; d < dim; d++) {
      const x = r() * 2 - 1;
      out[n * dim + d] = x;
      len += x * x;
    }
    len = Math.sqrt(len);
    for (let d = 0; d < dim; d++) out[n * dim + d] /= len;
  }
  return out;
}

describe('INT8', () => {
  const dim = 16;
  const count = 50;
  const data = randomUnitVectors(count, dim);
  const p = fitInt8(data, count, dim);

  it('codes stay within 0–255 and the range ends map to 0 and 255', () => {
    const lo = Array.from({ length: dim }, (_, d) => p.min[d]);
    const hi = Array.from({ length: dim }, (_, d) => p.min[d] + 255 * p.step[d]);
    expect(Array.from(quantizeInt8(lo, p))).toEqual(new Array(dim).fill(0));
    expect(Array.from(quantizeInt8(hi, p))).toEqual(new Array(dim).fill(255));
  });

  it('round-trip error is at most half a step', () => {
    const v = data.subarray(0, dim);
    const back = dequantizeInt8(quantizeInt8(v, p), p);
    for (let d = 0; d < dim; d++) expect(Math.abs(back[d] - v[d])).toBeLessThanOrEqual(p.step[d] / 2 + 1e-7);
  });

  it('clamps values outside the calibrated range', () => {
    const far = new Array(dim).fill(10);
    expect(Array.from(quantizeInt8(far, p))).toEqual(new Array(dim).fill(255));
  });

  it('scoring on codes equals the dot product with the decoded vector', () => {
    const codes = new Uint8Array(count * dim);
    for (let n = 0; n < count; n++) codes.set(quantizeInt8(data.subarray(n * dim, (n + 1) * dim), p), n * dim);
    const q = data.subarray(dim * 3, dim * 4);
    const scores = scoreInt8(q, codes, count, p);
    const expected = dot(q, dequantizeInt8(codes.subarray(5 * dim, 6 * dim), p));
    expect(scores[5]).toBeCloseTo(expected, 5);
  });
});

describe('Binary', () => {
  it('packs signs into bits, first number in the highest bit', () => {
    const v = [0.5, -0.1, 0.2, 0, -3, 0.01, 0.01, -0.01, 0.3];
    const bits = quantizeBinary(v);
    expect(bits.length).toBe(2);
    expect(bits[0]).toBe(0b10100110);
    expect(bits[1]).toBe(0b10000000);
    expect(getBit(bits, 0)).toBe(1);
    expect(getBit(bits, 1)).toBe(0);
  });

  it('384 numbers become 48 bytes', () => {
    expect(quantizeBinary(new Float32Array(384)).length).toBe(48);
  });

  it('restores ±1/√dim, which keeps the vector at length 1', () => {
    const back = dequantizeBinary(quantizeBinary([1, -1, 1, -1]), 4);
    expect(Array.from(back)).toEqual([0.5, -0.5, 0.5, -0.5]);
    expect(Math.hypot(...back)).toBeCloseTo(1);
  });

  it('hamming counts differing bits', () => {
    expect(hamming(new Uint8Array([0b1111, 0]), new Uint8Array([0b1010, 0b1]))).toBe(3);
  });

  it('score is 1 for identical and −1 for opposite vectors', () => {
    const a = quantizeBinary([1, 1, -1, -1, 1, -1, 1, -1]);
    const b = quantizeBinary([-1, -1, 1, 1, -1, 1, -1, 1]);
    const codes = new Uint8Array([...a, ...b]);
    expect(Array.from(scoreBinary(a, codes, 2, 8))).toEqual([1, -1]);
  });
});

describe('Product quantization', () => {
  it('finds the true patterns in clearly clustered data', () => {
    // 4 obvious clusters in each 2-number piece; with K=4, k-means should find them.
    const dim = 4;
    const centers = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
    const r = seededRandom(3);
    const count = 200;
    const data = new Float32Array(count * dim);
    for (let n = 0; n < count; n++) {
      for (let m = 0; m < 2; m++) {
        const c = centers[Math.floor(r() * 4)];
        data[n * dim + m * 2] = c[0] + (r() - 0.5) * 0.1;
        data[n * dim + m * 2 + 1] = c[1] + (r() - 0.5) * 0.1;
      }
    }
    const cb = trainPQ(data, count, dim, { M: 2, K: 4, iterations: 20 });
    for (let n = 0; n < count; n++) {
      const v = data.subarray(n * dim, (n + 1) * dim);
      const back = decodePQ(encodePQ(v, cb), cb);
      for (let d = 0; d < dim; d++) expect(Math.abs(back[d] - v[d])).toBeLessThan(0.1);
    }
  });

  it('encode picks the closest pattern for each piece', () => {
    const data = randomUnitVectors(300, 16, 9);
    const cb = trainPQ(data, 300, 16, { M: 4, K: 8 });
    const v = data.subarray(0, 16);
    const codes = encodePQ(v, cb);
    for (let m = 0; m < 4; m++) {
      const mine = codes[m];
      const dist = (k: number) => {
        let s = 0;
        for (let i = 0; i < 4; i++) s += (v[m * 4 + i] - cb.centroids[(m * 8 + k) * 4 + i]) ** 2;
        return s;
      };
      for (let k = 0; k < 8; k++) expect(dist(mine)).toBeLessThanOrEqual(dist(k));
      expect(nearestCentroid(v, m * 4, cb, m)).toBe(mine);
    }
  });

  it('table-lookup scoring equals the dot product with the decoded vector', () => {
    const count = 120;
    const data = randomUnitVectors(count, 32, 5);
    const cb = trainPQ(data, count, 32, { M: 8, K: 16 });
    const codes = new Uint8Array(count * 8);
    for (let n = 0; n < count; n++) codes.set(encodePQ(data.subarray(n * 32, (n + 1) * 32), cb), n * 8);
    const q = data.subarray(0, 32);
    const scores = scorePQ(q, codes, count, cb);
    expect(scores[7]).toBeCloseTo(dot(q, decodePQ(codes.subarray(56, 64), cb)), 5);
  });

  it('refuses a piece count that does not divide the dimension', () => {
    expect(() => trainPQ(new Float32Array(10), 1, 10, { M: 3 })).toThrow();
  });

  it('is repeatable with the same seed', () => {
    const data = randomUnitVectors(100, 8, 2);
    const a = trainPQ(data, 100, 8, { M: 2, K: 4, seed: 11 });
    const b = trainPQ(data, 100, 8, { M: 2, K: 4, seed: 11 });
    expect(Array.from(a.centroids)).toEqual(Array.from(b.centroids));
  });
});

describe('Memory', () => {
  it('matches the textbook sizes for 384 numbers', () => {
    expect(bytesPerVector('fp32')).toBe(1536);
    expect(bytesPerVector('int8')).toBe(384);
    expect(bytesPerVector('binary')).toBe(48);
    expect(bytesPerVector('pq')).toBe(48);
  });

  it('includes the PQ codebook and INT8 calibration table', () => {
    expect(sharedBytes('pq')).toBe(48 * 256 * 8 * 4); // 393,216 bytes
    expect(sharedBytes('int8')).toBe(384 * 2 * 4);
    expect(totalBytes('pq', 1000)).toBe(48_000 + 393_216);
    expect(totalBytes('fp32', 1000)).toBe(1_536_000);
  });

  it('formats sizes for humans', () => {
    expect(formatBytes(48)).toBe('48 bytes');
    expect(formatBytes(1536)).toBe('1.50 KB');
    expect(formatBytes(1536 * 1e9)).toBe('1.40 TB');
  });
});
