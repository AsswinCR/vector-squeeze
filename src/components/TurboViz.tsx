import { useEffect, useMemo, useRef, useState } from 'react';
import { coordinateDensity } from '../quant/turbo';
import './TurboViz.css';

type Props = {
  original: Float32Array;
  rotated: Float32Array;
  codes: Uint8Array;
  codebook: Float32Array;
  selected: number | null;
};

const W = 720;
const H = 230;
const BASE = 196; // y of the axis
const BINS = 64;
const PHASES = ['1 · Original', '2 · Spin', '3 · Snap'] as const;

/**
 * Dot-histogram of all 384 numbers. Each dot is one number; dots stack in bins.
 * Phase 0: original values · Phase 1: after the random spin · Phase 2: snapped to levels.
 * Dots glide between phases (CSS transitions), so you watch the shape change.
 */
export function TurboViz({ original, rotated, codes, codebook, selected }: Props) {
  const d = original.length;
  const [phase, setPhase] = useState(0);
  const [run, setRun] = useState(0);
  const ref = useRef<SVGSVGElement>(null);

  // Axis range: wide enough for the biggest number in either view.
  const R = useMemo(() => {
    let m = 4 / Math.sqrt(d);
    for (let i = 0; i < d; i++) m = Math.max(m, Math.abs(original[i]), Math.abs(rotated[i]));
    return m * 1.05;
  }, [original, rotated, d]);
  const x = (v: number) => ((v + R) / (2 * R)) * W;

  const layouts = useMemo(() => {
    const snapped = Float32Array.from(codes, (c) => codebook[c]);
    return [original, rotated, snapped].map((vals) => {
      const bin = (v: number) => Math.min(BINS - 1, Math.max(0, Math.floor(((v + R) / (2 * R)) * BINS)));
      const counts = new Array(BINS).fill(0);
      const level = new Array<number>(d);
      for (let i = 0; i < d; i++) level[i] = counts[bin(vals[i])]++;
      const step = Math.min(4, (BASE - 14) / Math.max(...counts));
      return Array.from({ length: d }, (_, i) => ({
        x: x((bin(vals[i]) + 0.5) * ((2 * R) / BINS) - R),
        y: BASE - 3 - level[i] * step,
      }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original, rotated, codes, codebook, R, d]);

  // The theoretical bell curve, scaled to the dot histogram of phase 1.
  const bell = useMemo(() => {
    const binW = (2 * R) / BINS;
    const pts: string[] = [];
    let norm = 0;
    for (let k = -2000; k <= 2000; k++) norm += coordinateDensity((k / 2000) * R, d) * (R / 2000);
    const counts = new Array(BINS).fill(0);
    for (let i = 0; i < d; i++) counts[Math.min(BINS - 1, Math.max(0, Math.floor(((rotated[i] + R) / (2 * R)) * BINS)))]++;
    const step = Math.min(4, (BASE - 14) / Math.max(...counts));
    for (let k = 0; k <= 160; k++) {
      const v = -R + (2 * R * k) / 160;
      const expected = (d * coordinateDensity(v, d) * binW) / norm;
      pts.push(`${x(v).toFixed(1)},${(BASE - 3 - expected * step).toFixed(1)}`);
    }
    return pts.join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rotated, R, d]);

  // Play 1 → 2 → 3 once the picture scrolls into view (and on Replay).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const timers: number[] = [];
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      timers.push(window.setTimeout(() => setPhase(1), 900), window.setTimeout(() => setPhase(2), 2600));
    }, { threshold: 0.5 });
    io.observe(el);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [run, original]);

  const pos = layouts[phase];
  const outliers = Array.from(original).filter((v) => Math.abs(v) > 3 / Math.sqrt(d)).length;

  return (
    <figure className="turbo-viz">
      <div className="turbo-steps" role="group" aria-label="TurboQuant steps">
        {PHASES.map((p, i) => (
          <button key={p} className={`chip${phase === i ? ' on' : ''}`} aria-pressed={phase === i} onClick={() => setPhase(i)}>
            {p}
          </button>
        ))}
        <button className="btn btn-ghost" onClick={() => { setPhase(0); setRun((r) => r + 1); }}>↻ Replay</button>
      </div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className={`phase-${phase}`} aria-hidden="true">
        {codebook.length <= 16 && Array.from(codebook).map((c, k) => (
          <g key={k} className="level">
            <line x1={x(c)} x2={x(c)} y1={8} y2={BASE} />
            <text x={x(c)} y={H - 6}>L{k + 1}</text>
          </g>
        ))}
        <polyline className="bell" points={bell} />
        <line className="axis" x1={0} x2={W} y1={BASE} y2={BASE} />
        <line className="axis zero" x1={x(0)} x2={x(0)} y1={BASE} y2={BASE + 6} />
        {pos.map((p, i) => (
          <circle
            key={i}
            r={i === selected ? 4.5 : 2}
            className={i === selected ? 'dot sel' : 'dot'}
            style={{ transform: `translate(${p.x}px, ${p.y}px)`, transitionDelay: `${(i % 48) * 6}ms` }}
          />
        ))}
      </svg>
      <figcaption>
        {phase === 0 && (
          <>
            <b>Original:</b> each dot is one of the {d} numbers, stacked by value. Ours already look
            roughly bell-shaped{outliers > 0 ? `, with ${outliers} stragglers far out` : ''}, but nothing guarantees
            it: other models produce big outlier numbers, and every sentence differs. Fixed levels can’t be trusted yet.
          </>
        )}
        {phase === 1 && (
          <>
            <b>Spin:</b> multiply by one fixed random rotation. Lengths and angles don’t change, so search still works, but
            the numbers now follow the <span className="bell-key">same known bell curve</span> for <em>any</em> vector:
            spread ≈ 1/√{d} ≈ {(1 / Math.sqrt(d)).toFixed(3)}.
          </>
        )}
        {phase === 2 && (
          <>
            <b>Snap:</b> because the shape is known in advance, the best {codebook.length} levels were computed once,
            from the bell curve alone, never from data. Each number is stored as its level number ({Math.log2(codebook.length) || 0}{' '}
            bit{codebook.length > 2 ? 's' : ''}).
          </>
        )}
      </figcaption>
    </figure>
  );
}
