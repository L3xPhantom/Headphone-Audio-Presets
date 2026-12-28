import { useRef, useState, type Dispatch, type FormEvent } from 'react';
import { LIMITS, type AnyPreset, type CustomPreset } from '../../contracts.ts';
import { BUILT_IN_PRESETS, exportJson, toFileName } from '../../presets/index.ts';
import { useI18n } from '../../i18n/context.ts';
import { TEST_IDS } from '../../testIds.ts';
import { downloadText } from '../download.ts';
import { useServices } from '../services.ts';
import type { Action, EditorState } from '../state/reducer.ts';
import type { ShowToast } from '../toast.ts';

export const RELEASES_URL = 'https://github.com/L3xPhantom/Headphone-Audio-Presets/releases';

interface Props {
  state: EditorState;
  custom: CustomPreset[];
  /** Id of the preset applied to the active slot and unchanged since, else null. */
  activeId: string | null;
  /** Text of the field that names a new preset. */
  newName: string;
  onNewName: (name: string) => void;
  onApply: (preset: AnyPreset) => void;
  dispatch: Dispatch<Action>;
  toast: ShowToast;
}

export function Presets({ state, custom, activeId, newName, onNewName, onApply, dispatch, toast }: Props) {
  const { t } = useI18n();
  const { store } = useServices();
  const settings = state.slots[state.activeSlot];

  const save = (event: FormEvent) => {
    event.preventDefault();
    const result = store.add({ name: newName.trim(), settings });
    if (!result.ok) return toast(t(`saveError.${result.error}`));
    dispatch({ type: 'preset-id', presetId: result.value.id });
    onNewName('');
    toast(t('presets.saved', { name: result.value.name }));
  };

  const remove = (preset: CustomPreset) => {
    const result = store.remove(preset.id);
    if (!result.ok) return toast(t(`saveError.${result.error}`));
    toast(t('presets.deleted', { name: preset.name }), {
      label: t('undo'),
      run() {
        const restored = store.add({ name: preset.name, settings: preset.settings });
        if (!restored.ok) return toast(t(`saveError.${restored.error}`));
        dispatch({ type: 'remap-preset', from: preset.id, to: restored.value.id });
      },
    });
  };

  return (
    <section className="card presets" aria-labelledby="presets-title">
      <h2 id="presets-title">{t('presets.title')}</h2>

      {(['general', 'headphone'] as const).map((category) => (
        <div key={category}>
          <h3>{t(`presets.${category}`)}</h3>
          <ul className="preset-grid">
            {BUILT_IN_PRESETS.filter((preset) => preset.category === category).map((preset) => (
              <li key={preset.id}>
                <button
                  type="button"
                  className="preset"
                  data-testid={TEST_IDS.preset(preset.id)}
                  aria-pressed={activeId === preset.id}
                  onClick={() => onApply(preset)}
                >
                  <strong>{t(`preset.${preset.id}.name`)}</strong>
                  <small>{t(`preset.${preset.id}.description`)}</small>
                </button>
              </li>
            ))}
          </ul>
          {category === 'headphone' && (
            <div className="note">
              <p>{t('presets.sameEq')}</p>
              <p>{t('presets.disclaimer')}</p>
              <a href={RELEASES_URL} target="_blank" rel="noreferrer">
                {t('presets.installers')}
              </a>
            </div>
          )}
        </div>
      ))}

      <div className="card-head">
        <h3>{t('presets.custom')}</h3>
        <button
          type="button"
          className="button small"
          data-testid={TEST_IDS.exportAllButton}
          disabled={custom.length === 0}
          onClick={() => {
            const file = toFileName('soundpreset-presets', 'json');
            downloadText(file, exportJson(custom), 'application/json');
            toast(t('export.done', { file }));
          }}
        >
          {t('presets.exportAll')}
        </button>
      </div>
      {custom.length === 0 ? (
        <p className="empty" data-testid={TEST_IDS.customPresetsEmpty}>
          {t('presets.empty')}
        </p>
      ) : (
        <ul className="custom-list" data-testid={TEST_IDS.customPresetList}>
          {custom.map((preset) => (
            <CustomCard
              key={preset.id}
              preset={preset}
              active={activeId === preset.id}
              onApply={() => onApply(preset)}
              onUpdate={() => {
                const result = store.update(preset.id, { settings });
                if (!result.ok) return toast(t(`saveError.${result.error}`));
                dispatch({ type: 'preset-id', presetId: preset.id });
                toast(t('presets.updated', { name: preset.name }));
              }}
              onRename={(next) => {
                const result = store.update(preset.id, { name: next });
                if (!result.ok) {
                  toast(t(`saveError.${result.error}`));
                  return false;
                }
                toast(t('presets.renamed', { name: result.value.name }));
                return true;
              }}
              onDelete={() => remove(preset)}
            />
          ))}
        </ul>
      )}
      <form className="save-form" onSubmit={save}>
        <label>
          <span>{t('presets.name')}</span>
          <input
            type="text"
            data-testid={TEST_IDS.presetNameInput}
            value={newName}
            maxLength={LIMITS.nameLength}
            autoComplete="off"
            onChange={(event) => onNewName(event.target.value)}
          />
        </label>
        <button type="submit" className="button primary" data-testid={TEST_IDS.savePresetButton} disabled={!newName.trim()}>
          {t('presets.save')}
        </button>
      </form>
    </section>
  );
}

