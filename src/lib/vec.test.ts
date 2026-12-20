import { describe, expect, it } from 'vitest';
import { dot, maxAbs, topK } from './vec';

describe('vec helpers', () => {
  it('dot multiplies and adds', () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
  });
  it('maxAbs finds the biggest size, ignoring sign', () => {
    expect(maxAbs([0.1, -0.7, 0.3])).toBeCloseTo(0.7);
  });
  it('topK returns the best indices, best first', () => {
    expect(topK([0.2, 0.9, -1, 0.5, 0.95], 3)).toEqual([4, 1, 3]);
  });
  it('topK handles k larger than the list', () => {
    expect(topK([1, 3, 2], 10)).toEqual([1, 2, 0]);
  });
});
