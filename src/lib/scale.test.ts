import { describe, expect, it } from 'vitest';
import { fitsIn, formatCount, sliderToCount } from './scale';
import { totalBytes } from '../quant/memory';

describe('scale helpers', () => {
  it('slider ends map to 1,000 and 1 billion', () => {
    expect(sliderToCount(0, 1000)).toBe(1000);
    expect(sliderToCount(1000, 1000)).toBe(1e9);
    expect(sliderToCount(500, 1000)).toBe(1e6);
  });

  it('formats counts', () => {
    expect(formatCount(1000)).toBe('1,000');
    expect(formatCount(25000)).toBe('25,000');
    expect(formatCount(1.5e6)).toBe('1.5 million');
    expect(formatCount(1e9)).toBe('1 billion');
    expect(formatCount(1e7, true)).toBe('10M');
  });

  it('a billion FP32 vectors needs ~1.4 TB; binary fits a laptop', () => {
    expect(totalBytes('fp32', 1e9) / 1024 ** 4).toBeCloseTo(1.397, 2);
    expect(fitsIn(totalBytes('fp32', 1e9))).toBe('needs ~2 servers with 1 TB each');
    expect(fitsIn(totalBytes('binary', 1e9))).toBe('fits in a laptop’s RAM');
  });
});
