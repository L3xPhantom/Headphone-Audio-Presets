import type { Dispatch } from 'react';
import { BAND_FREQUENCIES, LIMITS, type EqSettings, type ToneKey } from '../../contracts.ts';
import { peakGainDb, suggestedPreamp } from '../../dsp/index.ts';
import { useI18n } from '../../i18n/context.ts';
import { TEST_IDS } from '../../testIds.ts';
import type { Action } from '../state/reducer.ts';
import { Slider } from './Slider.tsx';

interface Props {
  settings: EqSettings;
  dispatch: Dispatch<Action>;
}

const TONES: ToneKey[] = ['bass', 'voice', 'treble'];

export function ToneControls({ settings, dispatch }: Props) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby="tone-title">
      <h2 id="tone-title">{t('tone.title')}</h2>
      {TONES.map((key) => (
        <Slider
          key={key}
          testId={TEST_IDS.toneSlider(key)}
          label={t(`tone.${key}`)}
          value={settings.tone[key]}
          {...LIMITS.gain}
          onChange={(value) => dispatch({ type: 'tone', key, value })}
        />
      ))}
    </section>
  );
}

export function PreampControls({ settings, dispatch }: Props) {
  const { t, db } = useI18n();
  const peak = peakGainDb(settings);
  // Rounded first so that −0.0 and 0.04 do not count as a risk.
  const rounded = Math.round(peak * 10) / 10 + 0;
  const risk = rounded > 0;
  const suggestion = risk ? suggestedPreamp(settings) : settings.preamp;

  return (
    <section className="card" aria-labelledby="preamp-title">
      <h2 id="preamp-title">{t('preamp.title')}</h2>
      <Slider
        testId={TEST_IDS.preampSlider}
        label={t('preamp.label')}
        value={settings.preamp}
        {...LIMITS.preamp}
        onChange={(value) => dispatch({ type: 'preamp', value })}
      />
      <p className="peak" data-testid={TEST_IDS.peakGain} data-db={rounded.toFixed(1)} data-risk={risk}>
        <span>{t('peak.label')}</span>
        <strong>{db(rounded)}</strong>
        <em>{t(risk ? 'peak.risk' : 'peak.safe')}</em>
      </p>
      <button
        type="button"
        className="button wide"
        data-testid={TEST_IDS.autoPreampButton}
        disabled={!risk || suggestion === settings.preamp}
        onClick={() => dispatch({ type: 'preamp', value: suggestion })}
      >
        {t('peak.auto', { value: db(suggestion) })}
      </button>
    </section>
  );
}

export function Bands({ settings, dispatch }: Props) {
  const { t, hz, number } = useI18n();
  return (
    <section className="card bands-card" aria-labelledby="bands-title">
      <h2 id="bands-title">{t('bands.title')}</h2>
      <div className="bands">
        {BAND_FREQUENCIES.map((frequency, index) => (
          <Slider
            key={frequency}
            className="band"
            testId={TEST_IDS.bandSlider(index)}
            label={frequency >= 1000 ? `${number(frequency / 1000)}k` : String(frequency)}
            name={t('bands.label', { frequency: hz(frequency) })}
            value={settings.bands[index] ?? 0}
            {...LIMITS.gain}
            onChange={(value) => dispatch({ type: 'band', index, value })}
          />
        ))}
      </div>
    </section>
  );
}

export function FilterList({ settings, dispatch }: Props) {
  const { t, hz, db, number } = useI18n();
  if (settings.filters.length === 0) return null;
  return (
    <section className="card" data-testid={TEST_IDS.filtersList} aria-labelledby="filters-title">
      <div className="card-head">
        <h2 id="filters-title">{t('filters.title')}</h2>
        <button
          type="button"
          className="button small"
          data-testid={TEST_IDS.clearFiltersButton}
          onClick={() => dispatch({ type: 'clear-filters' })}
        >
          {t('filters.clear')}
        </button>
      </div>
      <p className="note">{t('filters.note')}</p>
      <ul className="filters">
        {settings.filters.map((filter, index) => (
          <li key={index}>
            <span>{t(`filters.${filter.type}`)}</span>
            <span className="mono">{hz(filter.frequency)}</span>
            <span className="mono">{db(filter.gain)}</span>
            <span className="mono">Q {number(filter.q)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
