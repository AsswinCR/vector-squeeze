/** A tiny bar chart of a few numbers (used for PQ pieces). */
export function Spark({ values, scale, color }: { values: ArrayLike<number>; scale: number; color?: string }) {
  const n = values.length;
  const s = scale || 1;
  return (
    <svg className="spark" viewBox={`0 0 ${n * 3} 20`} preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2={n * 3} y1="10" y2="10" className="spark-axis" />
      {Array.from({ length: n }, (_, i) => {
        const h = Math.max(-1, Math.min(1, values[i] / s)) * 9.5;
        return (
          <rect
            key={i}
            x={i * 3 + 0.3}
            width="2.4"
            y={h >= 0 ? 10 - h : 10}
            height={Math.abs(h)}
            fill={color ?? (h >= 0 ? 'var(--pos)' : 'var(--neg)')}
          />
        );
      })}
    </svg>
  );
}
