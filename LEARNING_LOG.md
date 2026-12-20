# Learning log

## 2026-12-20 · Stage 0: scaffold, data, deploy

**Built**
- React + TypeScript + Vite project, deployed to GitHub Pages by a GitHub Actions workflow that runs the tests first.
- `scripts/make-sentences.ts`: generates 1,028 short sentences across 26 topics (cats, space, coding, feelings…) from hand-written templates and a seeded random generator, so the output is the same every run.
- `scripts/embed.ts`: turns each sentence into 384 numbers with all-MiniLM-L6-v2 at build time and saves them as one 1.5 MB binary file.

**Concept**
- An *embedding* is a list of numbers that captures a sentence's meaning. Sentences with similar meaning get similar lists.
- The vectors are *normalized* (length 1), so the dot product of two vectors equals their cosine similarity. That makes search a simple multiply-and-add.
- 1,028 vectors × 384 numbers × 4 bytes = 1.5 MB. That 4-bytes-per-number cost is what the rest of the app tries to squeeze.

**Problems solved**
- The browser and the build script must use *exactly* the same model settings, or a typed query would live in a slightly different "meaning space" from the dataset. Both now read one shared config file (`src/lib/model-config.ts`: model id, 8-bit weights, 384 dims).
- Filling templates in a fixed order got stuck on topics with few word choices. Picking templates at random fixed it.

## 2026-12-20 · Stage 1: Text → vector

**Built**
- The AI model runs in a **web worker** (a background thread), so typing and animations never freeze while it thinks.
- A download progress bar for the ~23 MB model, and a clear error box with a **Try again** button if it fails.
- `BarField`: 384 bars in rows (48 per row on desktop, 24 on phones). Bars grow up for positive numbers and down for negative ones, in a staggered wave. Click a bar or use the arrow keys to read its exact value.
- A "closest library sentence" line, as proof that the numbers really capture meaning.

**Concept**
- One number on its own means nothing. Meaning lives in the *pattern* across all 384 numbers. "My cat sleeps on the warm laptop" lands closest to "Kitten naps all afternoon on the warm laptop" (similarity 0.78), even though few words match exactly.
- "The rocket launched at dawn" has no space-launch sentence in the library, so it lands on "The surprise party lasted until sunrise" (0.45). The model connected *dawn* and *sunrise*. A low score is a useful signal: nothing truly similar exists.

**Problems solved**
- One trick drives every bar: a CSS `scaleY()` whose origin is the center line. A negative scale flips the bar downward, so a bar can animate smoothly from positive to negative without changing which element it is.
- 384 separate Tab stops would be miserable for keyboard users. The whole field is one focusable listbox, and the arrow keys move a highlighted bar (`aria-activedescendant`).

## 2026-12-20 · Stage 2: Squeeze it

**Built**
- `src/quant/`: small, commented functions for each method, with 20 unit tests in this stage (26 in total):
  - `int8.ts`: learn each dimension's min/max, snap values to 256 levels, restore, and score queries directly on the bytes.
  - `binary.ts`: pack signs into bits, restore as ±1/√384, and compare with Hamming distance (count the differing bits).
  - `pq.ts`: k-means codebook training (48 pieces × 256 patterns), encode, decode, and fast "lookup table" scoring.
  - `memory.ts`: bytes per vector plus the one-time tables (INT8's min/step table, PQ's 384 KB codebook).
- The Squeeze screen: four mode tiles with a "byte jar" each. Bars morph to their restored values over dashed outlines of the originals. Live stats show size, similarity to the original and average error. An inspector shows before → stored → restored for any bar.
- The PQ animation: 48 tiles hop and flip from the real piece to the closest codebook pattern and its ID. Arrow keys move between tiles.
- Index building (about 2 s of k-means) runs in a web worker, so the page never freezes.

**Concept**
- **INT8** keeps over 99.99% similarity at 4× smaller: the 256 levels are finer than the differences that matter.
- **Binary** throws away every number's size and keeps only its direction (+ or −). It's 32× smaller, and similarity drops to about 80%.
- **PQ** is also 32× smaller but keeps more shape, because each piece of 8 numbers is matched as a *pattern*, not number by number.
- **Lesson:** PQ fidelity is 93% on library sentences but about 86% on new sentences I typed. The codebook was *learned from the library*, so it fits that data best. With 1,028 vectors and 256 patterns per piece, there are only ~4 examples per pattern. Real systems train on many more vectors.

