import { describe, expect, it } from 'vitest';
import { curvePath, dbToY, freqToX, rangeFor, snap, SPECTRUM_FLOOR_DB, spectrumColumns, xToFreq, yToDb } from './geometry.ts';

describe('graph geometry', () => {
  it('maps 20 Hz to 20 kHz logarithmically and back', () => {
    expect(freqToX(20, 300)).toBe(0);
    expect(freqToX(20000, 300)).toBeCloseTo(300);
    expect(freqToX(200, 300)).toBeCloseTo(100);
    expect(xToFreq(200, 300)).toBeCloseTo(2000);
  });

  it('has a symmetric dB axis', () => {
    expect(dbToY(18, 18, 200)).toBe(0);
    expect(dbToY(0, 18, 200)).toBe(100);
    expect(yToDb(200, 18, 200)).toBe(-18);
  });

  it('widens the axis only when the curve needs it', () => {
    expect(rangeFor([0, -17.9])).toBe(18);
    expect(rangeFor([25])).toBe(30);
    expect(rangeFor([500])).toBe(60);
  });

  it('draws one path point per frequency', () => {
    expect(curvePath([20, 20000], [18, -18], 100, 50, 18)).toBe('M0.00 0.00L100.00 50.00');
  });

  it('keeps silence on the floor and keeps a lone peak', () => {
    const bins = new Float32Array(1024).fill(-Infinity);
    const out = new Float32Array(200);
    spectrumColumns(bins, 48000, out);
    expect(out.every((level) => level === SPECTRUM_FLOOR_DB)).toBe(true);
    bins[600] = -10;
    spectrumColumns(bins, 48000, out);
    expect(Math.max(...out)).toBeCloseTo(-10);
  });

  it('snaps a dragged value to the step inside the limits', () => {
    expect(snap(3.3, 0.5, -12, 12)).toBe(3.5);
    expect(snap(40, 0.5, -12, 12)).toBe(12);
  });
});
