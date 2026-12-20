/**
 * Squeeze ONE vector in a given mode and keep everything needed to explain
 * it: what was stored, and what comes back out.
 */
import { dequantizeInt8, quantizeInt8 } from './int8';
import { dequantizeBinary, getBit, quantizeBinary } from './binary';
import { decodePQ, encodePQ } from './pq';
import type { Mode } from './memory';
import type { QuantIndex } from './index';
import { dot } from '../lib/vec';

export type Squeezed = {
  mode: Mode;
  original: Float32Array;
  restored: Float32Array;
  int8?: Uint8Array;
  bits?: Uint8Array;
  pq?: Uint8Array;
};

export function squeeze(v: Float32Array, mode: Mode, index: QuantIndex): Squeezed {
  switch (mode) {
    case 'fp32':
      return { mode, original: v, restored: v };
    case 'int8': {
      const codes = quantizeInt8(v, index.int8.params);
      return { mode, original: v, restored: dequantizeInt8(codes, index.int8.params), int8: codes };
    }
    case 'binary': {
      const bits = quantizeBinary(v);
      return { mode, original: v, restored: dequantizeBinary(bits, v.length), bits };
    }
    case 'pq': {
      const codes = encodePQ(v, index.pq.codebook);
      return { mode, original: v, restored: decodePQ(codes, index.pq.codebook), pq: codes };
    }
  }
}

/** The stored form of number i, as a short human-readable string. */
export function storedLabel(s: Squeezed, i: number): string {
  switch (s.mode) {
    case 'fp32':
      return 'same 32-bit float';
    case 'int8':
      return `level ${s.int8![i]} of 0–255`;
    case 'binary':
      return `bit ${getBit(s.bits!, i)}`;
    case 'pq':
      return `piece ${Math.floor(i / 8) + 1} → pattern #${s.pq![Math.floor(i / 8)]}`;
  }
}

/** Cosine similarity between original and restored (1 = identical direction). */
export function fidelity(s: Squeezed): number {
  const a = s.original;
  const b = s.restored;
  return dot(a, b) / (Math.hypot(...a) * Math.hypot(...b) || 1);
}

/** Average absolute difference per number. */
export function meanAbsError(s: Squeezed): number {
  let e = 0;
  for (let i = 0; i < s.original.length; i++) e += Math.abs(s.original[i] - s.restored[i]);
  return e / s.original.length;
}
