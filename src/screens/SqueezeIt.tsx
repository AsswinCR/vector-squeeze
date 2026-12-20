import { useMemo, useState } from 'react';
import { BarField } from '../components/BarField';
import { ModeTabs } from '../components/ModeTabs';
import { PQPieces } from '../components/PQPieces';
import { Spark } from '../components/Spark';
import { bytesPerVector, formatBytes, MODE_INFO, sharedBytes, type Mode } from '../quant/memory';
import { fidelity, meanAbsError, squeeze, storedLabel } from '../quant/squeeze';
import { maxAbs } from '../lib/vec';
import { useEmbedderStatus } from '../lib/embedder';
import type { IndexState } from '../lib/useIndex';
import type { Current } from './TextToVector';
import './Squeeze.css';

const EXPLAIN: Record<Mode, string> = {
  fp32: 'The original. Every number is a 32-bit float: very precise, but it costs 4 bytes each.',
  int8:
    'Each dimension’s usual range (learned from our library) is cut into 256 evenly spaced levels. Every number snaps to the nearest level and is stored as a 1-byte level number. The bars barely move: 4× smaller for almost no loss.',
  binary:
    'Only the sign survives: above zero becomes 1, everything else becomes 0. Every bar is now the same height, because the size of each number is gone. 32× smaller, but cruder.',
  pq:
    'The vector is cut into 48 pieces of 8 numbers. For each piece position, a codebook holds 256 typical patterns, learned from our library with k-means. Each piece is replaced by the 1-byte ID of its closest pattern. The codebook itself costs extra memory, stored once.',
};

type Props = { current: Current | null; idx: IndexState };

export function SqueezeIt({ current, idx }: Props) {
  const [mode, setMode] = useState<Mode>('int8');
  const [selected, setSelected] = useState<number | null>(null);
  const [replay, setReplay] = useState(0);
  const index = idx.state === 'ready' ? idx.index : null;
  const model = useEmbedderStatus();

  const s = useMemo(
    () => (current && index ? squeeze(current.vector, mode, index) : null),
    [current, index, mode],
  );
  const scale = current ? maxAbs(current.vector) : 1;
  const bytes = bytesPerVector(mode);

  return (
    <section id="squeeze" className="screen" aria-labelledby="squeeze-h" style={{ '--mc': MODE_INFO[mode].color } as React.CSSProperties}>
      <header className="screen-head">
        <span className="sticker" style={{ background: MODE_INFO[mode].color }} aria-hidden="true">2</span>
        <div>
          <h2 id="squeeze-h">Squeeze it</h2>
          <p className="lede">Pick a storage mode and watch the bars change. The dashed outlines are the originals.</p>
        </div>
      </header>

      <ModeTabs mode={mode} onChange={setMode} />

      {!current && (
        <p className="status">
          {model.state === 'error' ? 'This screen needs the AI model, which failed to load. Use “Try again” in step 1.' : 'Type a sentence in step 1 first.'}
        </p>
      )}
      {idx.state === 'building' && (
        <p className="status" role="status">Squeezing the library four ways…</p>
      )}
      {idx.state === 'error' && (
        <div className="status status-error" role="alert">Couldn’t build the compressed indexes: {idx.message}</div>
      )}

      {s && current && index && (
        <>
          <div className="card">
            <p className="squeeze-caption">
              <span className="pill mono">{MODE_INFO[mode].short}</span> “{current.text}”
            </p>
            <BarField
              values={s.restored}
              ghost={mode === 'fp32' ? null : s.original}
              scale={scale}
              selected={selected}
              onSelect={setSelected}
              label={`${MODE_INFO[mode].name}: restored numbers for “${current.text}”`}
              describe={(i) => `Number ${i + 1}: was ${s.original[i].toFixed(4)}, stored as ${storedLabel(s, i)}, restored ${s.restored[i].toFixed(4)}`}
            />

            {mode === 'pq' && s.pq && (
              <>
                <p className="pq-caption">
                  <span>Each piece hops to its closest of {index.pq.codebook.K} codebook patterns and only the ID is kept:</span>
                  <button className="btn btn-ghost" onClick={() => setReplay((r) => r + 1)}>↻ Replay</button>
                </p>
                <PQPieces
                  key={`${current.text}-${replay}`}
                  original={s.original}
                  codes={s.pq}
                  codebook={index.pq.codebook}
                  scale={scale}
                  selected={selected != null ? Math.floor(selected / 8) : null}
                  onSelect={(m) => setSelected(m * 8)}
                />
              </>
            )}

            <dl className="stats">
              <div>
                <dt>Stored size</dt>
                <dd className="mono">
                  {bytes.toLocaleString()} bytes <small>{bytes === 1536 ? 'original' : `${1536 / bytes}× smaller`}</small>
                </dd>
              </div>
              <div>
                <dt>Restored vs. original</dt>
                <dd className="mono">
                  {(fidelity(s) * 100).toFixed(2)}% <small>similar</small>
                </dd>
              </div>
              <div>
                <dt>Average error per number</dt>
                <dd className="mono">{meanAbsError(s).toFixed(5)}</dd>
              </div>
              {sharedBytes(mode) > 0 && (
                <div>
                  <dt>{mode === 'pq' ? 'Codebook (stored once)' : 'Min/step table (stored once)'}</dt>
                  <dd className="mono">{formatBytes(sharedBytes(mode))}</dd>
                </div>
              )}
            </dl>
          </div>

          <Inspector mode={mode} s={s} i={selected} scale={scale} />

          <p className="mode-explain">
            <b>{MODE_INFO[mode].name}.</b> {EXPLAIN[mode]}
          </p>
        </>
      )}
    </section>
  );
}

function Inspector({ mode, s, i, scale }: { mode: Mode; s: ReturnType<typeof squeeze>; i: number | null; scale: number }) {
  if (i == null) {
    return <p className="inspector hint">👆 Click any bar{mode === 'pq' ? ' or piece' : ''} to see its before, stored and restored values.</p>;
  }
  const before = s.original[i];
  const after = s.restored[i];
  const m = Math.floor(i / 8);
  return (
    <div className="inspector" aria-live="polite">
      <h3>
        Number #{i + 1}
        {mode === 'pq' && <span className="mono"> · piece {m + 1} of 48</span>}
      </h3>
      <div className="trio">
        <div className="cell">
          <span className="cell-label">Before</span>
          <span className="cell-val mono">{before.toFixed(5)}</span>
          {mode === 'pq' && <Spark values={s.original.subarray(m * 8, m * 8 + 8)} scale={scale} />}
        </div>
        <span className="arrow" aria-hidden="true">→</span>
        <div className="cell stored">
          <span className="cell-label">Stored</span>
          <span className="cell-val mono">{storedLabel(s, i)}</span>
          <span className="cell-sub">
            {mode === 'fp32' && '4 bytes'}
            {mode === 'int8' && '1 byte'}
            {mode === 'binary' && '1 bit (⅛ byte)'}
            {mode === 'pq' && '1 byte for all 8 numbers'}
          </span>
        </div>
        <span className="arrow" aria-hidden="true">→</span>
        <div className="cell">
          <span className="cell-label">Restored</span>
          <span className="cell-val mono">{after.toFixed(5)}</span>
          {mode === 'pq' && <Spark values={s.restored.subarray(m * 8, m * 8 + 8)} scale={scale} color="var(--pq)" />}
        </div>
      </div>
      <p className="err mono">
        error {after - before >= 0 ? '+' : '−'}
        {Math.abs(after - before).toFixed(5)}
      </p>
    </div>
  );
}
