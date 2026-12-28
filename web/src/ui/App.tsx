import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { FLAT_SETTINGS, LANGUAGES, type AnyPreset, type ImportWarningCode, type PresetDraft } from '../contracts.ts';
import { BUILT_IN_PRESETS, settingsEqual } from '../presets/index.ts';
import { useI18n } from '../i18n/context.ts';
import { isLanguage } from '../i18n/language.ts';
import { TEST_IDS } from '../testIds.ts';
import { Bands, FilterList, PreampControls, ToneControls } from './components/Controls.tsx';
import { EqGraph } from './components/EqGraph.tsx';
import { ImportDialog } from './components/ImportDialog.tsx';
import { Presets, RELEASES_URL } from './components/Presets.tsx';
import { SharePanel } from './components/SharePanel.tsx';
import { Toast } from './components/Toast.tsx';
import { Transport } from './components/Transport.tsx';
import { usePlayer } from './player/usePlayer.ts';
import { useServices } from './services.ts';
import { initEditor, otherSlot, reducer } from './state/reducer.ts';
import type { ShowToast, ToastData } from './toast.ts';
import { useSessionSave } from './useSessionSave.ts';
import { useSharedLink } from './useSharedLink.ts';

const REPOSITORY_URL = 'https://github.com/L3xPhantom/Headphone-Audio-Presets';
const LANGUAGE_NAMES = { ro: 'Română', en: 'English', es: 'Español' };

