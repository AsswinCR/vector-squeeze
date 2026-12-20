/**
 * Measuring speed honestly in a browser.
 *
 * One search over 1,000 vectors takes well under a millisecond, which is below
 * what a single timer reading can see reliably. So we run it many times in
 * batches and take the median batch, which ignores hiccups like garbage
 * collection.
 */
import { seededRandom } from './pq';

const now = () => performance.now();

/** Milliseconds per call of `fn`: the median over several timed batches. */
export function timeIt(fn: () => void, { budgetMs = 30, batches = 5 } = {}): number {
  fn(); // warm-up: let the JavaScript engine optimize the code first
  const perBatchMs = budgetMs / batches;
  // Find how many calls fill one batch.
  let reps = 1;
  for (;;) {
    const t = now();
    for (let i = 0; i < reps; i++) fn();
    if (now() - t >= perBatchMs || reps >= 1 << 16) break;
    reps *= 2;
  }
  const samples: number[] = [];
  for (let b = 0; b < batches; b++) {
    const t = now();
    for (let i = 0; i < reps; i++) fn();
    samples.push((now() - t) / reps);
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)];
}

/** Standard normal random numbers (Box–Muller) from a uniform generator. */
export function gaussian(rand: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u = 0;
    while (u === 0) u = rand();
    const v = rand();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
}

/**
 * Make `n` realistic-looking unit vectors by copying library vectors and
 * nudging each number a little (then rescaling to length 1). Used only for the
 * speed test, so timing is measured on a bigger pile than our 1,028 sentences.
 */
export function makeSynthetic(base: Float32Array, count: number, dim: number, n: number, noise = 0.025, seed = 99): Float32Array {
  const g = gaussian(seededRandom(seed));
  const out = new Float32Array(n * dim);
  for (let i = 0; i < n; i++) {
    const src = (i % count) * dim;
    let len = 0;
    for (let d = 0; d < dim; d++) {
      const x = base[src + d] + noise * g();
      out[i * dim + d] = x;
      len += x * x;
    }
    const inv = 1 / Math.sqrt(len);
    for (let d = 0; d < dim; d++) out[i * dim + d] *= inv;
  }
  return out;
}

/** 0.0042 ms → "4.2 µs", 1500 ms → "1.5 s", 90,000 ms → "1.5 min". */
export function formatDuration(ms: number): string {
  if (ms < 1) {
    const us = ms * 1000;
    return `${us < 10 ? us.toFixed(1) : Math.round(us)} µs`;
  }
  if (ms < 1000) return `${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s < 10 ? s.toFixed(1) : Math.round(s)} s`;
  const min = s / 60;
  if (min < 60) return `${min < 10 ? min.toFixed(1) : Math.round(min)} min`;
  const h = min / 60;
  return `${h < 10 ? h.toFixed(1) : Math.round(h)} h`;
}
