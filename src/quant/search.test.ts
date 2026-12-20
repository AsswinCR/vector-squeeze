import { describe, expect, it } from 'vitest';
import { buildIndex } from './index';
import { averageRecall, recallAtK, search } from './search';
import { seededRandom } from './pq';
import { dot } from '../lib/vec';

/** Clustered unit vectors, so neighbors are meaningful (like real embeddings). */
function clustered(count: number, dim: number, seed = 1) {
  const r = seededRandom(seed);
  const centers = Array.from({ length: 20 }, () => Array.from({ length: dim }, () => r() - 0.5));
  const out = new Float32Array(count * dim);
  for (let n = 0; n < count; n++) {
    const c = centers[n % 20];
    let len = 0;
    for (let d = 0; d < dim; d++) {
      const x = c[d] + (r() - 0.5) * 0.6;
      out[n * dim + d] = x;
      len += x * x;
    }
    for (let d = 0; d < dim; d++) out[n * dim + d] /= Math.sqrt(len);
  }
  return out;
}

describe('search', () => {
  const dim = 384;
  const count = 400;
  const index = buildIndex(clustered(count, dim), count, dim);
  const q = index.fp32.slice(0, dim);

  it('exact search returns the best matches in order, starting with the query itself', () => {
    const hits = search(q, 'fp32', index, { k: 5 });
    expect(hits[0].id).toBe(0);
    expect(hits[0].score).toBeCloseTo(1, 5);
    for (let i = 1; i < hits.length; i++) expect(hits[i - 1].score).toBeGreaterThanOrEqual(hits[i].score);
  });

  it('rescored results carry exact scores', () => {
    const hits = search(q, 'binary', index, { k: 5, rescore: true });
    for (const h of hits) expect(h.score).toBeCloseTo(dot(q, index.fp32.subarray(h.id * dim, (h.id + 1) * dim)), 5);
  });

  it('recall@k counts overlap with the true top-k', () => {
    const truth = [1, 2, 3, 4].map((id) => ({ id, score: 0 }));
    const found = [1, 9, 3, 8].map((id) => ({ id, score: 0 }));
    expect(recallAtK(found, truth)).toBe(0.5);
  });

  it('INT8 keeps recall near perfect; rescoring never hurts binary or PQ much', () => {
    const queries = Array.from({ length: 30 }, (_, i) => i * 13);
    expect(averageRecall(index, queries, 'fp32')).toBe(1);
    expect(averageRecall(index, queries, 'int8')).toBeGreaterThan(0.9);
    for (const m of ['binary', 'pq'] as const) {
      const plain = averageRecall(index, queries, m);
      const rescored = averageRecall(index, queries, m, { rescore: true });
      expect(rescored).toBeGreaterThanOrEqual(plain - 0.02);
    }
  });
});
