/** Small vector helpers used by search and display. */

/** Dot product. For unit-length vectors this is the cosine similarity (−1…1). */
export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** Largest absolute value, used to scale bars so they fill their box. */
export function maxAbs(v: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < v.length; i++) m = Math.max(m, Math.abs(v[i]));
  return m;
}

/**
 * Indices of the k highest scores, best first.
 * A simple partial sort: fine for a few thousand items.
 */
export function topK(scores: ArrayLike<number>, k: number): number[] {
  const idx: number[] = [];
  for (let i = 0; i < scores.length; i++) {
    if (idx.length < k) {
      idx.push(i);
      idx.sort((a, b) => scores[b] - scores[a]);
    } else if (scores[i] > scores[idx[k - 1]]) {
      idx[k - 1] = i;
      idx.sort((a, b) => scores[b] - scores[a]);
    }
  }
  return idx;
}
