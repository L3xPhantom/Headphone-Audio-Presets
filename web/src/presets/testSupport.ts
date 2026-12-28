import { LIMITS, type EqSettings, type FilterType } from '../contracts.ts';

/** mulberry32: seeded, so a failure can be reproduced. */
export function randomSettings(seed: number): EqSettings {
  let state = seed;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (min: number, max: number, decimals = 2) =>
    Number((min + random() * (max - min)).toFixed(decimals));
  const gain = () => (random() < 0.3 ? 0 : between(LIMITS.gain.min, LIMITS.gain.max));
  const types: FilterType[] = ['peaking', 'lowshelf', 'highshelf'];
  return {
    preamp: between(LIMITS.preamp.min, LIMITS.preamp.max),
    tone: { bass: gain(), voice: gain(), treble: gain() },
    bands: Array.from({ length: 10 }, gain),
    filters: Array.from({ length: Math.floor(random() * 6) }, () => ({
      type: types[Math.floor(random() * 3)]!,
      frequency: between(LIMITS.filterFrequency.min, LIMITS.filterFrequency.max),
      gain: between(1, 20) * (random() < 0.5 ? -1 : 1),
      q: between(LIMITS.filterQ.min, LIMITS.filterQ.max, 4),
    })),
  };
}
