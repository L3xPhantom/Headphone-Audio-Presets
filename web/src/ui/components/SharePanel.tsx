import { useEffect, useRef, useState } from 'react';
import type { PresetDraft } from '../../contracts.ts';
import { buildShareUrl, exportEqualizerApo, exportJson, toFileName } from '../../presets/index.ts';
import { useI18n } from '../../i18n/context.ts';
import { TEST_IDS } from '../../testIds.ts';
import { downloadText } from '../download.ts';
import type { ShowToast } from '../toast.ts';

export function SharePanel({ draft, toast, onImport }: { draft: PresetDraft; toast: ShowToast; onImport(): void }) {
  const { t } = useI18n();
  const [shared, setShared] = useState<{ url: string; draft: string } | null>(null);
  const [refused, setRefused] = useState(false);
  const urlRef = useRef<HTMLInputElement>(null);
  const key = JSON.stringify(draft);
  // A link for older settings would be misleading, so it disappears after a change.
  const url = shared?.draft === key ? shared.url : null;

  const share = async () => {
    const next = buildShareUrl(draft, window.location.href);
    setShared({ url: next, draft: key });
    try {
      await navigator.clipboard.writeText(next);
      setRefused(false);
      toast(t('share.copied'));
    } catch {
      setRefused(true);
    }
  };

  useEffect(() => {
    if (refused) urlRef.current?.select();
  }, [refused, url]);

  const save = (extension: 'json' | 'txt') => {
    const file = toFileName(draft.name, extension);
    if (extension === 'json') downloadText(file, exportJson([draft]), 'application/json');
    else downloadText(file, exportEqualizerApo(draft), 'text/plain');
    toast(t('export.done', { file }));
  };

  return (
    <section className="card" aria-labelledby="share-title">
      <h2 id="share-title">{t('share.title')}</h2>
      <button type="button" className="button primary wide" data-testid={TEST_IDS.shareButton} onClick={() => void share()}>
        {t('share.copy')}
      </button>
      {url && (
        <div className="share-url">
          <input
            ref={urlRef}
            type="text"
            readOnly
            data-testid={TEST_IDS.shareUrl}
            aria-label={t('share.urlLabel')}
            value={url}
            onFocus={(event) => event.target.select()}
          />
          {refused && <p className="note">{t('share.manual')}</p>}
        </div>
      )}
      <div className="button-grid">
        <button type="button" className="button" data-testid={TEST_IDS.importButton} onClick={onImport}>
          {t('import.open')}
        </button>
        <button type="button" className="button" data-testid={TEST_IDS.exportJsonButton} onClick={() => save('json')}>
          {t('export.json')}
        </button>
        <button type="button" className="button span" data-testid={TEST_IDS.exportApoButton} onClick={() => save('txt')}>
          {t('export.apo')}
        </button>
      </div>
      <details className="note">
        <summary>{t('apo.summary')}</summary>
        <ol>
          <li>{t('apo.step1')}</li>
          <li>{t('apo.step2')}</li>
        </ol>
      </details>
      <p className="note">{t('apo.note')}</p>
    </section>
  );
}
