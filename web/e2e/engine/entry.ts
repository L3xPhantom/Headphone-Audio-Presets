/** Runs in the test page: renders audio through the real graph and measures it. */
import { FLAT_SETTINGS, type EqSettings } from '../../src/contracts.ts';
import { createDemoTrack } from '../../src/dsp/demo.ts';
import { createAudioEngine } from '../../src/dsp/engine.ts';
import { createEqGraph, type EqGraph } from '../../src/dsp/graph.ts';
import { logFrequencies, totalResponseDb } from '../../src/dsp/response.ts';
import { encodeWav } from '../../src/dsp/wav.ts';

export type Settings = Partial<EqSettings>;

const full = (settings: Settings): EqSettings => ({ ...FLAT_SETTINGS, ...settings });

function play(ctx: OfflineAudioContext, graph: EqGraph, channels: Float32Array<ArrayBuffer>[]): void {
  const buffer = ctx.createBuffer(channels.length, channels[0]!.length, ctx.sampleRate);
  channels.forEach((data, i) => buffer.copyToChannel(data, i));
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(graph.input);
  source.start();
}

/** Magnitude in dB of a signal's Fourier transform at one frequency (Goertzel in complex form). */
function dftDb(signal: Float32Array, frequency: number, rate: number): number {
  const w = (2 * Math.PI * frequency) / rate;
  const k = 2 * Math.cos(w);
  let s1 = 0;
  let s2 = 0;
  for (const x of signal) {
    const s = x + k * s1 - s2;
    s2 = s1;
    s1 = s;
  }
  return 10 * Math.log10(s1 * s1 + s2 * s2 - k * s1 * s2);
}

/** Largest difference between the rendered impulse response and the computed curve. */
async function impulseError(settings: Settings, rate: number): Promise<{ left: number; right: number }> {
  const length = 2 ** 19;
  const ctx = new OfflineAudioContext(2, length, rate);
  const graph = createEqGraph(ctx);
  graph.setSettings(full(settings));
  const impulse = new Float32Array(length);
  impulse[0] = 1;
  play(ctx, graph, [impulse, impulse]);
  const out = await ctx.startRendering();
  graph.dispose();
  const frequencies = logFrequencies(240);
  const expected = totalResponseDb(full(settings), frequencies, rate);
  const worst = (channel: number) => {
    const data = out.getChannelData(channel);
    return Math.max(...frequencies.map((f, i) => Math.abs(dftDb(data, f, rate) - expected[i]!)));
  };
  return { left: worst(0), right: worst(1) };
}

/** Largest sample difference between noise going in and coming out, after the fades have settled. */
async function passThroughError(settings: Settings, bypass: boolean): Promise<number> {
  const rate = 48000;
  const ctx = new OfflineAudioContext(2, rate, rate);
  const graph = createEqGraph(ctx);
  graph.setSettings(full(settings));
  graph.setBypass(bypass);
  let seed = 1;
  const noise = () =>
    Float32Array.from({ length: rate }, () => {
      seed = (seed * 48271) % 2147483647;
      return (seed / 2147483647 - 0.5) * 0.8;
    });
  const input = [noise(), noise()];
  play(ctx, graph, input);
  const out = await ctx.startRendering();
  graph.dispose();
  let worst = 0;
  input.forEach((data, channel) => {
    const result = out.getChannelData(channel);
    for (let i = rate / 10; i < rate; i++) worst = Math.max(worst, Math.abs(result[i]! - data[i]!));
  });
  return worst;
}

export interface Change {
  at: number;
  settings?: Settings;
  bypass?: boolean;
  /** Real time to stay suspended, so that the graph's own timers can run. */
  waitMs?: number;
}

const RATE = 48000;
const SINE = 997;
const AMPLITUDE = 0.2;
// Render quantum boundary near 0.5 s; the sine's phase puts a crest exactly there.
const SWITCH = 188 * 128;

async function renderSine(start: Settings, changes: Change[], bypass = false): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(2, RATE * 1.25, RATE);
  const graph = createEqGraph(ctx);
  graph.setSettings(full(start));
  graph.setBypass(bypass);
  const sine = Float32Array.from(
    { length: ctx.length },
    (_, i) => AMPLITUDE * Math.cos((2 * Math.PI * SINE * (i - SWITCH)) / RATE),
  );
  play(ctx, graph, [sine, sine]);
  for (const change of changes) {
    void ctx.suspend(change.at).then(async () => {
      if (change.settings) graph.setSettings(full(change.settings));
      if (change.bypass !== undefined) graph.setBypass(change.bypass);
      if (change.waitMs) await new Promise((resolve) => setTimeout(resolve, change.waitMs));
      await ctx.resume();
    });
  }
  const out = await ctx.startRendering();
  graph.dispose();
  return out.getChannelData(0);
}

/**
 * The second difference of a sine is small and even; a step or corner in the waveform
 * stands far above it. The score is the largest value around the change relative to the
 * largest one in the steady parts before and after it. 1 means nothing was added.
 */
function clickScore(signal: Float32Array): number {
  const largest = (from: number, to: number) => {
    let max = 0;
    for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) {
      max = Math.max(max, Math.abs(signal[i + 1]! - 2 * signal[i]! + signal[i - 1]!));
    }
    return max;
  };
  return largest(0.45, 0.85) / Math.max(largest(0.3, 0.45), largest(1, 1.2));
}

/** Level of the sine at the end of a render, as a gain in dB over the input. */
function finalGainDb(signal: Float32Array): number {
  let peak = 0;
  for (let i = RATE; i < signal.length; i++) peak = Math.max(peak, Math.abs(signal[i]!));
  return 20 * Math.log10(peak / AMPLITUDE);
}

async function transition(start: Settings, changes: Omit<Change, 'at'>[], bypass = false) {
  const at = SWITCH / RATE;
  const timed = changes.map((change, i) => ({ ...change, at: at + (i * 128) / RATE }));
  if (changes.some((change) => change.waitMs)) timed[timed.length - 1]!.at = 0.6;
  const signal = await renderSine(start, timed, bypass);
  const last = changes.reduce<Settings>((settings, change) => change.settings ?? settings, start);
  const bypassed = changes.reduce((value, change) => change.bypass ?? value, bypass);
  // The same change made abruptly, to show the score would notice it.
  const before = await renderSine(start, [], bypass);
  const after = await renderSine(last, [], bypassed);
  const hard = before.slice();
  hard.set(after.subarray(SWITCH), SWITCH);
  return {
    score: clickScore(signal),
    hardScore: clickScore(hard),
    gainDb: finalGainDb(signal),
    expectedDb: bypassed ? 0 : totalResponseDb(full(last), [SINE], RATE)[0]!,
  };
}

/** A 1 kHz tone, at half of full scale by default, as a file for an audio element. */
function toneUrl(amplitude = 0.5, rate = 48000): string {
  const tone = Float32Array.from({ length: rate * 10 }, (_, i) => amplitude * Math.sin((2 * Math.PI * 1000 * i) / rate));
  return URL.createObjectURL(new Blob([encodeWav([tone, tone], rate)], { type: 'audio/wav' }));
}

const api = {
  impulseError,
  passThroughError,
  transition,
  toneUrl,
  createAudioEngine,
  createDemoTrack,
  flat: FLAT_SETTINGS,
};

export type EngineTestApi = typeof api;

declare global {
  interface Window {
    engineTest: EngineTestApi;
  }
}

window.engineTest = api;
