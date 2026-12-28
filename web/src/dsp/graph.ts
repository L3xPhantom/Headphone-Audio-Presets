import {
  SHELF_Q,
  type EqSettings,
  type MeterReading,
  type ParametricFilter,
} from '../contracts.ts';
import { biquadCoefficients } from './biquad.ts';
import { fixedFilters } from './response.ts';

/** Time constant of parameter ramps (slider moves, A/B). */
export const RAMP_TAU = 0.015;
/** Duration of the bypass and extra-filter crossfades. */
export const FADE_SECONDS = 0.03;

const SPECTRUM_FFT = 8192;
/** The largest window an analyser offers: about 0.7 s, so slow meter polling still sees clips. */
const METER_FFT = 32768;
const METER_OVERLAP = 512;

export interface EqGraph {
  readonly input: AudioNode;
  readonly spectrumBinCount: number;
  setSettings(settings: EqSettings): void;
  setBypass(bypass: boolean): void;
  setVolume(volume: number): void;
  readSpectrum(out: Float32Array<ArrayBuffer>): void;
  readMeter(): MeterReading;
  dispose(): void;
}

/** A linear gain ramp that can be redirected at any moment without a jump. */
function createFader(param: AudioParam, initial: number) {
  let from = initial;
  let to = initial;
  let start = 0;
  let end = 0;
  param.value = initial;
  return (target: number, now: number) => {
    if (target === to) return;
    const current = now >= end ? to : from + ((to - from) * (now - start)) / (end - start);
    from = current;
    to = target;
    start = now;
    end = now + FADE_SECONDS;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
    param.linearRampToValueAtTime(target, end);
  };
}

interface Chain {
  readonly nodes: AudioNode[];
  readonly output: GainNode;
}

