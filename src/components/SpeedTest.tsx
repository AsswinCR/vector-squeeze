import { useRef, useState } from 'react';
import type { Dataset } from '../lib/data';
import { DIM } from '../lib/model-config';
import { MODE_INFO, MODES, totalBytes, formatBytes, type Mode } from '../quant/memory';
import { formatDuration } from '../quant/speed';
import type { StressResult } from '../quant/stress.worker';
import { useTurbo } from '../lib/turboContext';

const N = 20_000;

type Props = { data: Dataset; rescore: boolean; onResult: (r: StressResult) => void };

/** Button + results card for the 20,000-vector speed test (runs in a worker). */
export function SpeedTest({ data, rescore, onResult }: Props) {
  const [progress, setProgress] = useState<{ text: string; step: number; of: number } | null>(null);
  const [result, setResult] = useState<StressResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const worker = useRef<Worker | null>(null);
  const { settings } = useTurbo();

  function run() {
    worker.current?.terminate();
    setError(null);
    setProgress({ text: 'Starting…', step: 0, of: 8 });
    const w = new Worker(new URL('../quant/stress.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = (e) => {
      if (e.data.type === 'progress') setProgress(e.data);
      else {
        setProgress(null);
        w.terminate();
        if (e.data.type === 'done') {
          setResult(e.data.result);
          onResult(e.data.result);
        } else setError(e.data.message);
      }
    };
    w.onerror = (e) => {
      setProgress(null);
      setError(e.message || 'The speed test crashed (maybe out of memory).');
    };
    w.postMessage({ base: data.vectors.slice(), count: data.count, dim: DIM, pq: data.pqCentroids?.slice() ?? null, n: N, turbo: settings });
  }

  const qms = result ? (rescore ? result.queryMsRescored : result.queryMs) : null;
  const rec = result ? (rescore ? result.recallRescored : result.recall) : null;
  const slowest = qms ? Math.max(...MODES.map((m) => qms[m])) : 1;

  return (
    <div className="speedtest card">
      <div className="speedtest-head">
        <div>
          <h3>⏱ Speed test: {N.toLocaleString()} vectors</h3>
          <p className="hint">
            1,028 sentences search too fast to compare fairly. This builds a {N.toLocaleString()}-vector pile (nudged copies of
            the library), then times building each index and answering queries, live in your browser.
          </p>
        </div>
        <button className="btn btn-big" onClick={run} disabled={!!progress}>
          {progress ? 'Running…' : result ? 'Run again' : 'Run speed test'}
        </button>
      </div>

      {progress && (
        <div className="status" role="status" aria-live="polite">
          <span>
            Step {progress.step} of {progress.of}: {progress.text}
          </span>
          <div className="progress" aria-hidden="true">
            <div className="progress-fill" style={{ transform: `scaleX(${progress.step / progress.of})` }} />
          </div>
        </div>
      )}
      {error && (
        <div className="status status-error" role="alert">
          Speed test failed: {error}
        </div>
      )}

      {result && qms && rec && (
        <>
          <div className="table-scroll">
            <table className="speed-table">
              <caption className="visually-hidden">Speed test results, {rescore ? 'with' : 'without'} rescoring</caption>
              <thead>
                <tr>
                  <th scope="col">Mode</th>
                  <th scope="col">Time per query</th>
                  <th scope="col">Build index</th>
                  <th scope="col">Recall@10</th>
                  <th scope="col">Memory</th>
                </tr>
              </thead>
              <tbody>
                {MODES.map((m: Mode) => (
                  <tr key={m} style={{ '--mc': MODE_INFO[m].color } as React.CSSProperties}>
                    <th scope="row">
                      {MODE_INFO[m].short}
                      {m === 'turbo' && <small className="block">{result.turbo.bits} bit{result.turbo.bits > 1 ? 's' : ''}{result.turbo.qjl ? ' + QJL' : ''}</small>}
                    </th>
                    <td>
                      <span className="speed-bar" aria-hidden="true">
                        <span style={{ transform: `scaleX(${qms[m] / slowest})` }} />
                      </span>
                      <span className="mono">{formatDuration(qms[m])}</span>
                      {m !== 'fp32' && (
                        <small className="mono"> {(qms.fp32 / qms[m]).toFixed(1)}× vs FP32</small>
                      )}
                    </td>
                    <td className="mono">
                      {m === 'fp32' ? 'nothing to build' : formatDuration(result.buildMs[m])}
                      {m === 'pq' && (
                        <small className="block">
                          + {formatDuration(result.pqTrainMs)} k-means training on {result.pqTrainedOn.toLocaleString()} vectors
                        </small>
                      )}
                      {m === 'turbo' && (
                        <small className="block">
                          + {formatDuration(result.turboSetupMs)} making the spin · no training
                        </small>
                      )}
                    </td>
                    <td className="mono">{m === 'fp32' ? '100% (exact)' : `${(rec[m] * 100).toFixed(1)}%`}</td>
                    <td className="mono">{formatBytes(totalBytes(m, result.n, result.turbo))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint speed-caveat">
            {rescore ? 'Rescoring is on: times include re-ranking 40 candidates with the originals.' : 'Rescoring is off.'}{' '}
            Average of {result.queries} queries. Recall is lower than in the race above because the pile holds about{' '}
            {Math.round(result.n / data.count)} near-identical copies of each sentence, and telling near-twins apart is exactly
            where squeezed vectors struggle. This is a plain JavaScript brute-force scan on one CPU thread. Real
            vector databases use SIMD, GPUs and indexes, so absolute numbers differ. INT8 isn’t faster here because
            JavaScript does the same multiply per number either way; on real hardware fewer bytes to read usually means
            faster scans.
          </p>
        </>
      )}
    </div>
  );
}
