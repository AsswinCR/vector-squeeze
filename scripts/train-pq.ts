/**
 * Build-time step: learn the PQ codebook (k-means) once, so visitors don't
 * have to wait for it. Uses the exact same, unit-tested trainPQ() the app has.
 *
 * Output: public/data/pq-codebook.bin  (48 × 256 × 8 little-endian float32 = 384 KB)
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { trainPQ } from '../src/quant/pq';
import { PQ_K, PQ_M } from '../src/quant/memory';
import { DIM } from '../src/lib/model-config';

const IN = 'public/data/embeddings.bin';
const OUT = 'public/data/pq-codebook.bin';

if (existsSync(OUT) && statSync(OUT).mtimeMs > statSync(IN).mtimeMs && statSync(OUT).mtimeMs > statSync('src/quant/pq.ts').mtimeMs) {
  console.log('PQ codebook is up to date, skipping.');
  process.exit(0);
}

const buf = readFileSync(IN);
const vectors = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const count = vectors.length / DIM;
const t = performance.now();
const cb = trainPQ(vectors, count, DIM, { M: PQ_M, K: PQ_K });
writeFileSync(OUT, Buffer.from(cb.centroids.buffer));
console.log(`Trained PQ codebook on ${count} vectors in ${(performance.now() - t).toFixed(0)} ms → ${OUT}`);
