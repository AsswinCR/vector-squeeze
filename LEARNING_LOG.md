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
