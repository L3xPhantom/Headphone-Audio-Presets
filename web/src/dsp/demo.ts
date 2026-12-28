import { encodeWav } from './wav.ts';

/**
 * The built-in demo loop, synthesised here: nothing is sampled or bundled.
 * Four bars of 4/4 at 90 BPM with drums, bass, soft chords and a short line.
 */
const RATE = 44100;
const BEAT = (RATE * 60) / 90;
const FRAMES = BEAT * 16;
const PEAK = 10 ** (-4.5 / 20);
const TAU = 2 * Math.PI;

type Stereo = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** mulberry32: a small seeded generator, so the noise is identical on every run. */
function createNoise(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}

/**
 * Adds a mono sound at a beat position. Anything running past the end wraps to the
 * start, which is what makes the loop seamless.
 */
function add(out: Stereo, beat: number, seconds: number, pan: number, sound: (t: number) => number): void {
  const start = Math.round(beat * BEAT);
  const length = Math.round(seconds * RATE);
  const left = Math.cos(((pan + 1) * Math.PI) / 4);
  const right = Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < length; i++) {
    // A 5 ms fade at the cut-off keeps truncated tails from clicking.
    const value = sound(i / RATE) * Math.min(1, (length - i) / (0.005 * RATE));
    const at = (start + i) % FRAMES;
    out[0][at] = out[0][at]! + value * left;
    out[1][at] = out[1][at]! + value * right;
  }
}

/** sin(2x), sin(3x) and sin(5x) from one sine and cosine, which is much faster than three more calls. */
function harmonics(x: number): [number, number, number, number] {
  const s = Math.sin(x);
  const sq = s * s;
  return [s, 2 * s * Math.cos(x), s * (3 - 4 * sq), s * (5 + sq * (16 * sq - 20))];
}

const attack = (t: number, seconds: number) => Math.min(1, t / seconds);

// Root (bass) and chord notes of each bar, as MIDI numbers.
const BARS = [
  { root: 41, chord: [53, 57, 60, 64] }, // Fmaj7
  { root: 40, chord: [52, 55, 59, 62] }, // Em7
  { root: 38, chord: [53, 57, 60, 62] }, // Dm7
  { root: 43, chord: [53, 55, 59, 62] }, // G7
];

// [beat, length in beats, MIDI note]
const LINE: readonly (readonly [number, number, number])[] = [
  [0.5, 0.5, 76], [1.5, 1, 72], [3, 0.5, 69], [3.5, 0.5, 72],
  [4.5, 1.5, 71], [6.5, 0.5, 67], [7, 0.75, 74],
  [8.5, 0.5, 77], [9.5, 0.5, 74], [10, 1, 69], [11.5, 0.5, 72],
  [12.5, 1, 74], [14, 0.5, 79], [14.75, 1, 71],
];

function drums(out: Stereo): void {
  const noise = createNoise(0x5eed);
  for (let bar = 0; bar < 4; bar++) {
    const first = bar * 4;
    for (const offset of [0, 1.75, 2.5]) {
      let phase = 0;
      add(out, first + offset, 0.35, 0, (t) => {
        phase += (TAU * (48 + 100 * Math.exp(-t / 0.03))) / RATE;
        return 0.8 * Math.sin(phase) * Math.exp(-t / 0.11) * attack(t, 0.002);
      });
    }
    for (const offset of [1, 3]) {
      let low = 0;
      add(out, first + offset, 0.25, 0.05, (t) => {
        const white = noise();
        low += 0.3 * (white - low);
        const body = Math.sin(TAU * 190 * t) * Math.exp(-t / 0.04);
        return (0.22 * low * Math.exp(-t / 0.07) + 0.18 * body) * attack(t, 0.001);
      });
    }
    for (let step = 0; step < 8; step++) {
      let previous = 0;
      let before = 0;
      const level = step % 2 ? 0.24 : 0.13;
      add(out, first + step / 2, 0.12, step % 2 ? 0.3 : -0.3, (t) => {
        // Second difference of white noise: a cheap, steep high-pass.
        const white = noise();
        const high = (white - 2 * previous + before) / 4;
        before = previous;
        previous = white;
        return level * high * Math.exp(-t / 0.028) * attack(t, 0.001) * 2;
      });
    }
  }
}

