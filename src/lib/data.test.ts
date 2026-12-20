import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { vectorAt } from './data';
import { DIM } from './model-config';

describe('dataset', () => {
  const sentences = JSON.parse(readFileSync('public/data/sentences.json', 'utf8'));
  const buf = readFileSync('public/data/embeddings.bin');
  const vectors = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  const data = { sentences, vectors, count: sentences.length, pqCentroids: null };

  it('has about 1,000 sentences with one 384-number vector each', () => {
    expect(data.count).toBeGreaterThanOrEqual(1000);
    expect(vectors.length).toBe(data.count * DIM);
  });

  it('stores unit-length vectors (so dot product = cosine similarity)', () => {
    for (const i of [0, 500, data.count - 1]) {
      const v = vectorAt(data, i);
      const len = Math.hypot(...v);
      expect(len).toBeCloseTo(1, 4);
    }
  });
});
