import { useId, useRef, type KeyboardEvent } from 'react';
import './BarField.css';

type Props = {
  /** The numbers to draw. null draws flat bars (nothing typed yet). */
  values: ArrayLike<number> | null;
  /** The value that fills a bar's half-height. */
  scale: number;
  selected: number | null;
  onSelect: (i: number | null) => void;
  /** Accessible name, e.g. "384 numbers for your sentence". */
  label: string;
  /** Optional faint outline of the original values (to see what changed). */
  ghost?: ArrayLike<number> | null;
  /** Color bars by sign (default) or with one flat color. */
  color?: string;
  /** Short text for screen readers describing bar i. */
  describe?: (i: number) => string;
};

const N = 384;

/**
 * 384 bars arranged in rows (48 per row on wide screens, 24 on phones).
 * Each bar grows up for positive numbers and down for negative ones.
 *
 * Keyboard: Tab in, then arrows move, Home/End jump, Escape clears.
 */
export function BarField({ values, scale, selected, onSelect, label, ghost, color, describe }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const uid = useId();

  function cols() {
    const raw = ref.current ? getComputedStyle(ref.current).getPropertyValue('--cols') : '48';
    return parseInt(raw, 10) || 48;
  }

  function onKey(e: KeyboardEvent) {
    const cur = selected ?? -1;
    const c = cols();
    const moves: Record<string, number> = {
      ArrowRight: cur + 1,
      ArrowLeft: cur - 1,
      ArrowDown: cur < 0 ? 0 : cur + c,
      ArrowUp: cur - c,
      Home: 0,
      End: N - 1,
    };
    if (e.key in moves) {
      e.preventDefault();
      onSelect(Math.max(0, Math.min(N - 1, moves[e.key])));
    } else if (e.key === 'Escape') {
      onSelect(null);
    }
  }

  const s = scale || 1;
  return (
    <div
      ref={ref}
      className="barfield"
      role="listbox"
      tabIndex={0}
      aria-label={`${label}. Use arrow keys to inspect each number.`}
      aria-activedescendant={selected != null ? `${uid}-${selected}` : undefined}
      onKeyDown={onKey}
    >
      {Array.from({ length: N }, (_, i) => {
        const v = values ? values[i] : 0;
        const g = ghost ? ghost[i] : null;
        const sel = selected === i;
        return (
          <div
            key={i}
            id={`${uid}-${i}`}
            role="option"
            aria-selected={sel}
            aria-label={describe ? describe(i) : `Number ${i + 1}: ${v.toFixed(4)}`}
            className={`bar${sel ? ' sel' : ''}`}
            style={{ '--i': i } as React.CSSProperties}
            onClick={() => onSelect(sel ? null : i)}
          >
            {g != null && (
              <span className="ghost" style={{ transform: `scaleY(${clamp(g / s)})` }} />
            )}
            <span
              className="fill"
              style={{
                transform: `scaleY(${clamp(v / s)})`,
                background: color ?? (v >= 0 ? 'var(--pos)' : 'var(--neg)'),
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

const clamp = (x: number) => Math.max(-1, Math.min(1, x));
