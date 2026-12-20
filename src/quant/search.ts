/**
 * Search the library in each storage mode, optionally rescore, and measure
 * how many of the true top results each mode found (recall@k).
 */
import { scoreInt8 } from './int8';
import { quantizeBinary, scoreBinary } from './binary';
import { scorePQ } from './pq';
import { scoreTurbo } from './turbo';
import type { Mode } from './memory';
import type { QuantIndex } from './index';
import { dot, topK } from '../lib/vec';

export type SearchOptions = {
  k?: number;
  /** Re-rank the compressed mode's top candidates with the original vectors. */
  rescore?: boolean;
  /** How many candidates to fetch before rescoring. */
  candidates?: number;
};

export type Hit = { id: number; score: number };

/** One approximate score per library vector, using only the compressed data. */
export function scoreAll(query: Float32Array, mode: Mode, index: QuantIndex): Float32Array {
  const { count, dim } = index;
  switch (mode) {
    case 'fp32': {
      const s = new Float32Array(count);
      for (let n = 0; n < count; n++) s[n] = dot(query, index.fp32.subarray(n * dim, (n + 1) * dim));
      return s;
    }
    case 'int8':
      return scoreInt8(query, index.int8.codes, count, index.int8.params);
    case 'binary':
      return scoreBinary(quantizeBinary(query), index.binary.codes, count, dim);
    case 'pq':
      return scorePQ(query, index.pq.codes, count, index.pq.codebook);
    case 'turbo':
      return scoreTurbo(query, index.turbo.store, index.turbo.model);
  }
}

/**
 * Top-k search. With rescoring, the compressed scores only pick a short list
 * of candidates; the final order and scores come from the original vectors.
 */
export function search(query: Float32Array, mode: Mode, index: QuantIndex, opts: SearchOptions = {}): Hit[] {
  const { k = 10, rescore = false, candidates = 40 } = opts;
  const approx = scoreAll(query, mode, index);
  if (!rescore || mode === 'fp32') {
    return topK(approx, k).map((id) => ({ id, score: approx[id] }));
  }
  const dim = index.dim;
  const shortlist = topK(approx, Math.max(k, candidates));
  const exact = shortlist.map((id) => ({ id, score: dot(query, index.fp32.subarray(id * dim, (id + 1) * dim)) }));
  exact.sort((a, b) => b.score - a.score);
  return exact.slice(0, k);
}

/** Share of the true top results (from exact search) that also appear in `found`. */
export function recallAtK(found: Hit[], truth: Hit[]): number {
  if (truth.length === 0) return 1;
  const want = new Set(truth.map((h) => h.id));
  let hits = 0;
  for (const h of found) if (want.has(h.id)) hits++;
  return hits / truth.length;
}

/**
 * Average recall@k over many queries: a steadier number than one query.
 * Each query is a library vector; exact FP32 search is the answer key.
 */
export function averageRecall(index: QuantIndex, queryIds: number[], mode: Mode, opts: SearchOptions = {}): number {
  let total = 0;
  for (const id of queryIds) {
    const q = index.fp32.subarray(id * index.dim, (id + 1) * index.dim);
    const truth = search(q, 'fp32', index, opts);
    total += recallAtK(search(q, mode, index, opts), truth);
  }
  return total / queryIds.length;
}
