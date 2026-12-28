import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ImportErrorCode, ImportWarningCode, PresetDraft } from '../../contracts.ts';
import { importAutoEq, importJson } from '../../presets/index.ts';
import { useI18n } from '../../i18n/context.ts';
import { TEST_IDS } from '../../testIds.ts';

const MAX_FILE_BYTES = 1_000_000;

interface Props {
  onClose(): void;
  onImport(drafts: PresetDraft[], warnings: ImportWarningCode[]): void;
}

/** Mounted only while open. */
export function ImportDialog({ onClose, onImport }: Props) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<ImportErrorCode | 'unreadable' | null>(null);

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    // jsdom has no showModal.
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    return () => {
      dialog.close?.();
      opener?.focus();
    };
  }, []);

  const readFile = async (file: File) => {
    setError(null);
    if (file.size > MAX_FILE_BYTES) return setError('too-large');
    try {
      setText(await file.text());
      setFileName(file.name.replace(/\.[^.]+$/, ''));
    } catch {
      setError('unreadable');
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return setError('empty');
    if (/^[[{]/.test(trimmed)) {
      const result = importJson(trimmed);
      if (!result.ok) return setError(result.error);
      if (result.value.length === 0) return setError('empty');
      onImport(result.value, result.warnings);
    } else {
      const result = importAutoEq(trimmed, fileName || t('import.defaultName'));
      if (!result.ok) return setError(result.error);
      onImport([result.value], result.warnings);
    }
    onClose();
  };

  return (
    <dialog
      ref={ref}
      className="dialog"
      data-testid={TEST_IDS.importDialog}
      aria-labelledby="import-title"
      // StrictMode closes and reopens the dialog; that close event arrives when it is open again.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form onSubmit={submit} noValidate>
        <h2 id="import-title">{t('import.title')}</h2>
        <p className="note">{t('import.hint')}</p>
        <label>
          <span>{t('import.text')}</span>
          <textarea
            data-testid={TEST_IDS.importText}
            value={text}
            rows={9}
            spellCheck={false}
            autoFocus
            placeholder={'Preamp: -6.2 dB\nFilter 1: ON PK Fc 105 Hz Gain 4.5 dB Q 0.70'}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
          />
        </label>
        <label>
          <span>{t('import.file')}</span>
          <input
            type="file"
            accept=".json,.txt,application/json,text/plain"
            data-testid={TEST_IDS.importFile}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
        </label>
        {error && (
          <p className="error" role="alert" data-testid={TEST_IDS.importError}>
            {error === 'unreadable' ? t('import.unreadable') : t(`importError.${error}`)}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onClose}>
            {t('presets.cancel')}
          </button>
          <button type="submit" className="button primary" data-testid={TEST_IDS.importSubmit}>
            {t('import.submit')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
