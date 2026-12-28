export const MIN_HZ = 20;
export const MAX_HZ = 20000;
export const SPECTRUM_FLOOR_DB = -90;

const SPAN = Math.log(MAX_HZ / MIN_HZ);

export const freqToX = (hz: number, width: number) => (Math.log(hz / MIN_HZ) / SPAN) * width;
export const xToFreq = (x: number, width: number) => MIN_HZ * Math.exp((x / width) * SPAN);

/** The dB axis is symmetric: +range at the top, −range at the bottom. */
export const dbToY = (db: number, range: number, height: number) => ((range - db) / (2 * range)) * height;
export const yToDb = (y: number, range: number, height: number) => range - (y / height) * 2 * range;

/** Smallest axis step that fits the curve; sliders alone never make the axis jump. */
export function rangeFor(values: ArrayLike<number>): number {
  let max = 0;
  for (let i = 0; i < values.length; i++) max = Math.max(max, Math.abs(values[i]!));
  return [18, 24, 30, 36, 48].find((range) => max <= range) ?? 60;
}

export function curvePath(
  freqs: ArrayLike<number>,
  values: ArrayLike<number>,
  width: number,
  height: number,
  range: number,
): string {
  let path = '';
  for (let i = 0; i < freqs.length; i++) {
    const x = freqToX(freqs[i]!, width);
    const y = dbToY(values[i]!, range, height);
    path += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return path;
}

/**
 * One level per column, taken from the analyser bins the column covers: the loudest
 * bin where several share a column, interpolation where a bin is wider than a column.
 */
export function spectrumColumns(bins: Float32Array, sampleRate: number, out: Float32Array): void {
  const binHz = sampleRate / 2 / bins.length;
  const last = bins.length - 1;
  const at = (i: number) => Math.max(SPECTRUM_FLOOR_DB, bins[i]!);
  for (let column = 0; column < out.length; column++) {
    const from = xToFreq(column, out.length) / binHz;
    const to = xToFreq(column + 1, out.length) / binHz;
    if (to - from < 1) {
      const position = Math.min(last, (from + to) / 2);
      const low = Math.floor(position);
      const mix = position - low;
      out[column] = at(low) * (1 - mix) + at(Math.min(last, low + 1)) * mix;
    } else {
      let max = SPECTRUM_FLOOR_DB;
      for (let i = Math.floor(from); i <= Math.min(last, Math.ceil(to)); i++) max = Math.max(max, at(i));
      out[column] = max;
    }
  }
}

export function snap(value: number, step: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value / step) * step));
}
