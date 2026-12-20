import { DIM } from './model-config';

export type Sentence = { text: string; topic: string };
export type Dataset = {
  sentences: Sentence[];
  /** All vectors back to back: vector i lives at [i*DIM, (i+1)*DIM). */
  vectors: Float32Array;
  count: number;
  /** PQ codebook trained at build time (null if the file is missing). */
  pqCentroids: Float32Array | null;
};

/** Read vector i out of the flat array (no copy). */
export function vectorAt(data: Dataset, i: number): Float32Array {
  return data.vectors.subarray(i * DIM, (i + 1) * DIM);
}

/** Load the sentences and their precomputed embeddings (made at build time). */
export async function loadDataset(): Promise<Dataset> {
  const base = import.meta.env.BASE_URL;
  const [sRes, vRes, pqRes] = await Promise.all([
    fetch(`${base}data/sentences.json`),
    fetch(`${base}data/embeddings.bin`),
    fetch(`${base}data/pq-codebook.bin`).catch(() => null),
  ]);
  if (!sRes.ok || !vRes.ok) throw new Error('Could not load the sentence dataset.');
  const sentences: Sentence[] = await sRes.json();
  const vectors = new Float32Array(await vRes.arrayBuffer());
  if (vectors.length !== sentences.length * DIM) {
    throw new Error('Dataset is corrupted: vector count does not match sentence count.');
  }
  const pqCentroids = pqRes?.ok ? new Float32Array(await pqRes.arrayBuffer()) : null;
  return { sentences, vectors, count: sentences.length, pqCentroids };
}
