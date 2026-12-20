/**
 * Builds all four "indexes" for the dataset: the same vectors stored four ways.
 */
import { fitInt8, quantizeInt8, type Int8Params } from './int8';
import { quantizeBinary } from './binary';
import { encodePQ, trainPQ, type PQCodebook } from './pq';
import { PQ_K, PQ_M } from './memory';
import { DEFAULT_TURBO, encodeTurboAll, makeTurboModel, type TurboModel, type TurboSettings, type TurboStore } from './turbo';

export type QuantIndex = {
  count: number;
  dim: number;
  fp32: Float32Array;
  int8: { params: Int8Params; codes: Uint8Array };
  binary: { codes: Uint8Array };
  pq: { codebook: PQCodebook; codes: Uint8Array };
  turbo: { model: TurboModel; store: TurboStore };
};

/**
 * `pqCentroids`: a codebook trained ahead of time (at build time). If it is
 * missing, the codebook is trained here instead (slower, same result).
 */
export function buildIndex(
  vectors: Float32Array,
  count: number,
  dim: number,
  pqCentroids?: Float32Array,
  turbo: TurboSettings = DEFAULT_TURBO,
): QuantIndex {
  const params = fitInt8(vectors, count, dim);
  const int8Codes = new Uint8Array(count * dim);
  const binBytes = Math.ceil(dim / 8);
  const binCodes = new Uint8Array(count * binBytes);
  const codebook: PQCodebook =
    pqCentroids && pqCentroids.length === PQ_M * PQ_K * (dim / PQ_M)
      ? { M: PQ_M, K: PQ_K, dsub: dim / PQ_M, centroids: pqCentroids }
      : trainPQ(vectors, count, dim, { M: PQ_M, K: PQ_K });
  const pqCodes = new Uint8Array(count * PQ_M);

  for (let n = 0; n < count; n++) {
    const v = vectors.subarray(n * dim, (n + 1) * dim);
    int8Codes.set(quantizeInt8(v, params), n * dim);
    binCodes.set(quantizeBinary(v), n * binBytes);
    pqCodes.set(encodePQ(v, codebook), n * PQ_M);
  }
  // TurboQuant needs no training: the model comes from a seed, then encode.
  const model = makeTurboModel(dim, turbo);
  const store = encodeTurboAll(vectors, count, model);
  return {
    count,
    dim,
    fp32: vectors,
    int8: { params, codes: int8Codes },
    binary: { codes: binCodes },
    pq: { codebook, codes: pqCodes },
    turbo: { model, store },
  };
}