function bass(out: Stereo): void {
  BARS.forEach(({ root }, bar) => {
    const notes: [number, number, number][] = [[0, 1.5, root], [1.75, 0.6, root], [2.5, 1, root], [3.5, 0.5, root + 12]];
    for (const [beat, beats, note] of notes) {
      const f = hz(note);
      const seconds = (beats * BEAT) / RATE;
      add(out, bar * 4 + beat, seconds + 0.06, 0, (t) => {
        const tone = Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t) + 0.12 * Math.sin(TAU * 3 * f * t);
        const release = t < seconds ? 1 : Math.max(0, 1 - (t - seconds) / 0.06);
        return 0.3 * tone * attack(t, 0.008) * release * (0.7 + 0.3 * Math.exp(-t / 0.2));
      });
    }
  });
}

function chords(out: Stereo): void {
  const seconds = (4 * BEAT) / RATE;
  BARS.forEach(({ chord }, bar) => {
    chord.forEach((note, voice) => {
      // The two sides are detuned by a fraction of a hertz: width without phase cancellation in mono.
      for (const side of [-1, 1]) {
        const f = hz(note) + side * 0.35;
        add(out, bar * 4, seconds + 0.5, side * 0.6, (t) => {
          const [h1, h2, h3, h5] = harmonics(TAU * f * t + voice);
          const tone = h1 + 0.35 * h2 + 0.18 * h3 + 0.08 * h5;
          const release = t < seconds ? 1 : Math.max(0, 1 - (t - seconds) / 0.5);
          return 0.052 * tone * attack(t, 0.25) * release;
        });
      }
    });
  });
}

function line(out: Stereo): void {
  for (const [beat, beats, note] of LINE) {
    const f = hz(note);
    const seconds = (beats * BEAT) / RATE + 0.25;
    // A dotted-eighth echo on alternating sides.
    for (const [delay, level, pan] of [[0, 1, 0], [0.75, 0.3, -0.5], [1.5, 0.12, 0.5]] as const) {
      add(out, beat + delay, seconds, pan, (t) => {
        const phase = TAU * f * t + 0.012 * f * 0.2 * Math.sin(TAU * 5 * t) * attack(t, 0.3);
        const [h1, h2, h3, h5] = harmonics(phase);
        const tone =
          h1 +
          0.45 * h2 * Math.exp(-t / 0.3) +
          0.3 * h3 * Math.exp(-t / 0.15) +
          0.15 * h5 * Math.exp(-t / 0.08);
        return 0.17 * level * tone * attack(t, 0.012) * Math.exp(-t / 0.55);
      });
    }
  }
}

/** Removes any DC offset and scales the loudest sample to PEAK. */
function master(out: Stereo): void {
  let peak = 0;
  for (const channel of out) {
    let mean = 0;
    for (const value of channel) mean += value;
    mean /= FRAMES;
    for (let i = 0; i < FRAMES; i++) {
      const value = channel[i]! - mean;
      channel[i] = value;
      peak = Math.max(peak, Math.abs(value));
    }
  }
  for (const channel of out) {
    for (let i = 0; i < FRAMES; i++) channel[i] = channel[i]! * (PEAK / peak);
  }
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function createDemoTrack(): Promise<File> {
  const out: Stereo = [new Float32Array(FRAMES), new Float32Array(FRAMES)];
  for (const part of [drums, bass, chords, line, master]) {
    part(out);
    await pause();
  }
  return new File([encodeWav(out, RATE)], 'soundpreset-demo.wav', { type: 'audio/wav' });
}
