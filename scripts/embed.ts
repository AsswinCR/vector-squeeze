/**
 * Build-time step: turn every sentence into a 384-number vector.
 *
 * Uses the same model and settings the browser uses (all-MiniLM-L6-v2, q8
 * weights, mean pooling, unit length), so a query typed in the app lands in
 * the same "meaning space" as these precomputed vectors.
 *
 * Output (served as static files):
 *   public/data/sentences.json   [{ text, topic }]
 *   public/data/embeddings.bin   N × 384 little-endian float32
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { pipeline } from '@huggingface/transformers';
import { MODEL_ID, MODEL_DTYPE, DIM } from '../src/lib/model-config';

const SRC = 'data/sentences.json';
const OUT_DIR = 'public/data';
const OUT_BIN = `${OUT_DIR}/embeddings.bin`;
const OUT_TXT = `${OUT_DIR}/sentences.json`;

// Skip the slow part if nothing changed since last time.
if (existsSync(OUT_BIN) && existsSync(OUT_TXT) && statSync(OUT_BIN).mtimeMs > statSync(SRC).mtimeMs) {
  console.log('Embeddings are up to date, skipping.');
  process.exit(0);
}

const sentences: { text: string; topic: string }[] = JSON.parse(readFileSync(SRC, 'utf8'));
console.log(`Embedding ${sentences.length} sentences with ${MODEL_ID} (${MODEL_DTYPE})…`);

const extractor = await pipeline('feature-extraction', MODEL_ID, { dtype: MODEL_DTYPE });
const all = new Float32Array(sentences.length * DIM);
const BATCH = 64;
for (let i = 0; i < sentences.length; i += BATCH) {
  const batch = sentences.slice(i, i + BATCH).map((s) => s.text);
  const out = await extractor(batch, { pooling: 'mean', normalize: true });
  all.set(out.data as Float32Array, i * DIM);
  process.stdout.write(`\r  ${Math.min(i + BATCH, sentences.length)}/${sentences.length}`);
}

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT_BIN, Buffer.from(all.buffer));
writeFileSync(OUT_TXT, JSON.stringify(sentences));
console.log(`\nWrote ${OUT_BIN} (${(all.byteLength / 1024).toFixed(0)} KB)`);
