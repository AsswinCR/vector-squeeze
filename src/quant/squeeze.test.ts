import { describe, expect, it } from 'vitest';
import { buildIndex } from './index';
import { fidelity, meanAbsError, squeeze, storedLabel } from './squeeze';
import { seededRandom } from './pq';

describe('squeeze one vector', () => {
  const dim = 384;
  const count = 300;
  const r = seededRandom(4);
  const data = new Float32Array(count * dim).map(() => r() - 0.5);
  const index = buildIndex(data, count, dim);
  const v = data.slice(0, dim);

  it('FP32 is lossless', () => {
    const s = squeeze(v, 'fp32', index);
    expect(meanAbsError(s)).toBe(0);
    expect(fidelity(s)).toBeCloseTo(1, 6);
  });

  it('INT8 is nearly lossless, binary and PQ lose more', () => {
    const f = (m: 'int8' | 'binary' | 'pq') => fidelity(squeeze(v, m, index));
    expect(f('int8')).toBeGreaterThan(0.999);
    expect(f('binary')).toBeLessThan(f('int8'));
    expect(f('pq')).toBeLessThan(f('int8'));
  });

  it('labels what is stored for each number', () => {
    expect(storedLabel(squeeze(v, 'int8', index), 0)).toMatch(/^level \d+ of 0–255$/);
    expect(storedLabel(squeeze(v, 'binary', index), 0)).toMatch(/^bit [01]$/);
    expect(storedLabel(squeeze(v, 'pq', index), 9)).toMatch(/^piece 2 → pattern #\d+$/);
  });
});
