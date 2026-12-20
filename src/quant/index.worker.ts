/// <reference lib="webworker" />
/** Builds the four indexes (incl. ~2 s of PQ k-means) off the main thread. */
import { buildIndex } from './index';

self.onmessage = (e: MessageEvent<{ vectors: Float32Array; count: number; dim: number }>) => {
  try {
    const { vectors, count, dim } = e.data;
    const t = performance.now();
    const index = buildIndex(vectors, count, dim);
    postMessage({ type: 'done', index, ms: performance.now() - t });
  } catch (err) {
    postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
