import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/context.ts';
import { formatTime } from '../../i18n/translate.ts';
import { TEST_IDS } from '../../testIds.ts';
import type { Player } from '../player/usePlayer.ts';
import { Meter } from './Meter.tsx';

interface Props {
  player: Player;
  volume: number;
  loop: boolean;
  onVolume(volume: number): void;
  onLoop(): void;
}

/** Accepts an audio file dropped anywhere on the page. */
function useFileDrop(load: (file: File) => void) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) => !!event.dataTransfer?.types.includes('Files');
    const end = () => {
      depth = 0;
      setOver(false);
    };
    const handlers = {
      dragenter(event: DragEvent) {
        if (!hasFiles(event)) return;
        depth++;
        setOver(true);
      },
      dragleave(event: DragEvent) {
        if (hasFiles(event) && --depth <= 0) end();
      },
      dragover(event: DragEvent) {
        if (hasFiles(event)) event.preventDefault();
      },
      drop(event: DragEvent) {
        if (!hasFiles(event)) return;
        // Without this the browser would navigate away to the dropped file.
        event.preventDefault();
        end();
        // The import dialog has its own file input.
        const file = event.dataTransfer?.files[0];
        if (file && !document.querySelector('dialog[open]')) load(file);
      },
    };
    const entries = Object.entries(handlers) as [keyof typeof handlers, (event: DragEvent) => void][];
    for (const [name, handler] of entries) window.addEventListener(name, handler);
    return () => {
      for (const [name, handler] of entries) window.removeEventListener(name, handler);
    };
  }, [load]);
  return over;
}

export function Transport({ player, volume, loop, onVolume, onLoop }: Props) {
  const { t, percent } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const over = useFileDrop(player.loadFile);
  const { track, playing, time, duration, supported } = player;
  const trackName = track ? (track.kind === 'demo' ? t('player.demoName') : track.name) : null;
  const seekFill = duration ? (time / duration) * 100 : 0;

  return (
    <section className="transport" aria-label={t('player.title')}>
      {over && <div className="drop-overlay">{t('player.drop')}</div>}
      {player.error && (
        <p className="player-error" role="alert" data-testid={TEST_IDS.playerError}>
          {t(`playerError.${player.error}`)}
        </p>
      )}
      <div className="transport-source" data-testid={TEST_IDS.dropZone}>
        <div className="track">
          <strong data-testid={TEST_IDS.trackName} title={trackName ?? undefined}>
            {player.loading ? t('player.loading') : (trackName ?? t('player.noTrack'))}
          </strong>
          <small>{t('player.private')}</small>
        </div>
        <div className="source-buttons">
          <button type="button" className="button" disabled={!supported} onClick={() => fileRef.current?.click()}>
            {t('player.choose')}
          </button>
          <button
            type="button"
            className="button"
            data-testid={TEST_IDS.demoButton}
            disabled={!supported || player.loading}
            onClick={() => void player.loadDemo()}
          >
            {t('player.demo')}
          </button>
        </div>
        <input
          ref={fileRef}
          className="visually-hidden"
          type="file"
          accept="audio/*,.flac,.m4a,.ogg,.opus"
          data-testid={TEST_IDS.fileInput}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) player.loadFile(file);
            event.target.value = '';
          }}
        />
      </div>

      <div className="transport-play">
        <button
          type="button"
          className="play"
          data-testid={TEST_IDS.playButton}
          data-playing={playing}
          aria-label={t(playing ? 'player.pause' : 'player.play')}
          disabled={!track}
          onClick={player.toggle}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={playing ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5l11 7-11 7z'} />
          </svg>
        </button>
        <span className="mono time">{formatTime(time)}</span>
        <input
          className="bar"
          type="range"
          data-testid={TEST_IDS.seekSlider}
          aria-label={t('player.seek')}
          aria-valuetext={t('player.seekText', { time: formatTime(time), total: formatTime(duration) })}
          min={0}
          max={duration || 1}
          step="any"
          value={Math.min(time, duration || 1)}
          disabled={!duration}
          style={{ ['--to' as string]: `${seekFill}%` }}
          onChange={(event) => player.seek(event.target.valueAsNumber)}
          onKeyDown={(event) => {
            const delta = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[event.key];
            if (delta === undefined) return;
            event.preventDefault();
            player.seek(Math.min(duration, Math.max(0, time + delta)));
          }}
        />
        <span className="mono time">{formatTime(duration)}</span>
        <button type="button" className="button toggle" data-testid={TEST_IDS.loopButton} aria-pressed={loop} onClick={onLoop}>
          {t('player.loop')}
        </button>
      </div>

      <div className="transport-output">
        <label className="volume">
          <span>{t('player.volume')}</span>
          <input
            className="bar"
            type="range"
            data-testid={TEST_IDS.volumeSlider}
            min={0}
            max={1}
            step={0.01}
            value={volume}
            aria-valuetext={percent(volume)}
            style={{ ['--to' as string]: `${volume * 100}%` }}
            onChange={(event) => onVolume(event.target.valueAsNumber)}
          />
        </label>
        <Meter engine={player.engine} playing={playing} />
      </div>
    </section>
  );
}
