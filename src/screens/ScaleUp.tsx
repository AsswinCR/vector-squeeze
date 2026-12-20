import { useState } from 'react';
import { bytesPerVector, formatBytes, MODE_INFO, MODES, sharedBytes, totalBytes } from '../quant/memory';
import { fitsIn, formatCount, sliderToCount } from '../lib/scale';
import { formatDuration } from '../quant/speed';
import type { SpeedInfo } from './SearchRace';
import { useTurbo } from '../lib/turboContext';
import { TurboSettings } from '../components/TurboSettings';
import './Scale.css';

const STOPS = [1e3, 1e6, 1e7, 1e8, 1e9];
const SLIDER_MAX = 1000;

export function ScaleUp({ speed }: { speed: SpeedInfo | null }) {
  const [pos, setPos] = useState(500); // 1,000,000 vectors
  const n = sliderToCount(pos, SLIDER_MAX);
  const { settings: turbo } = useTurbo();
  const sizes = MODES.map((m) => totalBytes(m, n, turbo));
  const biggest = Math.max(...sizes);

  return (
    <section id="scale" className="screen" aria-labelledby="scale-h">
      <header className="screen-head">
        <span className="sticker" style={{ background: 'var(--int8)' }} aria-hidden="true">4</span>
        <div>
          <h2 id="scale-h">Scale it up</h2>
          <p className="lede">Real search engines hold millions or billions of vectors. Slide to see how much memory each mode needs.</p>
        </div>
      </header>

      <div className="card scale-card">
        <label htmlFor="scale-slider" className="scale-count">
          <span className="mono big-n">{formatCount(n)}</span> vectors
        </label>
        <input
          id="scale-slider"
          className="scale-slider"
          type="range"
          min={0}
          max={SLIDER_MAX}
          step={1}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-valuetext={`${formatCount(n)} vectors`}
          style={{ '--p': `${(pos / SLIDER_MAX) * 100}%` } as React.CSSProperties}
        />
        <div className="stops">
          {STOPS.map((s) => {
            const p = (Math.log10(s) - 3) / 6;
            return (
              <button key={s} className="stop" style={{ left: `${p * 100}%` }} onClick={() => setPos(Math.round(p * SLIDER_MAX))}>
                {formatCount(s, true)}
              </button>
            );
          })}
        </div>

        <TurboSettings compact />

        <ul className="ram-bars">
          {MODES.map((m, i) => {
            const bytes = sizes[i];
            const shared = sharedBytes(m, turbo);
            return (
              <li key={m} style={{ '--mc': MODE_INFO[m].color } as React.CSSProperties}>
                <div className="ram-label">
                  <span className="ram-name">{MODE_INFO[m].name}</span>
                  <span className="ram-per mono">{bytesPerVector(m, turbo).toLocaleString()} B/vector</span>
                </div>
                <div className="ram-track">
                  <span className="ram-fill" style={{ transform: `scaleX(${Math.max(bytes / biggest, 0.004)})` }} />
                </div>
                <div className="ram-val">
                  <span className="mono ram-size">{formatBytes(bytes)}</span>
                  <span className="ram-fits">{fitsIn(bytes)}</span>
                  {speed && (
                    <span className="ram-scan mono" title="Estimated time for one brute-force search over all vectors">
                      ⏱ ~{formatDuration(speed.perVectorMs[m] * n)} per search
                    </span>
                  )}
                  {shared > 0 && (
                    <span className="ram-note">
                      incl. {formatBytes(shared)} {m === 'pq' ? 'codebook' : m === 'turbo' ? 'spin matrix' : 'table'}
                      {(m === 'pq' || m === 'turbo') && n < 1e5 && ` (that's ${Math.round((shared / bytes) * 100)}% of it!)`}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <p className="estimate" role="note">
          <b>Estimates.</b> These count only the vectors plus each method's shared tables (the PQ codebook, the INT8
          min/step table, TurboQuant's spin matrix). They exclude index overhead, such as graph links, IDs and metadata, and the full-precision
          originals you'd keep for rescoring. 1 KB = 1,024 bytes.
          {speed ? (
            <>
              {' '}<b>Search times</b> scale up the speed measured in your browser on {speed.measuredOn.toLocaleString()} vectors
              (one CPU thread, checking every vector). Real systems use indexes that check only a small fraction of vectors,
              plus SIMD and GPUs, so they are far faster. The point is the ratio between modes.
            </>
          ) : (
            <> Search-time estimates appear once step 3 has measured your browser’s speed.</>
          )}
        </p>
      </div>

      <details className="explain">
        <summary>What does this tell me?</summary>
        <ul>
          <li>Memory grows in a straight line with the number of vectors. Squeezing changes the <em>slope</em>: INT8 is 4× smaller, and Binary and PQ are 32× smaller.</li>
          <li>At a billion vectors, Flat FP32 needs about 1.4 TB of RAM, which means many servers. Binary or PQ fits in about 45 GB, a single machine.</li>
          <li>At small scale, PQ's fixed 384 KB codebook dominates. Slide to 1,000 vectors and PQ is bigger than Binary. It only pays off once you have many vectors.</li>
          <li>Memory is also a <em>speed</em> problem: a search has to read the vectors, and moving 1.4 TB takes far longer than moving 45 GB, even on fast hardware.</li>
          <li>TurboQuant has a dial: 1 bit per number costs the same as Binary (48 B), 4 bits costs half of INT8 (192 B). Its fixed cost is the spin matrix, stored once in RAM (it can be regenerated from a seed, so it never needs to go on disk).</li>
          <li>The Search race showed the price: less memory, lower recall, unless you rescore.</li>
        </ul>
      </details>
    </section>
  );
}
