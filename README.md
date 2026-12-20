# Vector Squeeze

**Learn vector quantization by watching it happen.** Type a sentence and see it become 384 numbers. Then squeeze those numbers four different ways and race the results to see exactly how much search accuracy you lose.

### ▶ Live app: **https://asswincr.github.io/vector-squeeze/**

Everything runs in your browser: no backend, no API keys, and nothing you type leaves your device. The first visit downloads a ~23 MB AI model, which your browser then caches.

![Screen 1: a sentence becomes 384 colored bars](docs/screenshots/1-text-to-vector.png)

---

## The four screens

### 1 · Text → vector
Type a sentence and its 384 numbers grow in as bars: blue for positive, pink for negative. Click a bar, or use the arrow keys, to read its value. The app also shows the closest of its 1,028 library sentences, as proof that the numbers capture meaning.

### 2 · Squeeze it
Switch between four storage modes and watch the bars change over dashed outlines of the originals. Click any bar or piece to see its **before → stored → restored** values.

![Screen 2: product quantization, with 48 pieces flipped to codebook IDs](docs/screenshots/2-squeeze-pq.png)

### 3 · Search race
One query, four copies of the library, side by side. Each lane shows **recall@10** against exact search and the **memory used**. Results that differ from Flat get a striped red highlight. Flip **rescoring** on to see accuracy come back. A live benchmark averages recall over 100 queries.

![Screen 3: four search lanes with recall and memory](docs/screenshots/3-search-race.png)

### 4 · Scale it up
Slide from 1,000 to 1 billion vectors and see the RAM each mode needs. These are estimates: they include the PQ codebook and the INT8 table, but exclude index overhead.

![Screen 4: memory at 1 billion vectors](docs/screenshots/4-scale.png)

<img src="docs/screenshots/5-mobile-dark.png" alt="Mobile, dark mode" width="260" align="right">

**Also:** it works on phones, follows your dark mode setting, can be used fully with the keyboard, and respects "reduce motion". If the model can't download, it shows a clear error with a Try again button.

<br clear="right">

---

## How each method works

Every sentence becomes a vector of **384 numbers** (all-MiniLM-L6-v2, normalized to length 1, so dot product = cosine similarity).

| Mode | Stored per vector | How | Shared extra memory |
|---|---|---|---|
| **Flat FP32** | 1,536 bytes | Every number as a 32-bit float (4 bytes). Exact. | none |
| **Scalar INT8** | 384 bytes (4× smaller) | Learn each dimension's min and max from the library, cut that range into 256 levels, and store the nearest level as 1 byte. | min + step per dimension: 3 KB |
| **Binary** | 48 bytes (32× smaller) | Keep only the sign: `> 0` → 1, else 0. Compare by counting differing bits (Hamming distance). | none |
| **Product quantization (PQ)** | 48 bytes (32× smaller) | Cut the vector into 48 pieces of 8 numbers. For each piece position, k-means learns 256 typical patterns (the **codebook**). Store each piece as the 1-byte ID of its nearest pattern. | codebook 48 × 256 × 8 floats: 384 KB |

**Searching without decompressing.**
- **INT8:** `q · restored = Σ q·min + Σ (q·step)·code`. The first sum is the same for every vector, so it's computed once per query.
- **PQ:** precompute a 48 × 256 table of partial dot products. Each vector's score is then just 48 table lookups added up.
- **Binary:** the score is `1 − 2·(differing bits / 384)`.

**Rescoring.** Each compressed copy picks its top 40 candidates, then re-ranks only those 40 with the original FP32 vectors. You keep the cheap scan and get almost all the accuracy back, but the originals must still be stored somewhere, usually on disk.

**Recall@10** is the share of the true top 10 (from exact FP32 search) that a method also returns. All accuracy numbers in the app are computed live in your browser.

---

## Run it yourself

You need Node.js 22.12 or newer (tested on 24 and 26).

```bash
git clone https://github.com/AsswinCR/vector-squeeze.git
cd vector-squeeze
npm install
npm run dev        # http://localhost:5173/vector-squeeze/
```

`npm run dev` first runs the build-time steps if needed:
1. `scripts/embed.ts` embeds every sentence with Transformers.js (downloads the model once, about 2 s on a laptop).
2. `scripts/train-pq.ts` trains the PQ codebook with k-means (about 2 s).

Other commands:

```bash
npm test           # 33 unit tests (Vitest)
npm run build      # production build in dist/
npm run sentences  # regenerate data/sentences.json (seeded, so it's repeatable)
```

Every push to `main` runs the tests, builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

### Project layout

```
scripts/            build-time: make-sentences, embed, train-pq
data/               the 1,028 generated sentences
src/quant/          the quantization code (small, commented, tested)
  int8.ts           fit / quantize / dequantize / score on bytes
  binary.ts         pack signs into bits, Hamming distance
  pq.ts             k-means codebook, encode / decode, lookup-table scoring
  memory.ts         bytes per vector + codebook/table sizes
  search.ts         search, rescoring, recall@k
src/lib/            model worker, dataset loading, helpers
src/screens/        the four screens
src/components/     bars, mode tiles, PQ pieces
```

---

## What I learned

- **Meaning lives in the pattern, not in any one number.** No single bar means anything, yet "My cat sleeps on the warm laptop" lands next to "Kitten naps all afternoon on the warm laptop" (similarity 0.78).
- **INT8 is nearly free.** It's 4× smaller with over 99.99% similarity to the original (it rounds to 100.00% on screen) and about 99.7% recall@10. The 256 levels are finer than the differences that matter.
- **Binary is shockingly good for 1 bit per number.** It's 32× smaller and still about 85% recall@10, because the *direction* of each number carries most of the meaning.
- **PQ beats binary at the same 48 bytes** (about 91% recall), because it matches 8-number *patterns* instead of single signs. But it depends on its training data: library sentences restore at 93% similarity, new sentences at about 86%.
- **Rescoring changes everything.** Re-ranking just 40 candidates with the originals brings INT8 and PQ to 100% recall and binary to about 99.5%.
- **Fixed costs matter at small scale.** At 1,000 vectors, PQ's 384 KB codebook is 89% of its memory, more than binary in total. At 1 billion vectors it's a rounding error: FP32 needs about 1.4 TB, while Binary and PQ need about 45 GB.
- **Measure in the real environment.** In-browser codebook training took 2 s in Node but 8.6 s in Chrome on the live site, so it moved to build time.

The full stage-by-stage diary is in [LEARNING_LOG.md](LEARNING_LOG.md).

---

## Credits

- Embedding model: [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) (Apache-2.0), via the ONNX build [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) and [Transformers.js](https://github.com/huggingface/transformers.js).
- Fonts: Bricolage Grotesque and JetBrains Mono (Google Fonts, OFL).
- Sentences generated from hand-written templates in `scripts/make-sentences.ts`.
