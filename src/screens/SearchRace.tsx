import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { embed, useEmbedderStatus } from '../lib/embedder';
import type { Dataset } from '../lib/data';
import type { IndexState } from '../lib/useIndex';
import { formatBytes, MODE_INFO, MODES, totalBytes, type Mode } from '../quant/memory';
import { recallAtK, search, type Hit } from '../quant/search';
import type { QuantIndex } from '../quant';
import { formatDuration, timeIt } from '../quant/speed';
import { SpeedTest } from '../components/SpeedTest';
import type { StressResult } from '../quant/stress.worker';
import { useTurbo } from '../lib/turboContext';
import { TurboSettings } from '../components/TurboSettings';
import './Race.css';

const QUERIES = ['a pet that loves to nap', 'bad weather ruined our plans', 'learning to code', 'feeling stressed at work', 'delicious dinner ideas'];
const K = 10;
const CANDIDATES = 40;
const BENCH_QUERIES = 100;

/** Measured cost of scanning one vector, per mode (used for Scale it up estimates). */
export type SpeedInfo = { perVectorMs: Record<Mode, number>; measuredOn: number };

type Props = { data: Dataset | null; idx: IndexState; onSpeed?: (s: SpeedInfo) => void };

export function SearchRace({ data, idx, onSpeed }: Props) {
  const { settings: turbo } = useTurbo();
  const status = useEmbedderStatus();
  const index = idx.state === 'ready' ? idx.index : null;
  const [text, setText] = useState(QUERIES[0]);
  const [query, setQuery] = useState<{ text: string; vector: Float32Array } | null>(null);
  const [busy, setBusy] = useState(false);
  const [rescore, setRescore] = useState(false);
  const started = useRef(false);

  async function run(t: string) {
    const clean = t.trim();
    if (!clean) return;
    setBusy(true);
    try {
      setQuery({ text: clean, vector: await embed(clean) });
    } catch {
      /* shown by the model status in step 1 */
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (status.state === 'ready' && !started.current) {
      started.current = true;
      run(QUERIES[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.state]);

  // Live search in all four modes.
  const results = useMemo(() => {
    if (!index || !query) return null;
    const out = {} as Record<Mode, Hit[]>;
    for (const m of MODES) out[m] = search(query.vector, m, index, { k: K, rescore, candidates: CANDIDATES });
    return out;
  }, [index, query, rescore]);

  const bench = useAverageRecall(index, rescore);
  const speeds = useLaneSpeeds(index, query?.vector ?? null, rescore);

  // Report per-vector scan cost (without rescoring) for the Scale it up estimates.
  useEffect(() => {
    if (speeds && !rescore && index && onSpeed) {
      const perVectorMs = {} as Record<Mode, number>;
      for (const m of MODES) perVectorMs[m] = speeds[m] / index.count;
      onSpeed({ perVectorMs, measuredOn: index.count });
    }
  }, [speeds, rescore, index, onSpeed]);

  function onStress(r: StressResult) {
    const perVectorMs = {} as Record<Mode, number>;
    for (const m of MODES) perVectorMs[m] = r.queryMs[m] / r.n;
    onSpeed?.({ perVectorMs, measuredOn: r.n });
  }
  const ready = status.state === 'ready' && !!index;
  const flatIds = new Set(results?.fp32.map((h) => h.id));

  return (
    <section id="race" className="screen" aria-labelledby="race-h">
      <header className="screen-head">
        <span className="sticker" style={{ background: 'var(--binary)' }} aria-hidden="true">3</span>
        <div>
          <h2 id="race-h">Search race</h2>
          <p className="lede">One question, five copies of the library. Which ones still find the right answers?</p>
        </div>
      </header>

      <form
        className="type-row"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          run(text);
        }}
      >
        <label htmlFor="race-q" className="visually-hidden">Search query</label>
        <input id="race-q" className="text-input" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Search the library…" autoComplete="off" />
        <button className="btn btn-big" disabled={!ready || busy || !text.trim()}>{busy ? 'Searching…' : 'Race ⏎'}</button>
      </form>
      <div className="chips" aria-label="Example searches">
        {QUERIES.map((q) => (
          <button key={q} className="chip" disabled={!ready || busy} onClick={() => { setText(q); run(q); }}>{q}</button>
        ))}
      </div>

      <TurboSettings compact />

      <div className="race-controls">
        <button
          role="switch"
          aria-checked={rescore}
          className={`switch${rescore ? ' on' : ''}`}
          onClick={() => setRescore((r) => !r)}
        >
          <span className="switch-track" aria-hidden="true"><span className="switch-knob" /></span>
          Rescoring {rescore ? 'on' : 'off'}
        </button>
        <p className="race-note">
          {rescore
            ? `Each compressed copy grabs its top ${CANDIDATES} candidates, then re-ranks them with the original FP32 vectors.`
            : 'Each copy ranks results using only its own compressed numbers.'}
        </p>
      </div>

      {status.state === 'error' && !query && (
        <p className="status">The race needs the AI model to understand your query, and it failed to load. Use “Try again” in step 1.</p>
      )}
      {!index && <p className="status" role="status">Preparing the five copies of the library…</p>}

      {results && data && (
        <div className="race-grid" aria-live="polite">
          {MODES.map((m) => {
            const recall = recallAtK(results[m], results.fp32);
            const extra = rescore && m !== 'fp32';
            return (
              <article key={m} className="lane" style={{ '--mc': MODE_INFO[m].color } as React.CSSProperties} aria-label={`${MODE_INFO[m].name} results`}>
                <header className="lane-head">
                  <h3>{MODE_INFO[m].name}</h3>
                  <div className="lane-stats">
                    <div>
                      <span className="stat-label">recall@10</span>
                      <span className="stat-big mono">{m === 'fp32' ? 'exact' : `${Math.round(recall * K)}/10`}</span>
                    </div>
                    <div>
                      <span className="stat-label">memory</span>
                      <span className="stat-big mono">{formatBytes(totalBytes(m, data.count, turbo))}</span>
                    </div>
                    <div>
                      <span className="stat-label">speed</span>
                      <span className="stat-big mono">{speeds ? formatDuration(speeds[m]) : '…'}</span>
                    </div>
                  </div>
                  <span className="meter" aria-hidden="true"><span style={{ transform: `scaleX(${recall})` }} /></span>
                  <p className="lane-extra">
                    {m === 'fp32' && 'The answer key: every number at full precision.'}
                    {m === 'int8' && 'Includes the 3 KB min/step table.'}
                    {m === 'binary' && 'No extra tables needed.'}
                    {m === 'pq' && `Includes the ${formatBytes(totalBytes('pq', 0))} codebook.`}
                    {m === 'turbo' && `${turbo.bits} bit${turbo.bits > 1 ? 's' : ''}${turbo.qjl ? ' incl. QJL' : ''}. Includes the ${formatBytes(totalBytes('turbo', 0, turbo))} spin matrix.`}
                    {extra && ` Rescoring also needs the ${formatBytes(totalBytes('fp32', data.count))} originals (often kept on disk).`}
                  </p>
                </header>
                <ol className="hits" key={`${query?.text}-${rescore}`}>
                  {results[m].map((h, rank) => {
                    const differs = m !== 'fp32' && !flatIds.has(h.id);
                    return (
                      <li key={h.id} className={differs ? 'differs' : ''} style={{ '--r': rank } as React.CSSProperties}>
                        <span className="rank mono">{rank + 1}</span>
                        <span className="hit-text">
                          {data.sentences[h.id].text}
                          {differs && <span className="badge">not in Flat's top 10</span>}
                        </span>
                        <span className="hit-score mono">{h.score.toFixed(2)}</span>
                      </li>
                    );
                  })}
                </ol>
              </article>
            );
          })}
        </div>
      )}

      {index && (
        <div className="bench card">
          <h3>Average over {BENCH_QUERIES} library sentences used as queries</h3>
          <p className="hint">One query can be lucky or unlucky. This runs {BENCH_QUERIES} searches per mode, live in your browser, {rescore ? 'with' : 'without'} rescoring.</p>
          <ul className="bench-bars">
            {MODES.filter((m) => m !== 'fp32').map((m) => (
              <li key={m} style={{ '--mc': MODE_INFO[m].color } as React.CSSProperties}>
                <span className="bench-name">{MODE_INFO[m].short}</span>
                <span className="bench-track"><span className="bench-fill" style={{ transform: `scaleX(${bench?.[m] ?? 0})` }} /></span>
                <span className="mono bench-val">{bench ? `${(bench[m] * 100).toFixed(1)}%` : '…'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data && index && <SpeedTest data={data} rescore={rescore} onResult={onStress} />}

      <details className="explain">
        <summary>What is recall@10, and why rescore?</summary>
        <ul>
          <li><b>Recall@10</b> is the share of the true top 10 (from exact Flat FP32 search) that a compressed copy also found. 10/10 means nothing was missed.</li>
          <li>Results with a striped background are ones Flat did <em>not</em> rank in its top 10: the compression pushed a different sentence in.</li>
          <li><b>Speed</b> is the median time for one full search (scan all {data?.count.toLocaleString() ?? '1,028'} vectors and pick the top 10), timed by repeating it many times in your browser. Tiny numbers like these jump around a little between runs.</li>
          <li><b>Rescoring</b> uses the cheap compressed copy to make a short list quickly, then checks only those few with the precise originals. You get the memory savings for the big scan and almost all the accuracy back. The cost: the originals must still be stored somewhere, usually on cheaper disk.</li>
        </ul>
      </details>
    </section>
  );
}

/**
 * Average recall@10 over many library queries, computed in small chunks so
 * the page never freezes. Exact results are the answer key.
 */
function useAverageRecall(index: QuantIndex | null, rescore: boolean) {
  // Tagged with the settings it was computed for, so stale results are never shown.
  const [res, setRes] = useState<{ index: QuantIndex; rescore: boolean; value: Record<Mode, number> } | null>(null);
  useEffect(() => {
    if (!index) return;
    let cancelled = false;
    const ids = Array.from({ length: BENCH_QUERIES }, (_, i) => Math.floor((i * index.count) / BENCH_QUERIES));
    const sums: Record<Mode, number> = { fp32: 0, int8: 0, binary: 0, pq: 0, turbo: 0 };
    let i = 0;
    function chunk() {
      if (cancelled) return;
      const end = Math.min(i + 5, ids.length);
      for (; i < end; i++) {
        const q = index!.fp32.subarray(ids[i] * index!.dim, (ids[i] + 1) * index!.dim);
        const truth = search(q, 'fp32', index!, { k: K });
        for (const m of MODES) sums[m] += recallAtK(search(q, m, index!, { k: K, rescore, candidates: CANDIDATES }), truth);
      }
      if (i < ids.length) setTimeout(chunk, 0);
      else setRes({ index: index!, rescore, value: { fp32: 1, int8: sums.int8 / ids.length, binary: sums.binary / ids.length, pq: sums.pq / ids.length, turbo: sums.turbo / ids.length } });
    }
    chunk();
    return () => {
      cancelled = true;
    };
  }, [index, rescore]);
  return res && res.index === index && res.rescore === rescore ? res.value : null;
}

/**
 * Time one search per mode for the current query (median of repeated runs).
 * Runs one mode per tick so typing and animations stay smooth.
 */
function useLaneSpeeds(index: QuantIndex | null, q: Float32Array | null, rescore: boolean) {
  const [res, setRes] = useState<{ q: Float32Array; rescore: boolean; value: Record<Mode, number> } | null>(null);
  useEffect(() => {
    if (!index || !q) return;
    let cancelled = false;
    const value = {} as Record<Mode, number>;
    let i = 0;
    function next() {
      if (cancelled) return;
      const m = MODES[i++];
      value[m] = timeIt(() => search(q!, m, index!, { k: K, rescore, candidates: CANDIDATES }), { budgetMs: 40 });
      if (i < MODES.length) setTimeout(next, 0);
      else setRes({ q: q!, rescore, value: { ...value } });
    }
    const t = setTimeout(next, 300); // let the results animate in first
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [index, q, rescore]);
  return res && res.q === q && res.rescore === rescore ? res.value : null;
}