export function App() {
  const { t, language, setLanguage } = useI18n();
  const services = useServices();
  const { store } = services;
  const [state, dispatch] = useReducer(reducer, null, () => initEditor(services.loadSession()));
  const [custom, setCustom] = useState(() => store.list());
  const [persists] = useState(() => services.canPersist());
  const [toastData, setToast] = useState<ToastData | null>(null);
  const [importing, setImporting] = useState(false);
  const [newName, setNewName] = useState('');
  const { shared, clear: clearShared } = useSharedLink();
  const toastId = useRef(0);

  useEffect(() => store.subscribe(() => setCustom(store.list())), [store]);
  useSessionSave(state);

  const toast = useCallback<ShowToast>((message, action) => setToast({ id: ++toastId.current, message, action }), []);
  const closeToast = useCallback(() => setToast(null), []);

  const slot = state.activeSlot;
  const other = otherSlot(slot);
  const settings = state.slots[slot];
  const player = usePlayer({ settings, bypass: state.bypass, volume: state.volume, loop: state.loop });

  const presets: AnyPreset[] = [...BUILT_IN_PRESETS, ...custom];
  const preset = presets.find((candidate) => candidate.id === state.presetIds[slot]) ?? null;
  const modified = preset !== null && !settingsEqual(preset.settings, settings);
  const flat = settingsEqual(settings, FLAT_SETTINGS);
  const unsaved = preset ? modified : !flat;
  const nameOf = (item: AnyPreset) => (item.kind === 'custom' ? item.name : t(`preset.${item.id}.name`));
  const presetName = preset ? nameOf(preset) : t(flat ? 'current.flat' : 'current.unsaved');
  // Without a preset, the settings go by the name typed for a new one. A shared preset fills that field in.
  const draftName = (!preset && !flat && newName.trim()) || presetName;

  /** Gives the active slot back what it holds now. */
  const undo = () => {
    const previous = { slot, settings, presetId: state.presetIds[slot] };
    return { label: t('undo'), run: () => dispatch({ type: 'restore', ...previous }) };
  };

  const reset = () => {
    dispatch({ type: 'reset' });
    toast(t('reset.done', { slot }), undo());
  };

  const applyPreset = (next: AnyPreset) => {
    dispatch({ type: 'apply', settings: next.settings, presetId: next.id });
    if (unsaved) toast(t('shared.applied', { name: nameOf(next), slot }), undo());
  };

  const importDrafts = (drafts: PresetDraft[], warnings: ImportWarningCode[]) => {
    const added: string[] = [];
    let firstId: string | null = null;
    let firstName = drafts[0]!.name;
    let failure: string | null = null;
    drafts.forEach((draft, index) => {
      const result = store.add(draft);
      if (!result.ok) {
        failure = t(`saveError.${result.error}`);
        return;
      }
      added.push(result.value.id);
      if (index === 0) {
        firstId = result.value.id;
        firstName = result.value.name;
      }
    });
    dispatch({ type: 'apply', settings: drafts[0]!.settings, presetId: firstId });
    const done =
      added.length > 1 ? t('import.doneMany', { count: added.length, name: firstName }) : t('import.done', { name: firstName });
    const before = undo();
    toast([failure ?? done, ...warnings.map((code) => t(`importWarning.${code}`))].join(' '), {
      label: before.label,
      run() {
        added.forEach((id) => store.remove(id));
        before.run();
      },
    });
  };

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        {t('app.skip')}
      </a>
      <header className="header">
        <h1>
          <img src="./favicon.svg" alt="" width="28" height="28" />
          SoundPreset <span>Studio</span>
        </h1>
        <label className="language">
          <span className="visually-hidden">{t('app.language')}</span>
          <select
            data-testid={TEST_IDS.languageSelect}
            value={language}
            onChange={(event) => isLanguage(event.target.value) && setLanguage(event.target.value)}
          >
            {LANGUAGES.map((code) => (
              <option key={code} value={code} lang={code}>
                {LANGUAGE_NAMES[code]}
              </option>
            ))}
          </select>
        </label>
        <a className="repository" href={REPOSITORY_URL} target="_blank" rel="noreferrer" aria-label={t('app.repository')}>
          GitHub
        </a>
      </header>

      {!persists && <p className="banner warning">{t('storage.unavailable')}</p>}
      {shared && (
        <div className="banner" data-testid={TEST_IDS.sharedBanner} role="region" aria-live="polite">
          <div>
            <p>{shared.ok ? t('shared.title', { name: shared.value.name }) : t(`importError.${shared.error}`)}</p>
            {shared.ok &&
              shared.warnings.map((code) => (
                <p key={code} className="note">
                  {t(`importWarning.${code}`)}
                </p>
              ))}
          </div>
          <div className="banner-actions">
            {shared.ok && (
              <button
                type="button"
                className="button primary"
                data-testid={TEST_IDS.sharedApply}
                onClick={() => {
                  dispatch({ type: 'apply', settings: shared.value.settings, presetId: null });
                  setNewName(shared.value.name);
                  toast(t('shared.applied', { name: shared.value.name, slot }), unsaved ? undo() : undefined);
                  clearShared();
                }}
              >
                {t('shared.apply')}
              </button>
            )}
            <button type="button" className="button" data-testid={TEST_IDS.sharedDismiss} onClick={clearShared}>
              {t('shared.dismiss')}
            </button>
          </div>
        </div>
      )}

      <main id="main" className="layout" tabIndex={-1}>
        <div className="editor">
          <div className="toolbar">
            <p className="current">
              <small>{t('current.label')}</small>
              <span>
                <strong data-testid={TEST_IDS.currentPreset} data-modified={modified}>
                  {presetName}
                </strong>
                {modified && <em>{t('current.modified')}</em>}
              </span>
            </p>
            <div className="toolbar-actions">
              <div className="segmented" role="group" aria-label={t('slots.group')}>
                {(['A', 'B'] as const).map((name) => (
                  <button
                    key={name}
                    type="button"
                    data-testid={TEST_IDS.slotButton(name)}
                    aria-pressed={slot === name}
                    aria-label={t('slots.slot', { slot: name })}
                    onClick={() => dispatch({ type: 'slot', slot: name })}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="button"
                data-testid={TEST_IDS.copySlotButton}
                aria-label={`${slot} → ${other}: ${t('slots.copy', { from: slot, to: other })}`}
                title={t('slots.copy', { from: slot, to: other })}
                onClick={() => {
                  dispatch({ type: 'copy-slot' });
                  toast(t('slots.copied', { from: slot, to: other }));
                }}
              >
                {slot} → {other}
              </button>
              <button
                type="button"
                className="button toggle"
                data-testid={TEST_IDS.bypassButton}
                aria-pressed={state.bypass}
                onClick={() => dispatch({ type: 'bypass' })}
              >
                {t('bypass.label')}
              </button>
              <button type="button" className="button" data-testid={TEST_IDS.resetButton} onClick={reset}>
                {t('reset.label')}
              </button>
            </div>
          </div>
          <EqGraph
            settings={settings}
            other={{ slot: other, settings: state.slots[other] }}
            slot={slot}
            bypass={state.bypass}
            engine={player.engine}
            playing={player.playing}
            dispatch={dispatch}
          />
          <div className="pair">
            <ToneControls settings={settings} dispatch={dispatch} />
            <PreampControls settings={settings} dispatch={dispatch} />
          </div>
          <Bands settings={settings} dispatch={dispatch} />
          <FilterList settings={settings} dispatch={dispatch} />
        </div>
        <div className="side">
          <Presets
            state={state}
            custom={custom}
            activeId={preset && !modified ? preset.id : null}
            newName={newName}
            onNewName={setNewName}
            onApply={applyPreset}
            dispatch={dispatch}
            toast={toast}
          />
          <SharePanel draft={{ name: draftName, settings }} toast={toast} onImport={() => setImporting(true)} />
        </div>
      </main>

      <footer className="footer">
        <p>{t('footer.privacy')}</p>
        <p>
          <a href={RELEASES_URL} target="_blank" rel="noreferrer">
            {t('footer.releases')}
          </a>
          <a href="./third-party-notices.txt">{t('footer.notices')}</a>
        </p>
      </footer>

      <Toast toast={toastData} onClose={closeToast} closeLabel={t('close')} />
      <Transport
        player={player}
        volume={state.volume}
        loop={state.loop}
        onVolume={(value) => dispatch({ type: 'volume', value })}
        onLoop={() => dispatch({ type: 'loop' })}
      />
      {importing && <ImportDialog onClose={() => setImporting(false)} onImport={importDrafts} />}
    </div>
  );
}