**Problems solved**
- Scoring without decoding: for INT8, `q·restored = Σq·min + Σ(q·step)·code`, so the first sum is computed once per query. For PQ, a 48×256 table of partial dot products turns each vector's score into 48 lookups. The tests check that both shortcuts match a decoded dot product exactly.
- The flip animation used to finish before you scrolled down to it. It now starts when the tiles come into view (IntersectionObserver), and there's a Replay button.
- **Fixed after deploy:** training the codebook in the browser took about 2 s on my laptop in Node, but **8.6 s in Chrome on the live site**, with "Squeezing…" stuck on screen the whole time. The codebook only depends on the library, which never changes, so it is now trained once at build time (`scripts/train-pq.ts`, the same tested `trainPQ()`) and shipped as a 384 KB file, like the embeddings. The browser only *encodes*, which is about 50× less work. If the file is missing, the app falls back to training it in the browser.

## 2026-12-20 · Stage 3: Search race

**Built**
- `src/quant/search.ts`: `scoreAll` (one score per library vector, using only the compressed data), `search` (top-k with optional rescoring), `recallAtK` and `averageRecall`, plus 4 tests.
- The Search race screen: one query searched in all four copies side by side. Each lane shows recall@10 against exact Flat search and the memory for all 1,028 vectors (codebook and tables included). Results that Flat didn't rank in its top 10 get a striped red highlight. A rescoring on/off switch.
- A live benchmark that averages recall@10 over 100 library sentences used as queries. It runs in small chunks so the page stays smooth.
- On phones, the lanes become a sideways swipe.

**Concept**
- **Recall@10** = how many of the true top 10 a method also found. Flat FP32 is the answer key.
- Measured live (100 queries, no rescoring): INT8 99.7%, PQ 91.3%, Binary 84.8%.
- **Rescoring** fixes almost all of it: grab the top 40 by compressed score, then re-rank those 40 with the original vectors. INT8 and PQ reach 100% and Binary about 99.5%. The catch is that the originals must still live somewhere. Real systems keep them on cheap disk and only read the 40 they need.
- For "bad weather ruined our plans", Binary found only 5/10 and pulled in "Bring boots, the forecast says showers". It's close in meaning, but Flat ranked other sentences higher. Compression blurs fine differences between near neighbors.

**Problems solved**
- Four lanes squeezed into a 1,060px column wrapped every sentence onto three lines. The lane grid now breaks out of the column on wide screens (up to 1,320px), drops to 2 columns on tablets and becomes a scroll-snap carousel on phones.
- Lane headers had different heights (PQ mentions its codebook), so result rows didn't line up across lanes. Each lane now has a fixed-height note line.

## 2026-12-20 · Stage 4: Scale it up + accessibility pass

**Built**
- The Scale it up screen: a log-scale slider from 1,000 to 1 billion vectors, with quick-jump stops (1K, 1M, 10M, 100M, 1B). Bars show the RAM per mode, a rough "fits in a phone / laptop / server" label, and the PQ codebook and INT8 table sizes. It's clearly labeled as estimates that exclude index overhead and rescoring originals.
- `src/lib/scale.ts` (slider mapping, number formatting) with 3 tests.
- The model-failure path, checked on screen with a development-only `?simulate-model-error` switch. Step 1 shows the error and a **Try again** button, the button reads "Model unavailable", and steps 2 and 3 say why they're empty.
- Reduced motion now also removes animation *delays*, so staggered bars and PQ tiles appear at once instead of popping in late.

**Concept**
- Memory grows in a straight line with the vector count. Compression changes the *slope*. At 1 billion vectors: FP32 about 1.40 TB (several servers), INT8 358 GB, Binary and PQ about 44.7 GB (one machine).
- Fixed costs matter at small scale. At 1,000 vectors, the 384 KB PQ codebook is **89%** of PQ's memory, and PQ is bigger than Binary. The codebook only pays off with many vectors.