export function createEqGraph(ctx: BaseAudioContext): EqGraph {
  // Stereo from here on: mono is copied to both sides and surround is downmixed.
  const input = new GainNode(ctx, {
    channelCount: 2,
    channelCountMode: 'explicit',
    channelInterpretation: 'speakers',
  });
  const sum = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  const preamp = ctx.createGain();
  const volume = ctx.createGain();
  const fadeDry = createFader(dry.gain, 0);
  const fadeWet = createFader(wet.gain, 1);

  input.connect(dry).connect(sum);
  input.connect(preamp);

  const nyquist = ctx.sampleRate / 2;
  const biquad = (f: ParametricFilter) =>
    new BiquadFilterNode(ctx, {
      type: f.type,
      frequency: Math.min(f.frequency, nyquist),
      Q: f.q,
      gain: f.gain,
    });

  const fixed = fixedFilters({ preamp: 0, tone: { bass: 0, voice: 0, treble: 0 }, bands: [], filters: [] }).map(biquad);
  let tail: AudioNode = preamp;
  for (const node of fixed) tail = tail.connect(node);
  const fixedOutput = tail;
  wet.connect(sum);

  const analyser = new AnalyserNode(ctx, { fftSize: SPECTRUM_FFT, smoothingTimeConstant: 0.8 });
  const splitter = ctx.createChannelSplitter(2);
  const meters = [0, 1].map((channel) => {
    const meter = new AnalyserNode(ctx, { fftSize: METER_FFT });
    splitter.connect(meter, channel);
    return meter;
  });
  sum.connect(analyser);
  sum.connect(splitter);
  sum.connect(volume).connect(ctx.destination);

  // At time 0 nothing has been processed yet, so values can be set without a ramp.
  const move = (param: AudioParam, value: number) => {
    if (ctx.currentTime === 0) param.value = value;
    else param.setTargetAtTime(value, ctx.currentTime, RAMP_TAU);
  };

  /* Extra filters: their topology varies, so a change builds a new chain and crossfades. */
  const buildChain = (filters: readonly ParametricFilter[], gain: number): Chain => {
    const output = new GainNode(ctx, { gain });
    const nodes: AudioNode[] = filters.map((f) => {
      // BiquadFilterNode shelves ignore Q, so any other slope needs its own coefficients.
      if (f.type === 'peaking' || Math.abs(f.q - SHELF_Q) < 1e-4) return biquad(f);
      const { b, a } = biquadCoefficients(f, ctx.sampleRate);
      return ctx.createIIRFilter([...b], [...a]);
    });
    let end: AudioNode = fixedOutput;
    for (const node of nodes) end = end.connect(node);
    end.connect(output).connect(wet);
    return { nodes, output };
  };
  const removeChain = (chain: Chain) => {
    const first = chain.nodes[0] ?? chain.output;
    fixedOutput.disconnect(first);
    for (const node of [...chain.nodes, chain.output]) node.disconnect();
  };

  let chain = buildChain([], 1);
  let chainKey = '[]';
  let retiring: Chain | null = null;
  let fadeEnd = 0;
  let pending: ParametricFilter[] | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const keyOf = (filters: readonly ParametricFilter[]) =>
    JSON.stringify(filters.map((f) => [f.type, f.frequency, f.gain, f.q]));

  const swap = (filters: ParametricFilter[]) => {
    const key = keyOf(filters);
    if (key === chainKey) return;
    chainKey = key;
    const now = ctx.currentTime;
    if (now === 0) {
      removeChain(chain);
      chain = buildChain(filters, 1);
      return;
    }
    retiring = chain;
    chain = buildChain(filters, 0);
    fadeEnd = now + FADE_SECONDS;
    for (const [node, from, to] of [[retiring.output, 1, 0], [chain.output, 0, 1]] as const) {
      node.gain.setValueAtTime(from, now);
      node.gain.linearRampToValueAtTime(to, fadeEnd);
    }
    schedule();
  };

  // Wall-clock timers only poll; the audio clock decides when the fade is over.
  const schedule = () => {
    timer = setTimeout(() => {
      if (ctx.currentTime < fadeEnd) return schedule();
      if (retiring) removeChain(retiring);
      retiring = null;
      const next = pending;
      pending = null;
      if (next) swap(next);
    }, FADE_SECONDS * 1000 + 10);
  };

  let lastMeterTime = 0;
  const samples = new Float32Array(METER_FFT);
  const peakOf = (meter: AnalyserNode, count: number) => {
    meter.getFloatTimeDomainData(samples);
    let peak = 0;
    for (let i = METER_FFT - count; i < METER_FFT; i++) peak = Math.max(peak, Math.abs(samples[i]!));
    return peak;
  };

  return {
    input,
    spectrumBinCount: analyser.frequencyBinCount,
    setSettings(settings) {
      move(preamp.gain, 10 ** (settings.preamp / 20));
      fixedFilters(settings).forEach((f, i) => move(fixed[i]!.gain, f.gain));
      const extra = settings.filters.filter((f) => f.gain !== 0).map((f) => ({ ...f }));
      // While a fade runs only the latest request is kept, so dragging cannot pile up chains.
      if (retiring) pending = extra;
      else swap(extra);
    },
    setBypass(bypass) {
      fadeDry(bypass ? 1 : 0, ctx.currentTime);
      fadeWet(bypass ? 0 : 1, ctx.currentTime);
    },
    setVolume(value) {
      if (Number.isFinite(value)) move(volume.gain, Math.min(1, Math.max(0, value)));
    },
    readSpectrum(out) {
      analyser.getFloatFrequencyData(out);
    },
    readMeter() {
      const now = ctx.currentTime;
      const elapsed = Math.round((now - lastMeterTime) * ctx.sampleRate);
      lastMeterTime = now;
      // A stopped clock means no new audio; the analysers still hold the old samples.
      if (elapsed <= 0) return { left: 0, right: 0, clipped: false };
      const count = Math.min(METER_FFT, elapsed + METER_OVERLAP);
      const left = peakOf(meters[0]!, count);
      const right = peakOf(meters[1]!, count);
      return { left, right, clipped: left > 1 || right > 1 };
    },
    dispose() {
      clearTimeout(timer);
      pending = null;
      for (const node of [input, dry, wet, preamp, ...fixed, sum, analyser, splitter, ...meters, volume]) {
        node.disconnect();
      }
      for (const c of [chain, retiring]) {
        if (c) for (const node of [...c.nodes, c.output]) node.disconnect();
      }
    },
  };
}
