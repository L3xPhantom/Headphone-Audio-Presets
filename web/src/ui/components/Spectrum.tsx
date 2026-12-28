import { useEffect, useRef } from 'react';
import type { AudioEngine } from '../../contracts.ts';
import { TEST_IDS } from '../../testIds.ts';
import { SPECTRUM_FLOOR_DB, spectrumColumns } from '../graph/geometry.ts';

/** Longest time the analyser is followed after playback stops. */
const DECAY_MS = 2000;

/** Draws only what the analyser reports. Blank when nothing plays. */
export function Spectrum({ engine, playing }: { engine: AudioEngine | null; playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas && engine ? canvas.getContext('2d') : null;
    if (!canvas || !engine || !context) return;
    const bins = new Float32Array(engine.spectrumBinCount);
    let columns = new Float32Array(0);
    let frame = 0;
    const stoppedAt = performance.now();

    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.clearRect(0, 0, width, height);
      const count = Math.ceil(width / (2 * ratio));
      if (columns.length !== count) columns = new Float32Array(count);
      engine.readSpectrum(bins);
      spectrumColumns(bins, engine.sampleRate, columns);

      let audible = false;
      context.beginPath();
      context.moveTo(0, height);
      columns.forEach((level, i) => {
        if (level > SPECTRUM_FLOOR_DB) audible = true;
        const x = ((i + 0.5) / count) * width;
        context.lineTo(x, height * Math.min(1, Math.max(0, level / SPECTRUM_FLOOR_DB)));
      });
      context.lineTo(width, height);

      if (!playing && (!audible || performance.now() - stoppedAt > DECAY_MS)) {
        context.clearRect(0, 0, width, height);
        return;
      }
      if (audible) {
        const fill = context.createLinearGradient(0, 0, 0, height);
        fill.addColorStop(0, 'rgba(26, 170, 196, 0.45)');
        fill.addColorStop(1, 'rgba(26, 170, 196, 0.06)');
        context.fillStyle = fill;
        context.fill();
        context.strokeStyle = 'rgba(26, 170, 196, 0.8)';
        context.lineWidth = ratio;
        context.stroke();
      }
      frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [engine, playing]);

  return <canvas ref={ref} data-testid={TEST_IDS.spectrum} aria-hidden="true" />;
}