**Problems solved**
- A linear slider from 1K to 1B would spend 99.9% of its length above 1 million. A log scale gives each ×10 the same distance, rounded to friendly numbers (2 significant digits).
- Accessibility checks: 32 interactive controls, all with accessible names; the headings go h1 → h2 per screen → h3 per lane; the slider announces "10 million vectors" rather than a raw position; no sideways overflow at 375px.

## 2026-12-20 · Stage 5: README, screenshots, final checks

**Built**
- A README covering what the app is, the live link, screenshots of every screen (light, plus mobile dark), how to run it, how each method works (with the scoring shortcuts) and what I learned.
- The screenshots were taken by driving Chrome in the background (puppeteer-core) against the local dev server, so they show real, live-computed numbers.

**Final checks**
- A clean build from scratch (generated data deleted first) regenerates the embeddings and codebook, then builds. 33 tests in 6 files pass, and the linter reports nothing.
- In the browser: Screen 1 embeds and finds the nearest sentence; Screen 2 shows all four modes, 48 PQ tiles and the inspector; Screen 3 shows recall with rescoring off (INT8 99.7%, Binary 84.8%, PQ 91.3%) and on (100% / 99.6% / 100%); Screen 4's slider works from 1K to 1B.

**Problems solved**
- The first screenshots captured the top of the page instead of each section. Element positions were measured relative to the visible window after scrolling, but the crop expects page coordinates. Adding the scroll offset fixed it.
- The linter flagged two places that reset React state inside an effect. Results are now derived instead: the index status reads "building" whenever data exists but the worker hasn't answered, and the benchmark result is tagged with the settings it was computed for, so a stale number is never shown.
- The README originally said Node 20+, but Vitest needs Node 22.12+. It now says so.

## 2026-12-21 · Stage 6: Speed

**Built**
- `src/quant/speed.ts`: `timeIt` (repeat a call in batches and take the median batch), a seeded Gaussian generator, `makeSynthetic` (nudged copies of library vectors) and `formatDuration`, with 4 tests.
- Each Search race lane now shows a live **speed**: the median time of one full search, measured by repeating it in your browser.
- A **speed test** card: builds a 20,000-vector pile in a web worker, then times building each index, answering queries (with and without rescoring), recall@10 and memory. It shows step-by-step progress.
- **Scale it up** now estimates "time per search" for N vectors, scaled from the speed measured in your browser. It's clearly labeled as a single-thread, check-every-vector estimate.

**Concept: measured in Chrome on my laptop**

| 20,000 vectors | Time per query | Build index | Recall@10 |
|---|---|---|---|
| FP32 | 9.0 ms | — | 100% |
| INT8 | 8.5 ms | 48 ms | 96.8% |
| Binary | 1.5 ms (6.1× faster) | 58 ms | 62.0% |
| PQ | 1.4 ms (6.6× faster) | 3.6 s encode + 2.0 s k-means | 62.0% |

- **Fewer bytes → faster scans,** but only if the hardware can take advantage. Binary compares 48 bytes with a bit-count lookup, and PQ adds up 48 table lookups. Both beat 384 multiply-adds.
- **INT8 is *not* faster in JavaScript.** It still does one multiply per number. On real CPUs and GPUs, INT8 wins because memory bandwidth, not math, is the bottleneck. This browser demo can't show that effect.
- **PQ has a fixed cost per query.** Building the 48 × 256 lookup table costs the same no matter how many vectors there are. At 1,028 vectors that table dominates (PQ 209 µs vs Binary 77 µs). At 20,000 it's paid back and PQ edges ahead.
- **PQ is the slowest to build.** Training the codebook (2 s) and encoding (3.6 s) dwarf INT8 and Binary (about 50 ms). That's the gap TurboQuant targets next.

**Problems solved**
- One search over 1,028 vectors takes about 0.1–0.5 ms, too short to time reliably once. `timeIt` warms up, finds how many repeats fill a batch, runs 5 batches and keeps the median.
- Recall in the stress test looked alarmingly low (62%) until I realized why: the pile has about 20 near-identical copies of each sentence, so "which 10 copies are closest" is a much harder question than the real library asks. It's now explained right under the table instead of hidden.
