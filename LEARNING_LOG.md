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
