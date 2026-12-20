import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Spark } from './Spark';
import type { PQCodebook } from '../quant/pq';

type Props = {
  original: Float32Array;
  codes: Uint8Array;
  codebook: PQCodebook;
  scale: number;
  selected: number | null;
  onSelect: (piece: number) => void;
};

/**
 * 48 tiles, one per piece of 8 numbers. Each tile hops up and flips over:
 * the front shows the real piece, the back shows its nearest codebook
 * pattern and the 1-byte ID that is actually stored.
 */
export function PQPieces({ original, codes, codebook, scale, selected, onSelect }: Props) {
  const { M, K, dsub, centroids } = codebook;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const focusIdx = selected ?? 0;
  const box = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(false);

  // Start the hop-and-flip only once the pieces are actually on screen.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setPlay(true);
        io.disconnect();
      }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  function onKey(e: KeyboardEvent, m: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'Home' ? -m : e.key === 'End' ? M - 1 - m : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.max(0, Math.min(M - 1, m + step));
    onSelect(next);
    refs.current[next]?.focus();
  }

  return (
    <div ref={box} className={`pq-flow${play ? ' play' : ''}`} role="group" aria-label="48 pieces, each replaced by a codebook pattern ID. Use arrow keys to move between pieces.">
      {Array.from({ length: M }, (_, m) => {
        const id = codes[m];
        const c = (m * K + id) * dsub;
        return (
          <button
            key={m}
            ref={(el) => {
              refs.current[m] = el;
            }}
            className={`piece${selected === m ? ' sel' : ''}`}
            style={{ '--m': m } as React.CSSProperties}
            tabIndex={m === focusIdx ? 0 : -1}
            aria-pressed={selected === m}
            aria-label={`Piece ${m + 1}: stored as pattern ID ${id}`}
            onClick={() => onSelect(m)}
            onKeyDown={(e) => onKey(e, m)}
          >
            <span className="piece-inner">
              <span className="face front">
                <Spark values={original.subarray(m * dsub, (m + 1) * dsub)} scale={scale} />
              </span>
              <span className="face back">
                <Spark values={centroids.subarray(c, c + dsub)} scale={scale} color="var(--pq)" />
                <b className="mono">#{id}</b>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