interface CardProps {
  preset: CustomPreset;
  active: boolean;
  onApply(): void;
  onUpdate(): void;
  onRename(name: string): boolean;
  onDelete(): void;
}

function CustomCard({ preset, active, onApply, onUpdate, onRename, onDelete }: CardProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<string | null>(null);
  const restoreFocus = useRef(false);

  const close = () => {
    restoreFocus.current = true;
    setDraft(null);
  };
  const commit = () => {
    if (draft === null) return;
    if (draft.trim() === preset.name || onRename(draft.trim())) close();
  };

  return (
    <li className="custom" data-active={active}>
      {draft === null ? (
        <button type="button" className="preset" data-testid={TEST_IDS.preset(preset.id)} aria-pressed={active} onClick={onApply}>
          <strong>{preset.name}</strong>
        </button>
      ) : (
        <div className="rename">
          <input
            type="text"
            data-testid={TEST_IDS.renamePresetInput}
            aria-label={t('presets.renameLabel', { name: preset.name })}
            value={draft}
            maxLength={LIMITS.nameLength}
            autoFocus
            onFocus={(event) => event.target.select()}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                // Focus returns to the Rename button, which the same key press would activate.
                event.preventDefault();
                commit();
              }
              if (event.key === 'Escape') close();
            }}
          />
          <button type="button" className="button small" onClick={commit}>
            {t('presets.renameConfirm')}
          </button>
          <button type="button" className="button small" onClick={close}>
            {t('presets.cancel')}
          </button>
        </div>
      )}
      <div className="custom-actions">
        <button
          type="button"
          className="link"
          data-testid={TEST_IDS.updatePresetButton}
          aria-label={`${t('presets.update')}: ${preset.name}`}
          title={t('presets.updateLabel', { name: preset.name })}
          onClick={onUpdate}
        >
          {t('presets.update')}
        </button>
        <button
          type="button"
          className="link"
          data-testid={TEST_IDS.renamePresetButton}
          ref={(node) => {
            if (node && restoreFocus.current) {
              restoreFocus.current = false;
              node.focus();
            }
          }}
          aria-label={`${t('presets.rename')}: ${preset.name}`}
          onClick={() => setDraft(preset.name)}
        >
          {t('presets.rename')}
        </button>
        <button
          type="button"
          className="link"
          data-testid={TEST_IDS.deletePresetButton}
          aria-label={t('presets.deleteLabel', { name: preset.name })}
          onClick={onDelete}
        >
          {t('presets.delete')}
        </button>
      </div>
    </li>
  );
}
