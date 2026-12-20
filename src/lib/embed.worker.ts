/// <reference lib="webworker" />
/**
 * Runs the embedding model off the main thread so animations stay smooth.
 *
 * Messages in:  { type: 'load' } | { type: 'embed', id, text }
 * Messages out: { type: 'progress', loaded, total } | { type: 'ready' }
 *               { type: 'result', id, vector } | { type: 'error', id?, message }
 */
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import { MODEL_DTYPE, MODEL_ID } from './model-config';

env.allowLocalModels = false; // always fetch from the Hugging Face CDN (then browser cache)

let model: Promise<FeatureExtractionPipeline> | null = null;
const files = new Map<string, { loaded: number; total: number }>();

function load() {
  model ??= pipeline('feature-extraction', MODEL_ID, {
    dtype: MODEL_DTYPE,
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status === 'progress' && p.file && p.total) {
        files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
        let loaded = 0;
        let total = 0;
        for (const f of files.values()) {
          loaded += f.loaded;
          total += f.total;
        }
        postMessage({ type: 'progress', loaded, total });
      }
    },
  }) as Promise<FeatureExtractionPipeline>;
  return model;
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      // Dev-only switch for checking the error screen (see embedder.ts).
      if (msg.simulateError) throw new Error('Simulated download failure (dev mode test)');
      await load();
      postMessage({ type: 'ready' });
    } else if (msg.type === 'embed') {
      const m = await load();
      const out = await m(msg.text, { pooling: 'mean', normalize: true });
      const vector = new Float32Array(out.data as Float32Array);
      postMessage({ type: 'result', id: msg.id, vector }, [vector.buffer]);
    }
  } catch (err) {
    model = null; // allow a retry to start fresh
    files.clear();
    postMessage({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) });
  }
};
