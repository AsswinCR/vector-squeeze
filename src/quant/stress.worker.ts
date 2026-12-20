/// <reference lib="webworker" />
/**
 * Speed test on a bigger pile of vectors, off the main thread.
 *
 * 1. Make N synthetic vectors from the library (see makeSynthetic).
 * 2. Build each index and time it (PQ also times k-means training).
 * 3. Time searches in each mode, with and without rescoring.
 * 4. Measure recall@10 against exact search on the same pile.
 */
import { fitInt8, quantizeInt8 } from './int8';
import { quantizeBinary } from './binary';
import { encodePQ, trainPQ, type PQCodebook } from './pq';
import { MODES, PQ_K, PQ_M, type Mode } from './memory';
import { recallAtK, search } from './search';
import { makeSynthetic, timeIt } from './speed';
import type { QuantIndex } from './index';
import { encodeTurboAll, makeTurboModel, type TurboSettings } from './turbo';

export type StressInput = { base: Float32Array; count: number; dim: number; pq: Float32Array | null; n: number; turbo: TurboSettings };
export type StressResult = {
  n: number;
  queries: number;
  buildMs: Record<Mode, number>;
  pqTrainMs: number;
  pqTrainedOn: number;
  /** Making TurboQuant's random rotation: no data involved. */
  turboSetupMs: number;
  turbo: TurboSettings;
  queryMs: Record<Mode, number>;
  queryMsRescored: Record<Mode, number>;
  recall: Record<Mode, number>;
  recallRescored: Record<Mode, number>;
};

const QUERIES = 25;
const now = () => performance.now();
const say = (text: string, step: number, of: number) => postMessage({ type: 'progress', text, step, of });

self.onmessage = (e: MessageEvent<StressInput>) => {
  try {
    const { base, count, dim, n } = e.data;
    const STEPS = 8;

    say(`Making ${n.toLocaleString()} test vectors…`, 1, STEPS);
    const fp32 = makeSynthetic(base, count, dim, n);

    const buildMs = { fp32: 0 } as Record<Mode, number>;

    say('Building the INT8 index…', 2, STEPS);
    let t = now();
    const params = fitInt8(fp32, n, dim);
    const int8 = new Uint8Array(n * dim);
    for (let i = 0; i < n; i++) int8.set(quantizeInt8(fp32.subarray(i * dim, (i + 1) * dim), params), i * dim);
    buildMs.int8 = now() - t;

    say('Building the binary index…', 3, STEPS);
    t = now();
    const bytes = dim / 8;
    const bin = new Uint8Array(n * bytes);
    for (let i = 0; i < n; i++) bin.set(quantizeBinary(fp32.subarray(i * dim, (i + 1) * dim)), i * bytes);
    buildMs.binary = now() - t;

    say(`Training the PQ codebook (k-means on ${count.toLocaleString()} library vectors)…`, 4, STEPS);
    t = now();
    const trained = trainPQ(base, count, dim, { M: PQ_M, K: PQ_K });
    const pqTrainMs = now() - t;
    // Encode with the build-time codebook when available, so results match the rest of the app.
    const codebook: PQCodebook = e.data.pq ? { M: PQ_M, K: PQ_K, dsub: dim / PQ_M, centroids: e.data.pq } : trained;

    say('Encoding every vector as 48 PQ pattern IDs…', 5, STEPS);
    t = now();
    const pqCodes = new Uint8Array(n * PQ_M);
    for (let i = 0; i < n; i++) pqCodes.set(encodePQ(fp32.subarray(i * dim, (i + 1) * dim), codebook), i * PQ_M);
    buildMs.pq = now() - t;

    say('TurboQuant: making the random spin (no training), then encoding…', 6, STEPS);
    t = now();
    const model = makeTurboModel(dim, e.data.turbo);
    const turboSetupMs = now() - t;
    t = now();
    const store = encodeTurboAll(fp32, n, model);
    buildMs.turbo = now() - t;

    const index: QuantIndex = {
      count: n,
      dim,
      fp32,
      int8: { params, codes: int8 },
      binary: { codes: bin },
      pq: { codebook, codes: pqCodes },
      turbo: { model, store },
    };

    // Queries: library sentences (their nudged copies are in the pile, but not them exactly).
    const qs = Array.from({ length: QUERIES }, (_, i) => base.subarray(((i * 41) % count) * dim, (((i * 41) % count) + 1) * dim));

    say('Timing searches in every mode…', 7, STEPS);
    const queryMs = {} as Record<Mode, number>;
    const queryMsRescored = {} as Record<Mode, number>;
    for (const m of MODES) {
      let qi = 0;
      queryMs[m] = timeIt(() => search(qs[qi++ % QUERIES], m, index, { k: 10 }), { budgetMs: 250 });
      queryMsRescored[m] =
        m === 'fp32' ? queryMs[m] : timeIt(() => search(qs[qi++ % QUERIES], m, index, { k: 10, rescore: true }), { budgetMs: 250 });
    }

    say('Measuring recall@10 against exact search…', 8, STEPS);
    const recall = { fp32: 0, int8: 0, binary: 0, pq: 0, turbo: 0 } as Record<Mode, number>;
    const recallRescored = { ...recall };
    for (const q of qs) {
      const truth = search(q, 'fp32', index, { k: 10 });
      for (const m of MODES) {
        recall[m] += recallAtK(search(q, m, index, { k: 10 }), truth) / QUERIES;
        recallRescored[m] += recallAtK(search(q, m, index, { k: 10, rescore: true }), truth) / QUERIES;
      }
    }

    const result: StressResult = { n, queries: QUERIES, buildMs, pqTrainMs, pqTrainedOn: count, turboSetupMs, turbo: e.data.turbo, queryMs, queryMsRescored, recall, recallRescored };
    postMessage({ type: 'done', result });
  } catch (err) {
    postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
