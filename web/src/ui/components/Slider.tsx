import { useId, type CSSProperties } from 'react';
import { useI18n } from '../../i18n/context.ts';
import { snap } from '../graph/geometry.ts';

interface SliderProps {
  testId: string;
  /** Visible label. */
  label: string;
  /** Full name for assistive technology when the visible label is terse. */
  name?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  className?: string;
  onChange(value: number): void;
}

/** A dB slider centred on zero. */
export function Slider({ testId, label, name = label, value, min, max, step, className = '', onChange }: SliderProps) {
  const { db, t } = useI18n();
  const id = useId();
  // Imported values can sit between steps; "any" keeps the thumb and the value exact.
  const offStep = Math.abs(value / step - Math.round(value / step)) > 1e-6;
  const at = (v: number) => ((v - min) / (max - min)) * 100;
  const fill = { '--from': `${Math.min(at(0), at(value))}%`, '--to': `${Math.max(at(0), at(value))}%` } as CSSProperties;

  return (
    <div className={`slider ${className}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        data-testid={testId}
        type="range"
        min={min}
        max={max}
        step={offStep ? 'any' : step}
        value={value}
        style={fill}
        aria-label={name}
        aria-valuetext={db(value)}
        onChange={(event) => onChange(snap(event.target.valueAsNumber, step, min, max))}
        onDoubleClick={() => onChange(0)}
      />
      <output htmlFor={id}>{db(value).replace(' dB', '')}</output>
      <button
        type="button"
        className="slider-zero"
        disabled={value === 0}
        aria-label={t('slider.reset', { name })}
        title={t('slider.reset', { name })}
        onClick={(event) => {
          onChange(0);
          // The button disables itself; keep keyboard focus on the slider.
          event.currentTarget.parentElement?.querySelector('input')?.focus();
        }}
      >
        0
      </button>
    </div>
  );
}
