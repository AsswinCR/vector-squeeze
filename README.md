<div align="center">

# 🗜️ Vector Squeeze

**Learn vector quantization by watching it happen.**

Type a sentence, watch it become 384 numbers, squeeze those numbers five different ways,<br>
and race the results to see exactly how much search accuracy you lose.

### [▶ Open the live app](https://asswincr.github.io/vector-squeeze/)

Runs entirely in your browser · no backend · no API keys · nothing you type leaves your device

<img src="docs/gifs/text-to-vector.gif" alt="A sentence turns into 384 animated bars" width="760">

</div>

---

## Contents

1. [The problem: AI search runs out of memory](#1-the-problem-ai-search-runs-out-of-memory)
2. [The idea: squeeze the numbers](#2-the-idea-squeeze-the-numbers)
3. [The app, screen by screen](#3-the-app-screen-by-screen)
4. [How each method works](#4-how-each-method-works)
5. [Results: accuracy, compression, speed](#5-results-accuracy-compression-speed)
6. [Run it yourself](#6-run-it-yourself)
7. [What I learned](#7-what-i-learned)
8. [Credits and sources](#8-credits-and-sources)

---

## 1. The problem: AI search runs out of memory

When you ask an AI-powered search engine a question, it doesn't look for matching *words*. An AI model first turns every sentence into a **vector**: a list of numbers that captures its meaning. Here, that's **384 numbers per sentence**. Sentences with similar meanings get similar numbers. "My cat sleeps on the warm laptop" lands right next to "Kitten naps all afternoon on the warm laptop", though they share few words.

To answer a question, the engine turns the question into a vector too, then compares it with the stored vectors to find the closest ones. Each number is normally a 32-bit float (4 bytes), so one sentence costs **384 × 4 = 1,536 bytes**. That sounds tiny, until you multiply it by a billion.

<img src="docs/diagrams/ram-wall.svg" alt="Animated chart: 1 billion vectors need 1.40 TB at full precision, far beyond a 16 GB laptop or an 80 GB GPU. Squeezed to 48 bytes each, they need 45 GB and fit on one GPU." width="100%">

For fast search, vectors must sit in **RAM** (or GPU memory), not on disk. RAM is the expensive, limited part of every machine: a laptop has around 16 GB and a top GPU around 80 GB. A billion full-precision vectors need about **1.4 TB**, which means a cluster of machines.

And it isn't only about *fitting*. A search has to **read** the vectors, and memory can only deliver so many bytes per second:

<img src="docs/diagrams/bandwidth.svg" alt="Animated diagram: the same memory pipe streams 1.43 TB per search for FP32 versus 45 GB for Binary or PQ, so about 32 compressed searches finish in the time of one full-precision search." width="100%">

> **The core problem:** bigger vectors mean more machines to buy *and* slower searches. Every byte saved per vector is saved a billion times over.

---

## 2. The idea: squeeze the numbers

**Quantization** stores each vector with fewer bits, accepting a small loss of precision. The question this app answers with real, live measurements is: *how much accuracy do you lose for each byte you save?*

<img src="docs/diagrams/squeeze-summary.svg" alt="Animated chart of bytes per vector and recall@10 for each method, from FP32 at 1,536 bytes and 100% to Binary at 48 bytes and 84.8%." width="100%">

**Recall@10** = of the true top 10 results (from exact full-precision search), how many does the squeezed copy also find? 100% means nothing was missed. All of these numbers are computed live in your browser, never typed in by hand.

---

## 3. The app, screen by screen

### ① Text → vector

Type anything. A real AI model ([all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)), running in your browser, turns it into 384 numbers that grow in as bars: blue for positive, pink for negative. The closest of the 1,028 library sentences appears below, as proof that the numbers capture meaning. (See the GIF at the top.)

### ② Squeeze it

Pick a storage mode and watch the bars change over dashed outlines of the originals. Click any bar to see its **before → stored → restored** values.

<p align="center"><img src="docs/gifs/squeeze-modes.gif" alt="Switching between FP32, INT8, Binary, PQ and TurboQuant changes the bars" width="760"></p>

In PQ mode, each 8-number piece flips to the ID of its closest codebook pattern:

<p align="center"><img src="docs/gifs/pq-flip.gif" alt="48 pieces flip over to show their codebook pattern IDs" width="760"></p>

In TurboQuant mode, you watch the three steps: the original numbers, the random **spin** that turns them into a known bell curve, and the **snap** to a few fixed levels:

<p align="center"><img src="docs/gifs/turbo-spin-snap.gif" alt="384 dots move from their original values into a bell curve, then snap into four columns" width="760"></p>

### ③ Search race

One query, five copies of the library, side by side. Each lane shows **recall@10**, **memory** and the **speed** of one search, measured live. Results that the exact search did *not* rank in its top 10 get a striped red highlight. Flip **rescoring** on and watch them disappear.

<p align="center"><img src="docs/gifs/race-rescore.gif" alt="Five search lanes; turning rescoring on removes the red wrong results" width="900"></p>

Below the lanes, recall is averaged over 100 queries, and a **speed test** builds a 20,000-vector pile to time index building and searching in every mode.

### ④ Scale it up

Slide from 1,000 to 1 billion vectors and watch the RAM bill per mode, which hardware it fits on, and an estimated search time based on your browser's measured speed.

<p align="center"><img src="docs/gifs/scale-sweep.gif" alt="Sliding from 1 thousand to 1 billion vectors grows the memory bars" width="760"></p>

<img src="docs/screenshots/5-mobile-dark.png" alt="The app on a phone in dark mode" width="230" align="right">

**Also:**
- Works on phones and follows your dark-mode setting.
- Fully usable with a keyboard (arrow keys move through the bars).
- Respects "reduce motion".
- Shows a clear error with a **Try again** button if the AI model can't download.

<br clear="right">

---

## 4. How each method works

Every vector has 384 numbers and length 1, so a dot product equals cosine similarity: higher means more similar.

### Flat FP32: the answer key
Every number is stored as a 32-bit float (**1,536 bytes**). It's exact, and it's what every other method is graded against.

### Scalar INT8: round to 256 levels
- **Problem:** 4 bytes per number is more precision than search needs.
- **Idea:** for each of the 384 positions, learn the usual min and max from the library, cut that range into 256 even steps, and store the nearest step as 1 byte.
- **Trade-off:** almost nothing lost; needs a small 3 KB table of mins and steps.
- **Numbers:** 384 B (4× smaller), **99.7%** recall@10.

<details><summary>Deep dive: scoring without decompressing</summary>

`restored = min + step × code`, so `q · restored = Σ q·min + Σ (q·step)·code`. The first sum is the same for every vector, so it's computed once per query. Code: [`src/quant/int8.ts`](src/quant/int8.ts).
</details>

### Binary: keep only the sign
- **Problem:** we want the most extreme compression possible.
- **Idea:** store 1 bit per number: `> 0 → 1`, else `0`. Compare two vectors by counting the bits that differ (Hamming distance).
- **Trade-off:** the size of every number is thrown away, and only its direction survives.
- **Numbers:** 48 B (32× smaller), **84.8%** recall@10. That's surprisingly good for 1 bit.

<details><summary>Deep dive</summary>

Bits are packed 8 per byte, and differing bits are counted with a 256-entry lookup table. The score is `1 − 2 · differing / 384`. Code: [`src/quant/binary.ts`](src/quant/binary.ts).
</details>

### Product quantization (PQ): learn typical patterns
- **Problem:** at 48 bytes, Binary wastes its budget, because a single sign carries little information.
- **Idea:** cut the vector into 48 pieces of 8 numbers. For each piece position, **k-means** learns 256 typical patterns (the *codebook*). Store each piece as the 1-byte ID of its closest pattern.
- **Trade-off:** it needs **training** on your data, plus a 384 KB codebook. That's huge at small scale and negligible at a billion vectors.
- **Numbers:** 48 B (32× smaller), **91.3%** recall@10.

<details><summary>Deep dive: asymmetric distance</summary>

For each query, precompute a 48 × 256 table of partial dot products (query piece · pattern). A vector's score is then just 48 table lookups added up, with no decompression. The codebook is trained at build time (`scripts/train-pq.ts`), because in-browser training took 8.6 s on the live site. Code: [`src/quant/pq.ts`](src/quant/pq.ts).
</details>

### TurboQuant: spin, then snap (new, 2025–26)
- **Problem:** PQ needs training, and its codebook can go stale when new data looks different. INT8's levels are also learned from data.
- **Idea** ([Zandieh, Daliri, Hadian & Mirrokni, ICLR 2026](https://arxiv.org/abs/2504.19874)): multiply every vector by one fixed **random rotation**. Lengths and angles don't change, so search still works. But afterwards every coordinate of *any* unit vector follows the **same known bell curve** (spread ≈ 1/√384 ≈ 0.051). So one tiny set of optimal levels (Lloyd-Max), computed once from that curve, fits every number. Each number snaps to its nearest level and is stored in **b bits**.
- **Trade-off:** no training and a dial from 1 to 4 bits, but a 576 KB rotation matrix in RAM and a matrix multiply per vector (slow in plain JavaScript).
- **Numbers:** 1 bit (48 B) **88.4%** · 2 bits (96 B) **93.5%** · 3 bits (144 B) **96.1%** · 4 bits (192 B) **98.1%**.

<details><summary>Deep dive: QJL and what this demo simplifies</summary>

- **Optional QJL step:** quantization slightly *shrinks* dot products on average (bias). QJL spends 1 bit per number on the leftover error `r`: it stores `sign(S·r)` for a random Gaussian matrix `S`, plus the error's length `γ`. The estimate `⟨q,x̃⟩ + (√(π/2)/d)·γ·⟨S·q, signs⟩` is then unbiased. In this app, QJL *lowered* top-10 recall at the same bit budget: unbiased but noisier scores rank worse than spending the bit on finer levels.
- **Test:** the computed levels match the paper's published values (±0.798/√d for 1 bit; ±0.453/√d and ±1.51/√d for 2 bits).
- **Simplifications:**
  - A dense 384×384 rotation is used; real systems often use a fast structured one.
  - Codes are held one per byte in memory, but memory figures count them packed.
  - γ is stored as a 4-byte float.
- The blog post says "zero accuracy loss", while the paper reports quality-neutral results at 3.5 bits and *marginal degradation* at 2.5 bits. This app's numbers side with the paper.
- Code: [`src/quant/turbo.ts`](src/quant/turbo.ts).
</details>

### Rescoring: get the accuracy back
Each compressed copy makes a quick shortlist of its top 40 candidates, then only those 40 are re-ranked with the original FP32 vectors. Recall jumps to **100%** for INT8 and PQ and **99.6%** for Binary. The catch: the originals must still be stored somewhere, usually on cheaper disk.

---

## 5. Results: accuracy, compression, speed

All measured in the app (Chrome on a laptop). The 20,000-vector pile is made of near-copies of the library, which makes recall harder than with real data.

| Mode | Bytes per vector | Recall@10 (1,028 sentences, 100 queries) | Search time (20,000 vectors) | Build time (20,000 vectors) |
|---|---|---|---|---|
| Flat FP32 | 1,536 | 100% (exact) | 9.0 ms | none |
| Scalar INT8 | 384 | 99.7% | 8.4 ms | 48 ms |
| Binary | 48 | 84.8% | 1.5 ms (6× faster) | 58 ms |
| PQ | 48 + 384 KB codebook | 91.3% | 1.4 ms (6.5× faster) | 3.5 s + **2.0 s training** |
| TurboQuant 2-bit | 96 + 576 KB rotation | 93.5% | 9.4 ms | 3.3 s + 0.2 s setup, **no training** |

**Reading the speed column honestly:**
- This is plain JavaScript on one CPU thread, checking every vector.
- INT8 isn't faster here because JavaScript does one multiply per number either way. On real hardware, INT8's win is moving 4× fewer bytes through memory, which a browser can't show.
- TurboQuant is slow here because it does a 384×384 matrix multiply per vector. The paper's speed comes from GPU kernels and packed bit tricks.
- Real databases use SIMD, GPUs and indexes (like HNSW) that skip most vectors. The *ratios* are the point, not the absolute times.

---

## 6. Run it yourself

You need Node.js 22.12 or newer (tested on 24 and 26).

```bash
git clone https://github.com/AsswinCR/vector-squeeze.git
cd vector-squeeze
npm install
npm run dev        # http://localhost:5173/vector-squeeze/
```

`npm run dev` first runs the build-time steps if needed:
1. `scripts/embed.ts` embeds every sentence with Transformers.js (downloads the model once).
2. `scripts/train-pq.ts` trains the PQ codebook with k-means (about 2 s).

```bash
npm test           # 43 unit tests (Vitest)
npm run build      # production build in dist/
npm run lint       # oxlint
```

Every push to `main` runs the tests, builds and deploys to GitHub Pages ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)).

<details><summary>Project layout</summary>

```
scripts/              build-time: make-sentences, embed, train-pq
data/                 the 1,028 generated sentences
src/quant/            the quantization code (small, commented, tested)
  int8.ts             fit / quantize / dequantize / score on bytes
  binary.ts           pack signs into bits, Hamming distance
  pq.ts               k-means codebook, encode / decode, lookup-table scoring
  turbo.ts            random rotation, Lloyd-Max levels, QJL, scoring
  memory.ts           bytes per vector + shared table sizes
  search.ts           search, rescoring, recall@k
  speed.ts            timing, synthetic vectors
  stress.worker.ts    the 20,000-vector speed test
src/lib/              model worker, dataset loading, helpers
src/screens/          the four screens
src/components/       bars, mode tiles, PQ pieces, TurboQuant animation
docs/                 diagrams (animated SVG), GIFs, screenshots
```
</details>

---

## 7. What I learned

- **Meaning lives in the pattern, not in any one number.** No single bar means anything, yet similar sentences land side by side.
- **INT8 is nearly free.** It's 4× smaller with over 99.99% similarity to the original and 99.7% recall@10.
- **One bit per number is shockingly good.** Binary keeps about 85% recall at 32× smaller, because the *direction* of each number carries most of the meaning.
- **At equal bytes, learning beats guessing on familiar data.** PQ (91.3%) beats TurboQuant 1-bit (88.4%), which beats Binary (84.8%). But PQ's patterns come from training, and TurboQuant needs none: new data can't drift away from a codebook it never learned.
- **A dial beats a fixed setting.** TurboQuant spans 48 to 192 bytes with one method, and 4 bits gets within 2 points of INT8 at half the size.
- **"Unbiased" is not the same as "better for ranking".** QJL fixes the average, but the extra noise hurt top-10 recall.
- **Rescoring changes everything.** Re-checking just 40 candidates brings INT8 and PQ to 100% recall.
- **Fixed costs matter at small scale.** At 1,000 vectors the PQ codebook is 89% of PQ's memory. At a billion it's a rounding error.
- **Measure where it runs.** Codebook training took 2 s in Node but 8.6 s in Chrome, so it moved to build time. JavaScript also can't show INT8's real-world speed advantage.
- **Read the paper, not just the blog.** The blog's "zero accuracy loss" became "marginal degradation" in the paper, and our measurements agree with the paper.

The full stage-by-stage diary is in [LEARNING_LOG.md](LEARNING_LOG.md).

---

## 8. Credits and sources

- **Embedding model:** [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) (Apache-2.0), via the ONNX build [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) and [Transformers.js](https://github.com/huggingface/transformers.js).
- **TurboQuant:** [the Google Research blog post](https://research.google/blog/turboquant-redefining-ai-efficiency-with-extreme-compression/) and the paper by Zandieh, Daliri, Hadian & Mirrokni, [arXiv:2504.19874](https://arxiv.org/abs/2504.19874) (ICLR 2026). It builds on [QJL (arXiv:2406.03482)](https://arxiv.org/abs/2406.03482) and [PolarQuant (arXiv:2502.02617)](https://arxiv.org/abs/2502.02617). This app's version is a simplified, from-scratch teaching implementation.
- **Product quantization:** Jégou, Douze & Schmid, "Product Quantization for Nearest Neighbor Search" (IEEE TPAMI, 2011).
- **Fonts:** Bricolage Grotesque and JetBrains Mono (Google Fonts, OFL).
- **Sentences:** generated from hand-written templates in `scripts/make-sentences.ts`.
- **Diagrams and GIFs:** made from this app (animated SVG, plus headless Chrome recordings converted with ffmpeg).
