import { useEffect, useRef, useState } from 'react';
import type { AudioEngine } from '../../contracts.ts';
import { useI18n } from '../../i18n/context.ts';
import { TEST_IDS } from '../../testIds.ts';

const CLIP_HOLD_MS = 1500;
const FLOOR_DB = -60;

const toScale = (linear: number) => Math.min(1, Math.max(0, 1 - (20 * Math.log10(linear || 1e-9)) / FLOOR_DB));

export function Meter({ engine, playing }: { engine: AudioEngine | null; playing: boolean }) {
  const { t } = useI18n();
  const left = useRef<HTMLSpanElement>(null);
  const right = useRef<HTMLSpanElement>(null);
  const clipUntil = useRef(0);
  const [clipped, setClipped] = useState(false);

  useEffect(() => {
    if (!engine) return;
    let frame = 0;
    const read = () => {
      const meter = engine.readMeter();
      const now = performance.now();
      if (meter.clipped) clipUntil.current = now + CLIP_HOLD_MS;
      const held = now < clipUntil.current;
      setClipped(held);
      const levels = [toScale(meter.left), toScale(meter.right)];
      [left, right].forEach((ref, i) => {
        if (ref.current) ref.current.style.transform = `scaleX(${levels[i]})`;
      });
      if (playing || held || levels.some((level) => level > 0)) frame = requestAnimationFrame(read);
    };
    frame = requestAnimationFrame(read);
    return () => cancelAnimationFrame(frame);
  }, [engine, playing]);

  return (
    <div className="meter">
      <div className="meter-bars" role="img" aria-label={t('player.meter')}>
        <span>
          <span ref={left} />
        </span>
        <span>
          <span ref={right} />
        </span>
      </div>
      <span
        className="clip"
        data-testid={TEST_IDS.clipIndicator}
        data-clipped={clipped}
        title={t(clipped ? 'player.clipping' : 'player.noClip')}
      >
        <span aria-hidden="true">{t('player.clip')}</span>
        <span className="visually-hidden" role="status">
          {clipped ? t('player.clipping') : ''}
        </span>
      </span>
    </div>
  );
}
