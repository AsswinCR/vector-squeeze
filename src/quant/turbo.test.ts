import { describe, expect, it } from 'vitest';
import {
  decodeTurbo,
  encodeTurbo,
  encodeTurboAll,
  lloydMaxCodebook,
  makeTurboModel,
  matTVec,
  matVec,
  nearestLevel,
  randomRotation,
  scoreTurbo,
} from './turbo';
import { gaussian } from './speed';
import { seededRandom } from './pq';
import { dot } from '../lib/vec';

function unitVectors(n: number, d: number, seed: number) {
  const g = gaussian(seededRandom(seed));
  const out = new Float32Array(n * d);
  for (let i = 0; i < n; i++) {
    let len = 0;
    for (let j = 0; j < d; j++) {
      out[i * d + j] = g();
      len += out[i * d + j] ** 2;
    }
    for (let j = 0; j < d; j++) out[i * d + j] /= Math.sqrt(len);
  }
  return out;
}

describe('TurboQuant building blocks', () => {
  const d = 64;

  it('the random rotation is orthogonal: it keeps lengths and can be undone', () => {
    const R = randomRotation(d, 1);
    const v = unitVectors(1, d, 2);
    const y = matVec(R, v, d);
    expect(Math.hypot(...y)).toBeCloseTo(1, 4);
    const back = matTVec(R, y, d);
    for (let j = 0; j < d; j++) expect(back[j]).toBeCloseTo(v[j], 4);
  });

  it('the codebook matches the paper’s values for the bell curve (d = 384)', () => {
    const s = Math.sqrt(384);
    const b1 = lloydMaxCodebook(384, 1);
    expect(b1[1] * s).toBeCloseTo(Math.sqrt(2 / Math.PI), 1); // ±√(2/π)/√d
    const b2 = lloydMaxCodebook(384, 2);
    expect(b2[2] * s).toBeCloseTo(0.453, 1);
    expect(b2[3] * s).toBeCloseTo(1.51, 1);
    // symmetric and sorted
    for (let k = 0; k < 4; k++) expect(b2[k]).toBeCloseTo(-b2[3 - k], 6);
  });

  it('nearestLevel snaps to the closest level', () => {
    const cb = new Float32Array([-1, 0, 2]);
    expect(nearestLevel(-0.6, cb)).toBe(0);
    expect(nearestLevel(0.9, cb)).toBe(1);
    expect(nearestLevel(1.1, cb)).toBe(2);
  });

  it('more bits → smaller error, within the paper’s bound (√3·π/2)/4^b', () => {
    const D = 128;
    const xs = unitVectors(40, D, 3);
    let prev = Infinity;
    for (const bits of [1, 2, 3, 4] as const) {
      const m = makeTurboModel(D, { bits, qjl: false }, 5);
      let mse = 0;
      for (let i = 0; i < 40; i++) {
        const x = xs.subarray(i * D, (i + 1) * D);
        const xr = decodeTurbo(encodeTurbo(x, m), m);
        for (let j = 0; j < D; j++) mse += (x[j] - xr[j]) ** 2;
      }
      mse /= 40;
      expect(mse).toBeLessThan(prev);
      expect(mse).toBeLessThan((Math.sqrt(3) * Math.PI) / 2 / 4 ** bits);
      prev = mse;
    }
  });

  it('table-based scoring equals the dot product with the decoded vector', () => {
    for (const qjl of [false, true]) {
      const m = makeTurboModel(d, { bits: 3, qjl }, 7);
      const xs = unitVectors(30, d, 8);
      const store = encodeTurboAll(xs, 30, m);
      const q = unitVectors(1, d, 9);
      const scores = scoreTurbo(q, store, m);
      const code = { codes: store.codes.subarray(5 * d, 6 * d), signs: store.signs?.subarray(5 * 8, 6 * 8) ?? null, gamma: store.gammas?.[5] ?? 0 };
      expect(scores[5]).toBeCloseTo(dot(q, decodeTurbo(code, m)), 4);
    }
  });

  it('QJL makes dot-product estimates unbiased on average', () => {
    // With 1 bit total and QJL on, there is no snapping: the estimate is pure QJL.
    const D = 128;
    const xs = unitVectors(300, D, 11);
    const q = unitVectors(1, D, 12);
    let bias = 0;
    for (let seed = 0; seed < 300; seed++) {
      const m = makeTurboModel(D, { bits: 1, qjl: true }, 100 + seed);
      const x = xs.subarray(seed * D, (seed + 1) * D);
      bias += dot(q, decodeTurbo(encodeTurbo(x, m), m)) - dot(q, x);
    }
    expect(Math.abs(bias / 300)).toBeLessThan(0.02);
  });
});
