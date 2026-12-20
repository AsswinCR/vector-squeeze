/**
 * Main-thread side of the embedding model: one shared worker, a tiny status
 * store React can subscribe to, and a promise-based embed() call.
 */
import { useSyncExternalStore } from 'react';

export type EmbedderStatus =
  | { state: 'idle' }
  | { state: 'loading'; progress: number | null }
  | { state: 'ready' }
  | { state: 'error'; message: string };

let status: EmbedderStatus = { state: 'idle' };
const listeners = new Set<() => void>();
const pending = new Map<number, { resolve: (v: Float32Array) => void; reject: (e: Error) => void }>();
let worker: Worker | null = null;
let nextId = 1;

function setStatus(s: EmbedderStatus) {
  status = s;
  listeners.forEach((l) => l());
}

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const msg = e.data;
    if (msg.type === 'progress') {
      setStatus({ state: 'loading', progress: msg.total ? msg.loaded / msg.total : null });
    } else if (msg.type === 'ready') {
      setStatus({ state: 'ready' });
    } else if (msg.type === 'result') {
      pending.get(msg.id)?.resolve(msg.vector);
      pending.delete(msg.id);
    } else if (msg.type === 'error') {
      const err = new Error(msg.message);
      if (msg.id) {
        pending.get(msg.id)?.reject(err);
        pending.delete(msg.id);
      }
      setStatus({ state: 'error', message: friendly(msg.message) });
    }
  };
  worker.onerror = (e) => setStatus({ state: 'error', message: friendly(e.message) });
  return worker;
}

function friendly(raw: string) {
  return `The AI model couldn't load. Check your internet connection and try again. (Details: ${raw || 'unknown error'})`;
}

/** Start downloading the model (safe to call many times). */
export function loadModel() {
  if (status.state === 'loading' || status.state === 'ready') return;
  setStatus({ state: 'loading', progress: null });
  // In development only, add ?simulate-model-error to the URL to see the error screen.
  const simulateError = import.meta.env.DEV && location.search.includes('simulate-model-error');
  getWorker().postMessage({ type: 'load', simulateError });
}

/** Turn a sentence into its 384-number vector. */
export function embed(text: string): Promise<Float32Array> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ type: 'embed', id, text });
  });
}

export function useEmbedderStatus(): EmbedderStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}
