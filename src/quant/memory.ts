/**
 * Memory math for each storage mode.
 * These count the vectors plus any shared tables the method needs.
 * They exclude index overhead (graphs, IDs, metadata).
 */

export type Mode = 'fp32' | 'int8' | 'binary' | 'pq';
export const MODES: Mode[] = ['fp32', 'int8', 'binary', 'pq'];

export const MODE_INFO: Record<Mode, { name: string; short: string; color: string }> = {
  fp32: { name: 'Flat FP32', short: 'FP32', color: 'var(--fp32)' },
  int8: { name: 'Scalar INT8', short: 'INT8', color: 'var(--int8)' },
  binary: { name: 'Binary', short: 'Binary', color: 'var(--binary)' },
  pq: { name: 'Product quantization', short: 'PQ', color: 'var(--pq)' },
};

export const DIM = 384;
export const PQ_M = 48;
export const PQ_K = 256;

/** Bytes to store one vector. */
export function bytesPerVector(mode: Mode, dim = DIM, M = PQ_M): number {
  switch (mode) {
    case 'fp32':
      return dim * 4; // 4-byte float per number
    case 'int8':
      return dim; // 1 byte per number
    case 'binary':
      return Math.ceil(dim / 8); // 1 bit per number
    case 'pq':
      return M; // 1-byte pattern ID per piece (K ≤ 256)
  }
}

/** Shared, one-time bytes a mode needs no matter how many vectors there are. */
export function sharedBytes(mode: Mode, dim = DIM, M = PQ_M, K = PQ_K): number {
  switch (mode) {
    case 'int8':
      return dim * 2 * 4; // a float min and step per dimension
    case 'pq':
      return M * K * (dim / M) * 4; // the codebook: M × K patterns of dim/M floats
    default:
      return 0;
  }
}

/** Total bytes for n vectors, shared tables included. */
export function totalBytes(mode: Mode, n: number): number {
  return n * bytesPerVector(mode) + sharedBytes(mode);
}

/** Human-friendly size, using 1 KB = 1,024 bytes. */
export function formatBytes(bytes: number): string {
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  if (i === 0) return `${Math.round(v).toLocaleString()} bytes`;
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
}
