import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { BarField } from '../components/BarField';
import { ModelStatus } from '../components/ModelStatus';
import { embed, useEmbedderStatus } from '../lib/embedder';
import { vectorAt, type Dataset } from '../lib/data';
import { dot, maxAbs } from '../lib/vec';

export type Current = { text: string; vector: Float32Array };

const EXAMPLES = [
  'My cat sleeps on the warm laptop',
  'The rocket launched at dawn',
  'I feel nervous about my exam',
  'Where can I get good pizza?',
];

type Props = {
  data: Dataset | null;
  current: Current | null;
  onChange: (c: Current) => void;
};

export function TextToVector({ data, current, onChange }: Props) {
  const status = useEmbedderStatus();
  const [text, setText] = useState(EXAMPLES[0]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const started = useRef(false);

  async function run(t: string) {
    const clean = t.trim();
    if (!clean) return;
    setBusy(true);
    try {
      onChange({ text: clean, vector: await embed(clean) });
    } catch {
      /* the error is shown by <ModelStatus> */
    } finally {
      setBusy(false);
    }
  }

  // Show something right away: embed the first example once the model is ready.
  useEffect(() => {
    if (status.state === 'ready' && !current && !started.current) {
      started.current = true;
      run(EXAMPLES[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.state]);

  function submit(e: FormEvent) {
    e.preventDefault();
    run(text);
  }

  // Proof that the numbers capture meaning: the closest sentence in the library.
  const nearest = useMemo(() => {
    if (!data || !current) return null;
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < data.count; i++) {
      const s = dot(current.vector, vectorAt(data, i));
      if (s > bestScore) [best, bestScore] = [i, s];
    }
    return { text: data.sentences[best].text, score: bestScore };
  }, [data, current]);

  const v = current?.vector ?? null;
  const ready = status.state === 'ready';

  return (
    <section id="text" className="screen" aria-labelledby="text-h">
      <header className="screen-head">
        <span className="sticker" aria-hidden="true">1</span>
        <div>
          <h2 id="text-h">Text → vector</h2>
          <p className="lede">Type anything. Watch it become 384 numbers.</p>
        </div>
      </header>

      <form className="type-row" onSubmit={submit}>
        <label htmlFor="sentence" className="visually-hidden">Your sentence</label>
        <input
          id="sentence"
          className="text-input"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a sentence…"
          autoComplete="off"
        />
        <button className="btn btn-big" disabled={!ready || busy || !text.trim()}>
          {busy ? 'Thinking…' : ready ? 'Vectorize ⏎' : status.state === 'error' ? 'Model unavailable' : 'Loading…'}
        </button>
      </form>
      <div className="chips" aria-label="Example sentences">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            className="chip"
            disabled={!ready || busy}
            onClick={() => {
              setText(ex);
              run(ex);
            }}
          >
            {ex}
          </button>
        ))}
      </div>

      <ModelStatus />

      <div className="card">
        <BarField
          values={v}
          scale={v ? maxAbs(v) : 1}
          selected={selected}
          onSelect={setSelected}
          label={current ? `384 numbers for “${current.text}”` : '384 empty bars'}
        />
        <div className="readout" aria-live="polite">
          {selected != null && v ? (
            <p>
              Number <b>#{selected + 1}</b> of 384 is <code className="num">{v[selected].toFixed(5)}</code>.
              {' '}On its own it means nothing. Together, all 384 describe the sentence's meaning.
            </p>
          ) : (
            <p>
              <b>384 numbers</b> × 4 bytes each = <b className="mono">1,536 bytes</b> for one sentence.
              <span className="hint"> Tap a bar to inspect it.</span>
            </p>
          )}
        </div>
      </div>

      {nearest && (
        <p className="nearest">
          🔎 Closest of our {data!.count.toLocaleString()} library sentences:{' '}
          <q>{nearest.text}</q> <span className="mono score">similarity {nearest.score.toFixed(2)}</span>
        </p>
      )}

      <details className="explain">
        <summary>What just happened?</summary>
        <ul>
          <li>A small AI model (all-MiniLM-L6-v2) read your sentence, right here in your browser.</li>
          <li>It turned the sentence into a list of <b>384 numbers</b>, called a <em>vector</em> or <em>embedding</em>.</li>
          <li>Sentences with similar meanings get similar numbers, so search becomes “find the closest list”. That's how the closest sentence above was found.</li>
          <li>Blue bars are positive numbers, pink bars are negative. Each is stored as a 32-bit float, which costs 4 bytes.</li>
        </ul>
      </details>
    </section>
  );
}
