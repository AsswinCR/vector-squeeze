/**
 * Memory math for each storage mode.
 * These count the vectors plus any shared tables the method needs.
 * They exclude index overhead (graphs, IDs, metadata).
 */

import { DEFAULT_TURBO, type TurboSettings } from './turbo';

export type Mode = 'fp32' | 'int8' | 'binary' | 'pq' | 'turbo';
export const MODES: Mode[] = ['fp32', 'int8', 'binary', 'pq', 'turbo'];

export const MODE_INFO: Record<Mode, { name: string; short: string; color: string }> = {
  fp32: { name: 'Flat FP32', short: 'FP32', color: 'var(--fp32)' },
  int8: { name: 'Scalar INT8', short: 'INT8', color: 'var(--int8)' },
  binary: { name: 'Binary', short: 'Binary', color: 'var(--binary)' },
  pq: { name: 'Product quantization', short: 'PQ', color: 'var(--pq)' },
  turbo: { name: 'TurboQuant', short: 'Turbo', color: 'var(--turbo)' },
};

export const DIM = 384;
export const PQ_M = 48;
export const PQ_K = 256;

/** Bytes to store one vector. TurboQuant depends on its bit setting. */
export function bytesPerVector(mode: Mode, t: TurboSettings = DEFAULT_TURBO, dim = DIM, M = PQ_M): number {
  switch (mode) {
    case 'turbo':
      // b bits per number, packed; QJL adds one float (γ, the error's length)
      return Math.ceil((dim * t.bits) / 8) + (t.qjl ? 4 : 0);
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
export function sharedBytes(mode: Mode, t: TurboSettings = DEFAULT_TURBO, dim = DIM, M = PQ_M, K = PQ_K): number {
  switch (mode) {
    case 'turbo': {
      // the d×d rotation (+ the d×d QJL matrix) in RAM, plus a tiny codebook.
      // Both matrices can be regenerated from a seed, but must sit in RAM to search.
      const levels = 1 << (t.qjl ? t.bits - 1 : t.bits);
      return dim * dim * 4 * (t.qjl ? 2 : 1) + levels * 4;
    }
    case 'int8':
      return dim * 2 * 4; // a float min and step per dimension
    case 'pq':
      return M * K * (dim / M) * 4; // the codebook: M × K patterns of dim/M floats
    default:
      return 0;
  }
}

/** Total bytes for n vectors, shared tables included. */
export function totalBytes(mode: Mode, n: number, t: TurboSettings = DEFAULT_TURBO): number {
  return n * bytesPerVector(mode, t) + sharedBytes(mode, t);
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
