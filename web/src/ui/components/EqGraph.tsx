import { useEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type PointerEvent } from 'react';
import { BAND_FREQUENCIES, LIMITS, type AudioEngine, type EqSettings } from '../../contracts.ts';
import { logFrequencies, totalResponseDb } from '../../dsp/index.ts';
import { useI18n } from '../../i18n/context.ts';
import { TEST_IDS } from '../../testIds.ts';
import { curvePath, dbToY, freqToX, rangeFor, snap, yToDb } from '../graph/geometry.ts';
import type { Action, Slot } from '../state/reducer.ts';
import { Spectrum } from './Spectrum.tsx';

const FREQS = logFrequencies(240);
const FREQ_TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const MINOR_TICKS = new Set([50, 200, 2000, 5000]);

interface Props {
  settings: EqSettings;
  other: { slot: Slot; settings: EqSettings };
  bypass: boolean;
  slot: Slot;
  engine: AudioEngine | null;
  playing: boolean;
  dispatch: Dispatch<Action>;
}

export function EqGraph({ settings, other, bypass, slot, engine, playing, dispatch }: Props) {
  const { t, db, number } = useI18n();
  const plotRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 800, height: 300 });
  const [dragging, setDragging] = useState<number | null>(null);
  const dragStart = useRef(0);

  useEffect(() => {
    const node = plotRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Keeps a touch drag on a handle from scrolling the page; React's listeners are passive.
  useEffect(() => {
    const svg = svgRef.current;
    const onTouch = (event: TouchEvent) => {
      if ((event.target as Element).classList.contains('handle-hit')) event.preventDefault();
    };
    svg?.addEventListener('touchstart', onTouch, { passive: false });
    return () => svg?.removeEventListener('touchstart', onTouch);
  }, []);

  const response = useMemo(() => totalResponseDb(settings, FREQS), [settings]);
  const otherResponse = useMemo(() => totalResponseDb(other.settings, FREQS), [other.settings]);
  const range = rangeFor(response);
  const { width, height } = size;
  const path = curvePath(FREQS, response, width, height, range);
  const otherPath = curvePath(FREQS, otherResponse, width, height, range);
  const showOther = otherPath !== path;
  const zero = dbToY(0, range, height);
  const dbTicks: number[] = [];
  for (let tick = -Math.floor((range - 1) / 6) * 6; tick < range; tick += 6) dbTicks.push(tick);
  const peak = Math.max(...response);

  const drag = (event: PointerEvent<SVGElement>, index: number) => {
    // A click without movement must not snap an imported off-step value.
    if (dragging !== index || Math.abs(event.clientY - dragStart.current) < 2) return;
    dragStart.current = -Infinity;
    const top = svgRef.current!.getBoundingClientRect().top;
    const gain = yToDb(event.clientY - top, range, height) - settings.preamp;
    dispatch({ type: 'band', index, value: snap(gain, LIMITS.gain.step, LIMITS.gain.min, LIMITS.gain.max) });
  };

  return (
    <figure className="graph card" data-bypass={bypass}>
      <div className="graph-frame">
        <div className="axis-y" aria-hidden="true">
          {dbTicks.map((tick) => (
            <span key={tick} style={{ top: `${(dbToY(tick, range, height) / height) * 100}%` }}>
              {tick > 0 ? `+${tick}` : String(tick).replace('-', '−')}
            </span>
          ))}
        </div>
        <div className="plot" ref={plotRef}>
          <Spectrum engine={engine} playing={playing} />
          <svg
            ref={svgRef}
            data-testid={TEST_IDS.eqGraph}
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={t('graph.description', { peak: db(peak) })}
          >
            {FREQ_TICKS.map((hz) => (
              <line key={hz} className="grid" x1={freqToX(hz, width)} x2={freqToX(hz, width)} y1={0} y2={height} />
            ))}
            {dbTicks.map((tick) => (
              <line
                key={tick}
                className={tick === 0 ? 'grid zero' : 'grid'}
                x1={0}
                x2={width}
                y1={dbToY(tick, range, height)}
                y2={dbToY(tick, range, height)}
              />
            ))}
            {showOther && <path className="curve-other" d={otherPath} />}
            <path className="curve-area" d={`${path}L${width} ${zero}L0 ${zero}Z`} />
            <path
              // A new element for each size, so the curve does not slide into place on load or resize.
              key={`${width}x${height}`}
              className="curve"
              data-testid={TEST_IDS.eqCurve}
              d={path}
              // Where CSS `d` is supported this eases preset and A/B changes.
              style={(dragging === null ? { d: `path("${path}")` } : undefined) as CSSProperties | undefined}
            />
            <g aria-hidden="true">
              {BAND_FREQUENCIES.map((hz, index) => {
                const x = freqToX(hz, width);
                const y = dbToY(settings.preamp + (settings.bands[index] ?? 0), range, height);
                return (
                  <g key={hz} className="handle" data-active={dragging === index}>
                    <circle className="handle-dot" cx={x} cy={y} r={5} />
                    <circle
                      className="handle-hit"
                      cx={x}
                      cy={y}
                      r={13}
                      onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        dragStart.current = event.clientY;
                        setDragging(index);
                      }}
                      onPointerMove={(event) => drag(event, index)}
                      onPointerUp={() => setDragging(null)}
                      onPointerCancel={() => setDragging(null)}
                      onLostPointerCapture={() => setDragging(null)}
                      onDoubleClick={() => dispatch({ type: 'band', index, value: 0 })}
                    />
                  </g>
                );
              })}
            </g>
          </svg>
          {bypass && <p className="plot-badge">{t('bypass.active')}</p>}
          {!playing && <p className="plot-empty">{t('graph.empty')}</p>}
        </div>
        <div className="axis-x" aria-hidden="true">
          {FREQ_TICKS.map((hz) => (
            <span key={hz} data-minor={MINOR_TICKS.has(hz)} style={{ left: `${freqToX(hz, 100)}%` }}>
              {hz >= 1000 ? `${number(hz / 1000)}k` : hz}
            </span>
          ))}
        </div>
      </div>
      <figcaption className="legend">
        <span className="key key-curve">{t('graph.legendCurve')}</span>
        <span className="key key-spectrum">{t('graph.legendSpectrum')}</span>
        {showOther && <span className="key key-other">{t('graph.legendOther', { slot: other.slot })}</span>}
        <span className="visually-hidden">{t('slots.slot', { slot })}</span>
      </figcaption>
    </figure>
  );
}
