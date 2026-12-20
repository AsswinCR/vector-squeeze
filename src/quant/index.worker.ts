/// <reference lib="webworker" />
/** Builds the four indexes off the main thread (encoding ~1,000 vectors four ways). */
import { buildIndex } from './index';

self.onmessage = (e: MessageEvent<{ vectors: Float32Array; count: number; dim: number; pq?: Float32Array }>) => {
  try {
    const { vectors, count, dim, pq } = e.data;
    const t = performance.now();
    const index = buildIndex(vectors, count, dim, pq);
    postMessage({ type: 'done', index, ms: performance.now() - t });
  } catch (err) {
    postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
