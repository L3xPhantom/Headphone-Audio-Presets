/** Shelf conversions as Equalizer APO defines them (RBJ slope S and Q). */

const amplitudeSum = (gain: number): number => {
  const A = 10 ** (gain / 40);
  return A + 1 / A;
};

/** null when the slope is too steep for this gain to have a real Q. */
export function qFromSlope(slope: number, gain: number): number | null {
  const root = amplitudeSum(gain) * (1 / slope - 1) + 2;
  return root > 0 ? 1 / Math.sqrt(root) : null;
}

export function slopeFromQ(q: number, gain: number): number {
  return 1 / ((1 / (q * q) - 2) / amplitudeSum(gain) + 1);
}

/** Moves the corner frequency of an LS/HS filter to the centre (mid-gain) frequency. */
export function centreFromCorner(
  type: 'lowshelf' | 'highshelf',
  corner: number,
  gain: number,
  slope: number,
): number {
  const factor = 10 ** (Math.abs(gain) / 80 / slope);
  return type === 'lowshelf' ? corner * factor : corner / factor;
}
