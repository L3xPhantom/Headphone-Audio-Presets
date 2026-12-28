import type { FilterType, ParametricFilter } from '../contracts.ts';

export interface Biquad {
  readonly b: readonly [number, number, number];
  readonly a: readonly [number, number, number];
}

/** RBJ Audio EQ Cookbook coefficients, not normalised by a0. */
export function biquadCoefficients(filter: ParametricFilter, sampleRate: number): Biquad {
  const { type, frequency, gain, q } = filter;
  const A = 10 ** (gain / 40);
  // BiquadFilterNode degenerates to a constant gain at and above Nyquist.
  if (frequency >= sampleRate / 2) return constantGain(type, A);

  const w0 = (2 * Math.PI * frequency) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);

  if (type === 'peaking') {
    return {
      b: [1 + alpha * A, -2 * cos, 1 - alpha * A],
      a: [1 + alpha / A, -2 * cos, 1 - alpha / A],
    };
  }

  const k = 2 * Math.sqrt(A) * alpha;
  // The high shelf is the low shelf mirrored in frequency: cos and the odd terms change sign.
  const s = type === 'lowshelf' ? 1 : -1;
  const c = s * cos;
  return {
    b: [A * (A + 1 - (A - 1) * c + k), s * 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - k)],
    a: [A + 1 + (A - 1) * c + k, s * -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - k],
  };
}

function constantGain(type: FilterType, A: number): Biquad {
  return { b: [type === 'lowshelf' ? A * A : 1, 0, 0], a: [1, 0, 0] };
}

/**
 * |c0 + c1 z^-1 + c2 z^-2|^2 on the unit circle, written in phi = sin^2(w/2)
 * so that low frequencies do not lose precision to cancellation.
 */
function power([c0, c1, c2]: Biquad['b'], phi: number): number {
  const sum = c0 + c1 + c2;
  return sum * sum - 4 * (c0 * c1 + 4 * c0 * c2 + c1 * c2) * phi + 16 * c0 * c2 * phi * phi;
}

export function magnitudeDb({ b, a }: Biquad, frequency: number, sampleRate: number): number {
  const half = Math.sin((Math.PI * frequency) / sampleRate);
  const phi = half * half;
  return 10 * Math.log10(power(b, phi) / power(a, phi));
}
