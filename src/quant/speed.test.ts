import { describe, expect, it } from 'vitest';
import { formatDuration, gaussian, makeSynthetic, timeIt } from './speed';
import { seededRandom } from './pq';
import { dot } from '../lib/vec';

describe('speed helpers', () => {
  it('timeIt measures roughly how long a call takes', () => {
    const busy = () => {
      const t = performance.now();
      while (performance.now() - t < 0.2) {
        /* spin for 0.2 ms */
      }
    };
    const ms = timeIt(busy, { budgetMs: 20 });
    expect(ms).toBeGreaterThan(0.15);
    expect(ms).toBeLessThan(1);
  });

  it('gaussian numbers have mean ≈ 0 and spread ≈ 1', () => {
    const g = gaussian(seededRandom(1));
    const xs = Array.from({ length: 20000 }, g);
    const mean = xs.reduce((a, b) => a + b) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(sd).toBeCloseTo(1, 1);
  });

  it('synthetic vectors are unit length and stay close to their source', () => {
    const dim = 64;
    const base = new Float32Array(dim);
    base[0] = 1;
    const syn = makeSynthetic(base, 1, dim, 5, 0.02);
    for (let i = 0; i < 5; i++) {
      const v = syn.subarray(i * dim, (i + 1) * dim);
      expect(Math.hypot(...v)).toBeCloseTo(1, 5);
      expect(dot(v, base)).toBeGreaterThan(0.95);
    }
  });

  it('formats durations for humans', () => {
    expect(formatDuration(0.0042)).toBe('4.2 µs');
    expect(formatDuration(0.25)).toBe('250 µs');
    expect(formatDuration(3.25)).toBe('3.3 ms');
    expect(formatDuration(1500)).toBe('1.5 s');
    expect(formatDuration(90_000)).toBe('1.5 min');
    expect(formatDuration(7_200_000)).toBe('2.0 h');
  });
});
