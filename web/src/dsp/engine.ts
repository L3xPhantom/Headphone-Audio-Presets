import type { AudioEngine } from '../contracts.ts';
import { createEqGraph } from './graph.ts';

/** A media element can be captured only once in its lifetime, so the node is remembered. */
const sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

function audioContextClass(): typeof AudioContext | undefined {
  const scope = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return scope.AudioContext ?? scope.webkitAudioContext;
}

export function isAudioSupported(): boolean {
  return audioContextClass() !== undefined;
}

export function createAudioEngine(): AudioEngine {
  const Context = audioContextClass();
  if (!Context) throw new Error('Web Audio is not available');
  const ctx = new Context();
  const graph = createEqGraph(ctx);
  const connected = new Set<MediaElementAudioSourceNode>();
  let disposal: Promise<void> | null = null;

  return {
    sampleRate: ctx.sampleRate,
    spectrumBinCount: graph.spectrumBinCount,
    connect(media) {
      if (disposal) return;
      let source = sources.get(media);
      if (source && source.context !== ctx) {
        throw new Error('This media element already belongs to another audio engine');
      }
      if (!source) {
        source = ctx.createMediaElementSource(media);
        sources.set(media, source);
      }
      // Connecting the same pair of nodes again is a no-op in Web Audio.
      source.connect(graph.input);
      connected.add(source);
    },
    async resume() {
      // Covers 'suspended' and the iOS-only 'interrupted'.
      if (!disposal && ctx.state !== 'running' && ctx.state !== 'closed') await ctx.resume();
    },
    setSettings(settings) {
      if (!disposal) graph.setSettings(settings);
    },
    setBypass(bypass) {
      if (!disposal) graph.setBypass(bypass);
    },
    setVolume(volume) {
      if (!disposal) graph.setVolume(volume);
    },
    readSpectrum(out) {
      if (disposal) out.fill(-Infinity);
      else graph.readSpectrum(out);
    },
    readMeter() {
      return disposal ? { left: 0, right: 0, clipped: false } : graph.readMeter();
    },
    dispose() {
      if (!disposal) {
        for (const source of connected) source.disconnect();
        connected.clear();
        graph.dispose();
        disposal = ctx.state === 'closed' ? Promise.resolve() : ctx.close();
      }
      return disposal;
    },
  };
}
