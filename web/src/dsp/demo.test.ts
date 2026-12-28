import { beforeAll, describe, expect, it } from 'vitest';
import { createDemoTrack } from './demo.ts';

let file: File;
let view: DataView;
let channels: Float64Array[];
let elapsed: number;
let bytes: Uint8Array;

beforeAll(async () => {
  const started = performance.now();
  file = await createDemoTrack();
  elapsed = performance.now() - started;
  const buffer = await file.arrayBuffer();
  bytes = new Uint8Array(buffer);
  view = new DataView(buffer);
  const frames = (buffer.byteLength - 44) / 4;
  channels = [0, 1].map((c) =>
    Float64Array.from({ length: frames }, (_, i) => view.getInt16(44 + i * 4 + c * 2, true) / 32767),
  );
});

const text = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
const db = (x: number) => 20 * Math.log10(x);
const rms = (x: ArrayLike<number>) => Math.sqrt(Array.from(x).reduce((s, v) => s + v * v, 0) / x.length);

/** RMS of the part of a signal between two frequencies, from a plain DFT of 2^16 sample blocks. */
function bandRms(signal: Float64Array, low: number, high: number): number {
  const size = 65536;
  let power = 0;
  let blocks = 0;
  for (let start = 0; start + size <= signal.length; start += size) {
    const re = signal.slice(start, start + size);
    const im = new Float64Array(size);
    for (let i = 1, j = 0; i < size; i++) {
      let bit = size >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) [re[i], re[j]] = [re[j]!, re[i]!];
    }
    for (let len = 2; len <= size; len <<= 1) {
      for (let k = 0; k < len / 2; k++) {
        const cos = Math.cos((-2 * Math.PI * k) / len);
        const sin = Math.sin((-2 * Math.PI * k) / len);
        for (let i = k; i < size; i += len) {
          const j = i + len / 2;
          const r = re[j]! * cos - im[j]! * sin;
          const m = re[j]! * sin + im[j]! * cos;
          re[j] = re[i]! - r;
          im[j] = im[i]! - m;
          re[i] = re[i]! + r;
          im[i] = im[i]! + m;
        }
      }
    }
    for (let k = Math.ceil((low * size) / 44100); k < (high * size) / 44100; k++) {
      power += (2 * (re[k]! ** 2 + im[k]! ** 2)) / size ** 2;
    }
    blocks++;
  }
  return Math.sqrt(power / blocks);
}

describe('createDemoTrack', () => {
  it('is a 44.1 kHz stereo 16-bit WAV of 10 to 16 seconds', () => {
    expect(file.type).toBe('audio/wav');
    expect(file.name).toMatch(/\.wav$/);
    expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(view.getUint32(4, true)).toBe(file.size - 8);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(28, true)).toBe(176400);
    expect(view.getUint16(32, true)).toBe(4);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(file.size - 44);
    const seconds = channels[0]!.length / 44100;
    expect(seconds).toBeGreaterThanOrEqual(10);
    expect(seconds).toBeLessThanOrEqual(16);
  });

  it('is the same bytes every time', async () => {
    const again = new Uint8Array(await (await createDemoTrack()).arrayBuffer());
    expect(again.length).toBe(bytes.length);
    expect(again.every((value, i) => value === bytes[i])).toBe(true);
  });

  it('has a sensible level, no DC, a clean loop join and survives mono', () => {
    const [left, right] = channels as [Float64Array, Float64Array];
    const peak = db(Math.max(...channels.map((c) => c.reduce((p, v) => Math.max(p, Math.abs(v)), 0))));
    expect(peak).toBeGreaterThan(-6);
    expect(peak).toBeLessThan(-3);
    for (const channel of channels) {
      expect(Math.abs(channel.reduce((s, v) => s + v, 0) / channel.length)).toBeLessThan(1e-4);
      // The step across the join must be no larger than ordinary steps inside the loop.
      let largest = 0;
      for (let i = 1; i < channel.length; i++) largest = Math.max(largest, Math.abs(channel[i]! - channel[i - 1]!));
      const join = Math.abs(channel[0]! - channel[channel.length - 1]!);
      expect(join).toBeLessThan(Math.min(0.05, largest));
    }
    const mono = left.map((v, i) => (v + right[i]!) / 2);
    const stereo = Math.hypot(rms(left), rms(right)) / Math.SQRT2;
    expect(db(rms(mono) / stereo)).toBeGreaterThan(-1.5);

    const bands = [[20, 250], [250, 4000], [4000, 20000]].map(([lo, hi]) => db(bandRms(mono, lo!, hi!)));
    console.log(
      `demo: peak ${peak.toFixed(2)} dBFS, rms ${db(stereo).toFixed(1)}, bass/voice/treble ` +
        `${bands.map((v) => v.toFixed(1)).join('/')} dBFS, mono ${db(rms(mono) / stereo).toFixed(2)} dB, ${elapsed.toFixed(0)} ms`,
    );
    expect(bands[0]).toBeGreaterThan(-30);
    expect(bands[1]).toBeGreaterThan(-30);
    expect(bands[2]).toBeGreaterThan(-45);
  });
});
