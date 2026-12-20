import { useEffect, useState } from 'react';
import type { Dataset } from './data';
import type { QuantIndex } from '../quant';
import { DIM } from './model-config';

export type IndexState =
  | { state: 'waiting' }
  | { state: 'building' }
  | { state: 'ready'; index: QuantIndex; ms: number }
  | { state: 'error'; message: string };

/** Build the quantized indexes in a worker once the dataset has loaded. */
export function useIndex(data: Dataset | null): IndexState {
  const [s, setS] = useState<IndexState>({ state: 'waiting' });
  useEffect(() => {
    if (!data) return;
    const w = new Worker(new URL('../quant/index.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      if (e.data.type === 'done') setS({ state: 'ready', index: e.data.index, ms: e.data.ms });
      else setS({ state: 'error', message: e.data.message });
      w.terminate();
    };
    w.onerror = (e) => setS({ state: 'error', message: e.message });
    // Copy, so the dataset stays usable on this thread.
    w.postMessage({ vectors: data.vectors.slice(), count: data.count, dim: DIM, pq: data.pqCentroids?.slice() });
    return () => w.terminate();
  }, [data]);
  // Once data exists but the worker hasn't answered yet, we are building.
  return data && s.state === 'waiting' ? { state: 'building' } : s;
}
