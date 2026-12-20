/** Helpers for the Scale it up slider. */

/**
 * Map a slider position (0…max) to a vector count from 1,000 to 1 billion on a
 * log scale, so each step of 1/6 of the slider is ×10. Rounded to friendly numbers.
 */
export function sliderToCount(pos: number, max: number): number {
  const exp = 3 + (6 * pos) / max;
  const raw = 10 ** exp;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const nice = Math.round((raw / mag) * 10) / 10; // 2 significant digits
  return Math.round(nice * mag);
}

/** 1500000 → "1.5 million" (or "1.5M" when short). */
export function formatCount(n: number, short = false): string {
  const units: [number, string, string][] = [
    [1e9, ' billion', 'B'],
    [1e6, ' million', 'M'],
    [1e3, ' thousand', 'K'],
  ];
  for (const [v, long, s] of units) {
    if (n >= v) {
      const x = n / v;
      const txt = x >= 100 ? x.toFixed(0) : x % 1 === 0 ? x.toFixed(0) : x.toFixed(1);
      if (short) return `${txt}${s}`;
      return v === 1e3 && !short ? n.toLocaleString('en-US') : `${txt}${long}`;
    }
  }
  return n.toLocaleString('en-US');
}

const GB = 1024 ** 3;

/** A rough sense of scale: what kind of machine has this much RAM? */
export function fitsIn(bytes: number): string {
  if (bytes <= 8 * GB) return 'fits in a phone’s RAM';
  if (bytes <= 64 * GB) return 'fits in a laptop’s RAM';
  if (bytes <= 1024 * GB) return 'needs a big server';
  const servers = Math.ceil(bytes / (1024 * GB));
  return `needs ~${servers} servers with 1 TB each`;
}
